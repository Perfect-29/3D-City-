import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Plus, Save, Trash2 } from "lucide-react";
import { supabase, isSupabaseConfigured } from "../../lib/supabase.js";
import { usePortfolio } from "../../context/PortfolioContext.jsx";
import { deleteMedia, deleteUnreferencedMedia, uploadMedia } from "../../services/adminService.js";
import {
  getAdminSocialInput,
  getSocialLinkHref,
  getSocialPlatformKey,
  normalizeSocialLink,
} from "../../utils/socialLinks.js";

const profileFields = {
  profile: [
    ["full_name", "Full Name"],
    ["initials", "Initials"],
    ["professional_title", "Professional Title"],
    ["headline", "Hero Headline"],
    ["subtitle", "Hero Subtitle"],
    ["location", "Location"],
    ["email", "Email"],
    ["phone", "Phone"],
    ["status", "Publication Status"],
  ],
  about: [
    ["short_introduction", "Short Introduction"],
    ["about", "About Me"],
    ["career_objective", "Career Objective"],
    ["academic_background", "Academic Background"],
    ["specialties", "Professional Specialties"],
  ],
};

function ImagePreview({ src, alt }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [src]);

  if (!src || failed) {
    return <span className="admin-image-preview-fallback">{src ? "Image preview unavailable" : "No image uploaded yet"}</span>;
  }

  return <img className="admin-image-preview" src={src} alt={alt} onError={() => setFailed(true)} />;
}

