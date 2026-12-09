import { useEffect, useRef, useState } from "react";
import { Save, Trash2 } from "lucide-react";
import { supabase, isSupabaseConfigured } from "../../lib/supabase.js";
import { usePortfolio } from "../../context/PortfolioContext.jsx";
import { deleteMedia, uploadMedia } from "../../services/adminService.js";

const profileFields = [
  ["full_name", "Full Name"],
  ["professional_title", "Professional Title"],
  ["short_introduction", "Short Introduction"],
  ["about", "About Me"],
  ["headline", "Hero Headline"],
  ["subtitle", "Hero Subtitle"],
  ["career_objective", "Career Objective"],
  ["location", "Location"],
  ["email", "Email"],
  ["phone", "Phone"],
];

function ImagePreview({ src, alt }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [src]);

  if (!src || failed) {
    return <span className="admin-image-preview-fallback">{src ? "Image preview unavailable" : "No image uploaded yet"}</span>;
  }

  return <img className="admin-image-preview" src={src} alt={alt} onError={() => setFailed(true)} />;
}

export default function ProfileAdmin({ social = false, resume = false }) {
  const { refresh, updateProfile } = usePortfolio();
  const [form, setForm] = useState({});
  const [socialRows, setSocialRows] = useState([]);
  const [status, setStatus] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadingImage, setUploadingImage] = useState("");
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [imagePreviews, setImagePreviews] = useState({});
  const previewUrls = useRef(new Map());

  useEffect(() => {
    if (!supabase) {
      setProfileLoaded(true);
      return;
    }
    if (social) {
      supabase.from("social_links").select("*").order("display_order").then(({ data }) => setSocialRows(data || []));
    } else {
      setProfileLoading(true);
      setProfileLoaded(false);
      supabase.from("profiles").select("*").limit(1).maybeSingle()
        .then(({ data, error }) => {
          if (error) throw error;
          setForm(data || {});
          setProfileLoaded(true);
        })
        .catch((error) => setStatus(`Profile could not be loaded: ${error.message}`))
        .finally(() => setProfileLoading(false));
    }
  }, [social]);

  useEffect(() => () => {
    previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrls.current.clear();
  }, []);

  const setValue = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const save = async (event) => {
    event.preventDefault();
    setStatus("");
    if (uploadingImage) {
      setStatus("Wait for the profile image upload to finish before saving.");
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      setStatus("Configure Supabase before saving.");
      return;
    }
    if (!social && !profileLoaded) {
      setStatus("Profile data is unavailable. Reload the page before saving.");
      return;
    }
    if (social) {
      for (const row of socialRows) {
        const result = row.id
          ? await supabase.from("social_links").update(row).eq("id", row.id)
          : await supabase.from("social_links").insert(row);
        if (result.error) {
          setStatus(result.error.message);
          return;
        }
      }
      setStatus("Social links saved.");
      return;
    }
    const table = "profiles";
    let query;
    if (form.id) query = supabase.from(table).update(form).eq("id", form.id);
    else query = supabase.from(table).insert(form);
    const { error } = await query;
    setStatus(error ? error.message : "Changes saved and published.");
  };

  const uploadResume = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadMedia("portfolio-documents", "owner", file, ["application/pdf"], 10 * 1024 * 1024);
      setValue("resume_url", uploaded.url);
      setValue("resume_filename", file.name);
      setStatus("Resume uploaded. Save to publish.");
    } catch (error) {
      setStatus(error.message);
    }
    setUploading(false);
  };

  const removeResume = () => {
    setValue("resume_url", "");
    setValue("resume_filename", "");
  };

  const uploadProfileImage = async (event, field) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    if (profileLoading) {
      setStatus("Wait for the profile to finish loading before uploading.");
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      setStatus("Configure Supabase before uploading an image.");
      return;
    }
    if (!profileLoaded) {
      setStatus("Profile data is unavailable. Reload the page before uploading.");
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    const previousPreview = previewUrls.current.get(field);
    if (previousPreview) URL.revokeObjectURL(previousPreview);
    previewUrls.current.set(field, previewUrl);
    setImagePreviews((current) => ({ ...current, [field]: previewUrl }));
    setStatus("");
    setUploadingImage(field);

    let uploaded;
    let persisted = false;
    try {
      const bucket = "profile-media";
      uploaded = await uploadMedia(bucket, "profile", file, ["image/jpeg", "image/png", "image/webp"], 5 * 1024 * 1024);
      const saved = form.id
        ? await supabase.from("profiles").update({ [field]: uploaded.url }).eq("id", form.id).select("*").single()
        : await supabase.from("profiles").insert({ [field]: uploaded.url }).select("*").single();
      if (saved.error) throw saved.error;
      if (!saved.data) throw new Error("The image uploaded, but the profile update returned no row.");
      persisted = true;

      setForm((current) => ({ ...current, ...saved.data }));
      updateProfile(field === "profile_image" ? { photoUrl: uploaded.url } : { backgroundUrl: uploaded.url });

      const activePreview = previewUrls.current.get(field);
      if (activePreview) URL.revokeObjectURL(activePreview);
      previewUrls.current.delete(field);
      setImagePreviews((current) => {
        const next = { ...current };
        delete next[field];
        return next;
      });

      let refreshError;
      try {
        ({ error: refreshError } = await refresh());
      } catch (error) {
        refreshError = error;
      }
      setStatus(refreshError
        ? `Image saved, but portfolio refresh failed: ${refreshError.message}`
        : "Image uploaded and published.");
    } catch (error) {
      let message = error instanceof Error ? error.message : "Image upload failed.";
      if (uploaded?.path && !persisted) {
        try {
          const { error: cleanupError } = await deleteMedia("profile-media", uploaded.path);
          if (cleanupError) message += ` Cleanup of the new upload failed: ${cleanupError.message}`;
        } catch (cleanupError) {
          message += ` Cleanup of the new upload failed: ${cleanupError.message}`;
        }
      }
      setStatus(message);
    } finally {
      setUploadingImage("");
    }
  };

  if (resume) return (
    <div className="admin-page"><div className="admin-page-heading"><div><span>DOCUMENT</span><h1>Resume management</h1></div></div><form className="admin-panel admin-form" onSubmit={save}>
      <label>Upload PDF<input type="file" accept="application/pdf" onChange={uploadResume} /></label>
      {uploading && <p>Uploading…</p>}
      {form.resume_url && <div className="resume-preview-row"><a href={form.resume_url} target="_blank" rel="noreferrer">{form.resume_filename || "View resume"}</a><button type="button" onClick={removeResume}><Trash2 size={15} />Remove</button></div>}
      {status && <p className="admin-form-status">{status}</p>}
      <button className="admin-primary-button" type="submit"><Save size={16} />Save resume link</button>
    </form></div>
  );

  if (social) return (
    <div className="admin-page"><div className="admin-page-heading"><div><span>CONTACT</span><h1>Social links</h1></div></div><form className="admin-panel admin-form" onSubmit={save}>
      {socialRows.map((row, index) => (
        <div className="admin-form-grid" key={row.id || index}>
          <label>Platform<input value={row.platform || ""} onChange={(event) => setSocialRows((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, platform: event.target.value } : item))} /></label>
          <label>URL<input type="url" value={row.url || ""} onChange={(event) => setSocialRows((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, url: event.target.value } : item))} /></label>
          {row.id && <button type="button" onClick={async () => { await supabase.from("social_links").delete().eq("id", row.id); setSocialRows((current) => current.filter((item) => item.id !== row.id)); }}><Trash2 size={14} />Delete</button>}
        </div>
      ))}
      <button type="button" className="admin-primary-button" onClick={() => setSocialRows((current) => [...current, { platform: "", url: "", visible: true, display_order: current.length }])}>Add link</button>
      {status && <p className="admin-form-status">{status}</p>}<button className="admin-primary-button" type="submit"><Save size={16} />Save links</button>
    </form></div>
  );

  return (
    <div className="admin-page"><div className="admin-page-heading"><div><span>PUBLIC CONTENT</span><h1>Profile</h1></div></div>
      <form className="admin-panel admin-form" onSubmit={save}>
        <div className="admin-form-grid">{profileFields.map(([key, label]) => <label key={key}>{label}{key.includes("introduction") || key.includes("about") || key.includes("objective") || key.includes("subtitle") ? <textarea rows="4" value={form[key] || ""} onChange={(event) => setValue(key, event.target.value)} /> : <input value={form[key] || ""} onChange={(event) => setValue(key, event.target.value)} />}</label>)}</div>
        <div className="admin-form-grid">
          <label>Profile Photo<input type="file" accept="image/jpeg,image/png,image/webp" disabled={Boolean(uploadingImage) || profileLoading || !profileLoaded} onChange={(event) => uploadProfileImage(event, "profile_image")} /><ImagePreview src={imagePreviews.profile_image || form.profile_image} alt="Profile preview" />{uploadingImage === "profile_image" && <><span className="admin-upload-progress" role="progressbar" aria-label="Uploading profile photo"><span /></span><small role="status">Uploading image…</small></>}</label>
          <label>Profile Background<input type="file" accept="image/jpeg,image/png,image/webp" disabled={Boolean(uploadingImage) || profileLoading || !profileLoaded} onChange={(event) => uploadProfileImage(event, "profile_background_image")} /><ImagePreview src={imagePreviews.profile_background_image || form.profile_background_image} alt="Profile background preview" />{uploadingImage === "profile_background_image" && <><span className="admin-upload-progress" role="progressbar" aria-label="Uploading profile background"><span /></span><small role="status">Uploading image…</small></>}</label>
        </div>
        {status && <p className="admin-form-status" role="status" aria-live="polite">{status}</p>}<button className="admin-primary-button" type="submit" disabled={Boolean(uploadingImage) || profileLoading || !profileLoaded}><Save size={16} />Save & publish</button>
      </form>
    </div>
  );
}