export default function ProfileAdmin({ social = false, resume = false, about = false }) {
  const { refresh, updateProfile, changeVersion } = usePortfolio();
  const [form, setForm] = useState({});
  const [socialRows, setSocialRows] = useState([]);
  const [status, setStatus] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadingImage, setUploadingImage] = useState("");
  const [saving, setSaving] = useState(false);
  const [socialLoading, setSocialLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [imagePreviews, setImagePreviews] = useState({});
  const previewUrls = useRef(new Map());

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setProfileLoaded(true);
      return;
    }
    let active = true;
    if (social) {
      setSocialLoading(true);
      supabase.from("social_links").select("*").eq("category", "social").order("display_order").then(({ data, error }) => {
        if (!active) return;
        if (error) setStatus(`Social links could not be loaded: ${error.message}`);
        else setSocialRows((data || []).map((row) => ({
          ...row,
          url: getAdminSocialInput(row.platform, row.url),
        })));
      }).catch((error) => {
        if (active) setStatus(`Social links could not be loaded: ${error.message}`);
      }).finally(() => {
        if (active) setSocialLoading(false);
      });
    } else {
      setProfileLoading(true);
      setProfileLoaded(false);
      supabase.from("profiles").select("*").limit(1).maybeSingle()
        .then(({ data, error }) => {
          if (!active) return;
          if (error) throw error;
          setForm(data || {});
          setProfileLoaded(true);
        })
        .catch((error) => {
          if (active) setStatus(`Profile could not be loaded: ${error.message}`);
        })
        .finally(() => {
          if (active) setProfileLoading(false);
        });
    }
    return () => { active = false; };
  }, [social, changeVersion]);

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
      const preparedRows = [];
      for (const [index, row] of socialRows.entries()) {
        const platform = String(row.platform || "").trim();
        const result = normalizeSocialLink(platform, row.url);
        if (result.error) {
          setStatus(`Social link ${index + 1}: ${result.error}`);
          return;
        }
        preparedRows.push({
          ...row,
          platform,
          url: result.url,
          category: "social",
          display_order: index,
        });
      }
      const savedRows = [];
      setSaving(true);
      try {
        for (const [index, row] of preparedRows.entries()) {
          const payload = { ...row, display_order: index };
          delete payload.created_at;
          delete payload.updated_at;
          const result = row.id
            ? await supabase.from("social_links").update(payload).eq("id", row.id).select("*").single()
            : await supabase.from("social_links").insert(payload).select("*").single();
          if (result.error) {
            setStatus(`Social link ${index + 1} could not be saved: ${result.error.message}`);
            return;
          }
          if (!result.data) {
            setStatus(`Social link ${index + 1} save returned no database row.`);
            return;
          }
          savedRows.push(result.data);
        }
        setSocialRows(savedRows.map((row) => ({
          ...row,
          url: getAdminSocialInput(row.platform, row.url),
        })));
        const refreshed = await refresh();
        setStatus(refreshed.error
          ? `Social links saved, but portfolio refresh failed: ${refreshed.error.message}`
          : "Social links saved and published.");
      } catch (error) {
        setStatus(`Social links could not be saved: ${error.message}`);
      } finally {
        setSaving(false);
      }
      return;
    }
    if (about && !form.id) {
      setStatus("Create the portfolio profile before editing About content.");
      return;
    }
    const payload = { ...form };
    const previousMedia = {
      profile_image: form.profile_image,
      profile_background_image: form.profile_background_image,
      resume_url: form.resume_url,
    };
    delete payload.id;
    delete payload.created_at;
    delete payload.updated_at;
    if (Array.isArray(payload.specialties)) {
      payload.specialties = payload.specialties.map((value) => String(value).trim()).filter(Boolean);
    } else if (typeof payload.specialties === "string") {
      payload.specialties = payload.specialties.split(/[\n,]/).map((value) => value.trim()).filter(Boolean);
    }
    if (!about && !String(payload.full_name || "").trim()) {
      setStatus("Full Name is required.");
      return;
    }
    setSaving(true);
    try {
      const result = form.id
        ? await supabase.from("profiles").update(payload).eq("id", form.id).select("*").single()
        : await supabase.from("profiles").insert(payload).select("*").single();
      if (result.error) {
        setStatus(`Profile could not be saved: ${result.error.message}`);
        return;
      }
      if (!result.data) {
        setStatus("Profile save returned no database row.");
        return;
      }
      setForm(result.data);
      const cleanupMessages = [];
      const mediaBuckets = {
        profile_image: "profile-media",
        profile_background_image: "profile-media",
        resume_url: "portfolio-documents",
      };
      for (const [field, bucket] of Object.entries(mediaBuckets)) {
        if (previousMedia[field] && previousMedia[field] !== result.data[field]) {
          const cleanup = await deleteUnreferencedMedia(bucket, previousMedia[field]);
          if (!cleanup.deleted && !cleanup.reason.startsWith("No configured")) cleanupMessages.push(cleanup.reason);
        }
      }
      let refreshError;
      try {
        ({ error: refreshError } = await refresh());
      } catch (error) {
        refreshError = error;
      }
      setStatus(refreshError
        ? `Changes saved, but portfolio refresh failed: ${refreshError.message}${cleanupMessages.length ? ` ${cleanupMessages.join(" ")}` : ""}`
        : `Changes saved and published.${cleanupMessages.length ? ` ${cleanupMessages.join(" ")}` : ""}`);
    } catch (error) {
      setStatus(`Profile could not be saved: ${error.message}`);
    } finally {
      setSaving(false);
    }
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
    if (!window.confirm("Remove the current resume from the public portfolio?")) return;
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
    const previousUrl = form[field];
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
      let cleanupMessage = "";
      if (previousUrl && previousUrl !== uploaded.url) {
        try {
          const cleanup = await deleteUnreferencedMedia(bucket, previousUrl);
          if (!cleanup.deleted) cleanupMessage = ` ${cleanup.reason}`;
        } catch (error) {
          cleanupMessage = ` Previous image cleanup failed: ${error.message}`;
        }
      }
      setStatus(refreshError
        ? `Image saved, but portfolio refresh failed: ${refreshError.message}${cleanupMessage}`
        : `Image uploaded and published.${cleanupMessage}`);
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

  const removeProfileImage = async (field) => {
    const oldUrl = form[field];
    if (!oldUrl || !form.id || !supabase) return;
    if (!window.confirm(`Remove the ${field === "profile_image" ? "profile photo" : "profile background"} from the portfolio?`)) return;
    setSaving(true);
    setStatus("");
    try {
      const { data, error } = await supabase.from("profiles")
        .update({ [field]: null })
        .eq("id", form.id)
        .select("*")
        .single();
      if (error) throw error;
      if (!data) throw new Error("The profile image removal returned no database row.");
      setForm(data);
      updateProfile(field === "profile_image" ? { photoUrl: "" } : { backgroundUrl: "" });
      let cleanup;
      try {
        cleanup = await deleteUnreferencedMedia("profile-media", oldUrl);
      } catch (error) {
        cleanup = { deleted: false, reason: `The record was updated, but media cleanup failed: ${error.message}` };
      }
      let refreshError;
      try {
        ({ error: refreshError } = await refresh());
      } catch (error) {
        refreshError = error;
      }
      setStatus(refreshError
        ? `Image removed, but portfolio refresh failed: ${refreshError.message}${cleanup.deleted ? "" : ` ${cleanup.reason}`}`
        : `Image removed from the portfolio.${cleanup.deleted ? " Unused file removed." : ` ${cleanup.reason}`}`);
    } catch (error) {
      setStatus(`Profile image could not be removed: ${error.message}`);
    } finally {
      setSaving(false);
    }
  };

  const removeSocialLink = async (row, index) => {
    if (!row.id) {
      setSocialRows((current) => current.filter((_, itemIndex) => itemIndex !== index));
      return;
    }
    if (!window.confirm(`Permanently delete the ${row.platform || "social"} link?`)) return;
    try {
      const { data, error } = await supabase.from("social_links").delete().eq("id", row.id).select("id").single();
      if (error) {
        setStatus(`Social link could not be deleted: ${error.message}`);
        return;
      }
      if (!data) {
        setStatus("Delete completed without confirming a social link record.");
        return;
      }
      setSocialRows((current) => current.filter((item) => item.id !== row.id));
      let refreshError;
      try {
        ({ error: refreshError } = await refresh());
      } catch (error) {
        refreshError = error;
      }
      setStatus(refreshError
        ? `Social link deleted, but portfolio refresh failed: ${refreshError.message}`
        : "Social link deleted.");
    } catch (error) {
      setStatus(`Social link could not be deleted: ${error.message}`);
    }
  };

  if (social) return (
    <div className="admin-page">
      <div className="admin-page-heading">
        <div><span>CONTACT</span><h1>Social links</h1></div>
        <button
          type="button"
          className="admin-primary-button"
          disabled={socialLoading || saving}
          onClick={() => setSocialRows((current) => {
            const platform = ["WhatsApp", "Email", "LinkedIn", "GitHub", "Phone"]
              .find((candidate) => !current.some((item) => getSocialPlatformKey(item.platform) === getSocialPlatformKey(candidate)))
              || "Website";
            return [...current, { category: "social", platform, url: "", visible: true, display_order: current.length }];
          })}
        >
          <Plus size={16} />Add link
        </button>
      </div>
      <form className="admin-panel admin-form" onSubmit={save}>
        {socialLoading
          ? <p role="status">Loading social links…</p>
          : <div className="social-link-admin-list">
            {socialRows.length === 0 && <p>No social links are configured yet.</p>}
            {socialRows.map((row, index) => {
              const platformKey = getSocialPlatformKey(row.platform);
              const inputType = platformKey === "email" ? "email"
                : platformKey === "whatsapp" || platformKey === "phone" ? "tel" : "text";
              const inputLabel = platformKey === "whatsapp" ? "WhatsApp phone (with country code)"
                : platformKey === "email" ? "Email address"
                  : platformKey === "phone" ? "Phone number (with country code)"
                    : "Profile URL or contact detail";
              const inputHint = platformKey === "whatsapp" || platformKey === "phone"
                ? "Use an international number with country code."
                : platformKey === "email" ? "Visitors can open this in their configured email application."
                  : platformKey === "linkedin" || platformKey === "github" ? `Use the saved ${row.platform} profile URL.`
                    : "Use a public HTTPS URL.";
              const previewHref = getSocialLinkHref(row.platform, row.url);
              const updatedAt = row.updated_at && Number.isFinite(Date.parse(row.updated_at))
                ? new Date(row.updated_at).toLocaleString()
                : "";
              const opensInNewTab = previewHref && !previewHref.startsWith("mailto:") && !previewHref.startsWith("tel:");
              return (
                <div className="social-link-admin-row" key={row.id || index}>
                  <div className="social-link-admin-fields">
                    <label>Platform / display label
                      <input
                        required
                        value={row.platform || ""}
                        onChange={(event) => setSocialRows((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, platform: event.target.value } : item))}
                      />
                    </label>
                    <label>{inputLabel}
                      <input
                        required
                        type={inputType}
                        value={row.url || ""}
                        placeholder={platformKey === "whatsapp" || platformKey === "phone" ? "+<country code><number>" : ""}
                        onChange={(event) => setSocialRows((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, url: event.target.value } : item))}
                      />
                      <span className="social-link-help">{inputHint}</span>
                    </label>
                    <label className="social-link-visibility-control">Visible on Contact
                      <input
                        type="checkbox"
                        checked={row.visible !== false}
                        onChange={(event) => setSocialRows((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, visible: event.target.checked } : item))}
                      />
                      <span>{row.visible === false ? "OFF" : "ON"}</span>
                    </label>
                  </div>
                  <div className="social-link-admin-meta">
                    {previewHref
                      ? <a href={previewHref} target={opensInNewTab ? "_blank" : undefined} rel={opensInNewTab ? "noopener noreferrer" : undefined} aria-label={`Preview ${row.platform} link`}>
                        Preview {row.platform} <ArrowUpRight size={14} />
                      </a>
                      : <span>Enter valid details to preview this link.</span>}
                    {updatedAt && <span>Last updated {updatedAt}</span>}
                    <button type="button" disabled={saving} onClick={() => void removeSocialLink(row, index)}><Trash2 size={14} />Delete</button>
                  </div>
                </div>
              );
            })}
          </div>}
        {status && <p className="admin-form-status" role="status" aria-live="polite">{status}</p>}
        <button className="admin-primary-button" type="submit" disabled={saving || socialLoading}>
          <Save size={16} />{saving ? "Saving…" : "Save links"}
        </button>
      </form>
    </div>
  );

  return (
    <div className="admin-page"><div className="admin-page-heading"><div><span>PUBLIC CONTENT</span><h1>{resume ? "Resume" : about ? "About" : "Profile"}</h1></div></div>
      <form className="admin-panel admin-form" onSubmit={save}>
        {!resume && <div className="admin-form-grid">{profileFields[about ? "about" : "profile"].map(([key, label]) => (
          <label key={key}>{label}{key === "status"
            ? <select value={form.status || "published"} onChange={(event) => setValue(key, event.target.value)}><option value="draft">Draft</option><option value="published">Published</option></select>
            : key === "specialties" || key === "short_introduction" || key === "about" || key === "career_objective" || key === "subtitle"
            ? <textarea rows="4" value={Array.isArray(form[key]) ? form[key].join(", ") : form[key] || ""} onChange={(event) => setValue(key, event.target.value)} />
            : <input type={key === "email" ? "email" : "text"} required={key === "full_name"} value={form[key] || ""} onChange={(event) => setValue(key, event.target.value)} />}</label>
        ))}</div>}
        {!resume && !about && <div className="admin-form-grid">
          <div className="admin-profile-media-field"><label>Profile Photo<input type="file" accept="image/jpeg,image/png,image/webp" disabled={Boolean(uploadingImage) || profileLoading || !profileLoaded} onChange={(event) => uploadProfileImage(event, "profile_image")} /><ImagePreview src={imagePreviews.profile_image || form.profile_image} alt="Profile preview" />{uploadingImage === "profile_image" && <><span className="admin-upload-progress" role="progressbar" aria-label="Uploading profile photo"><span /></span><small role="status">Uploading image…</small></>}</label>{form.profile_image && <button type="button" disabled={saving || Boolean(uploadingImage)} onClick={() => void removeProfileImage("profile_image")}>Remove photo</button>}</div>
        </div>}
        {status && <p className="admin-form-status" role="status" aria-live="polite">{status}</p>}<button className="admin-primary-button" type="submit" disabled={Boolean(uploadingImage) || uploading || profileLoading || !profileLoaded || saving}><Save size={16} />{saving ? "Saving…" : resume ? "Save resume link" : "Save & publish"}</button>
        {resume && form.resume_url && <div className="resume-preview-row"><a href={form.resume_url} target="_blank" rel="noreferrer">{form.resume_filename || "View resume"}</a><button type="button" onClick={removeResume}><Trash2 size={15} />Remove</button></div>}
        {resume && <label>Upload PDF<input type="file" accept="application/pdf" disabled={uploading} onChange={uploadResume} /></label>}
        {resume && uploading && <p role="status">Uploading…</p>}
      </form>
    </div>
  );
}
