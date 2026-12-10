import { useEffect, useRef, useState } from "react";
import {
  UploadCloud, FolderOpen, Replace, Eye, Trash2, Save, Send, X,
  Image as ImageIcon, RotateCcw, CheckCircle2, AlertCircle,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "../../lib/supabase.js";
import { deleteMedia, deleteUnreferencedMedia, uploadMedia } from "../../services/adminService.js";
import { usePortfolio } from "../../context/PortfolioContext.jsx";

const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
const maxBytes = 5 * 1024 * 1024;

const defaultControls = {
  fit: "cover",
  position: "50% 50%",
  radius: 18,
};

async function cleanupHeroMedia(urls, keepUrl = "") {
  const uniqueUrls = [...new Set(urls.filter((url) => url && url !== keepUrl))];
  const results = await Promise.all(uniqueUrls.map(async (url) => {
    try {
      const cleanup = await deleteUnreferencedMedia("profile-media", url);
      return cleanup.deleted ? "" : cleanup.reason;
    } catch (error) {
      return `Hero media cleanup failed: ${error.message}`;
    }
  }));
  return results.filter(Boolean);
}

async function getRefreshWarning(refresh) {
  try {
    const { error } = await refresh();
    return error ? `Portfolio refresh failed: ${error.message}` : "";
  } catch (error) {
    return `Portfolio refresh failed: ${error.message}`;
  }
}

function readImageMetadata(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      resolve({ width: image.naturalWidth, height: image.naturalHeight, url });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("The selected image could not be read."));
    };
    image.src = url;
  });
}

export default function HeroImageStudio() {
  const { refresh } = usePortfolio();
  const [profile, setProfile] = useState(null);
  const [draft, setDraft] = useState(null);
  const [published, setPublished] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [localPreview, setLocalPreview] = useState("");
  const [metadata, setMetadata] = useState(null);
  const [controls, setControls] = useState(defaultControls);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [status, setStatus] = useState({ type: "", message: "" });
  const fileInputRef = useRef(null);
  const previewUrlRef = useRef("");

  useEffect(() => {
    let active = true;
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      setStatus({ type: "error", message: "Configure Supabase before managing the hero image." });
      return undefined;
    }

    Promise.all([
      supabase.from("profiles").select("*").limit(1).maybeSingle(),
      supabase.from("website_settings").select("*").eq("setting_key", "hero_image_studio").maybeSingle(),
    ]).then(([profileResult, settingResult]) => {
      if (!active) return;
      if (profileResult.error) throw profileResult.error;
      if (settingResult.error) throw settingResult.error;
      const nextProfile = profileResult.data;
      const setting = settingResult.data?.setting_value || {};
      setProfile(nextProfile);
      setDraft(setting.draft || null);
      setPublished(setting.published || (nextProfile?.profile_background_image
        ? { url: nextProfile.profile_background_image, fit: "cover", position: "50% 50%", radius: 18 }
        : null));
      if (setting.draft) {
        setControls({
          fit: setting.draft.fit || "cover",
          position: setting.draft.position || "50% 50%",
          radius: setting.draft.radius ?? 18,
        });
      } else if (setting.published) {
        setControls({
          fit: setting.published.fit || "cover",
          position: setting.published.position || "50% 50%",
          radius: setting.published.radius ?? 18,
        });
      }
      setLoading(false);
    }).catch((error) => {
      if (!active) return;
      setLoading(false);
      setStatus({ type: "error", message: error.message || "Hero image management could not be loaded." });
    });
    return () => {
      active = false;
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (!previewOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setPreviewOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [previewOpen]);

  const clearLocalPreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = "";
    }
  };

  const selectFile = async (file) => {
    setStatus({ type: "", message: "" });
    if (!file) return;
    if (!allowedTypes.includes(file.type)) {
      setStatus({ type: "error", message: "Use a JPG, JPEG, PNG, or WEBP image." });
      return;
    }
    if (file.size > maxBytes) {
      setStatus({ type: "error", message: "The image must be 5 MB or smaller." });
      return;
    }
    try {
      const imageMetadata = await readImageMetadata(file);
      clearLocalPreview();
      previewUrlRef.current = imageMetadata.url;
      setSelectedFile(file);
      setLocalPreview(imageMetadata.url);
      setMetadata({
        width: imageMetadata.width,
        height: imageMetadata.height,
        size: file.size,
        type: file.type,
        name: file.name,
      });
    } catch (error) {
      setStatus({ type: "error", message: error.message });
    }
  };

  const uploadSelectedFile = async () => {
    if (!selectedFile)     return draft ? { ...draft, ...controls, fit: "cover" } : null;
    const uploaded = await uploadMedia(
      "profile-media",
      "hero",
      selectedFile,
      allowedTypes,
      maxBytes,
    );
    return {
      url: uploaded.url,
      path: uploaded.path,
      name: selectedFile.name,
      size: selectedFile.size,
      type: selectedFile.type,
      width: metadata?.width,
      height: metadata?.height,
      ...controls,
      fit: "cover",
    };
  };

  const saveSetting = async (value) => {
    const payload = { draft: value.draft, published: value.published };
    const existing = await supabase
      .from("website_settings")
      .select("id")
      .eq("setting_key", "hero_image_studio")
      .maybeSingle();
    if (existing.error) throw existing.error;
    const settingResult = existing.data?.id
      ? await supabase.from("website_settings").update({
          setting_value: payload,
          public_visible: true,
        }).eq("id", existing.data.id)
      : await supabase.from("website_settings").insert({
          setting_key: "hero_image_studio",
          setting_value: payload,
          public_visible: true,
        });
    if (settingResult.error) throw settingResult.error;
  };

  const saveDraft = async () => {
    if (!selectedFile && !draft) {
      setStatus({ type: "error", message: "Choose an image or replace the existing draft first." });
      return;
    }
    setSaving(true);
    setStatus({ type: "", message: "" });
    let uploadedPath = "";
    try {
      const nextDraft = await uploadSelectedFile();
      if (selectedFile) uploadedPath = nextDraft.path;
      await saveSetting({ draft: nextDraft, published });
      setDraft(nextDraft);
      setSelectedFile(null);
      clearLocalPreview();
      setLocalPreview("");
      const cleanupMessages = await cleanupHeroMedia([draft?.url], nextDraft.url);
      const refreshWarning = await getRefreshWarning(refresh);
      const warnings = [...cleanupMessages, refreshWarning].filter(Boolean);
      setStatus({
        type: "success",
        message: `Hero image draft saved.${warnings.length ? ` ${warnings.join(" ")}` : ""}`,
      });
    } catch (error) {
      let message = error.message || "Draft save failed.";
      if (uploadedPath) {
        try {
          const { error: cleanupError } = await deleteMedia("profile-media", uploadedPath);
          if (cleanupError) message += ` Cleanup of the failed upload could not complete: ${cleanupError.message}`;
        } catch (cleanupError) {
          message += ` Cleanup of the failed upload could not complete: ${cleanupError.message}`;
        }
      }
      setStatus({ type: "error", message });
    } finally {
      setSaving(false);
    }
  };

  const publish = async () => {
    if (!selectedFile && !draft) {
      setStatus({ type: "error", message: "Choose or save an image before publishing." });
      return;
    }
    if (!profile?.id) {
      setStatus({ type: "error", message: "No profile row is available. Add the portfolio profile before publishing." });
      return;
    }
    if (!window.confirm("Publish this image to the live portfolio?")) return;
    setSaving(true);
    setStatus({ type: "", message: "" });
    let uploadedPath = "";
    let settingSaved = false;
    try {
      const nextPublished = await uploadSelectedFile();
      if (selectedFile) uploadedPath = nextPublished.path;
      await saveSetting({ draft: nextPublished, published: nextPublished });
      settingSaved = true;
      const profileResult = await supabase
        .from("profiles")
        .update({ profile_background_image: nextPublished.url })
        .eq("id", profile.id)
        .select("*")
        .single();
      if (profileResult.error) throw profileResult.error;
      setProfile(profileResult.data);
      setDraft(nextPublished);
      setPublished(nextPublished);
      setSelectedFile(null);
      clearLocalPreview();
      setLocalPreview("");
      const cleanupMessages = await cleanupHeroMedia([
        draft?.url,
        published?.url,
        profile?.profile_background_image,
      ], nextPublished.url);
      const refreshWarning = await getRefreshWarning(refresh);
      const warnings = [...cleanupMessages, refreshWarning].filter(Boolean);
      setStatus({
        type: "success",
        message: `Hero image published to the portfolio.${warnings.length ? ` ${warnings.join(" ")}` : ""}`,
      });
    } catch (error) {
      let message = error.message || "Publishing failed.";
      if (uploadedPath && !settingSaved) {
        try {
          const { error: cleanupError } = await deleteMedia("profile-media", uploadedPath);
          if (cleanupError) message += ` Cleanup of the failed upload could not complete: ${cleanupError.message}`;
        } catch (cleanupError) {
          message += ` Cleanup of the failed upload could not complete: ${cleanupError.message}`;
        }
      }
      setStatus({ type: "error", message });
    } finally {
      setSaving(false);
    }
  };

  const removeImage = async () => {
    if (!draft && !published) return;
    if (!window.confirm("Remove the Hero Image Studio draft and live image?")) return;
    setSaving(true);
    setStatus({ type: "", message: "" });
    try {
      const previousUrls = [
        draft?.url,
        published?.url,
        profile?.profile_background_image,
      ];
      await saveSetting({ draft: null, published: null });
      if (profile?.id) {
        const profileResult = await supabase
          .from("profiles")
          .update({ profile_background_image: null })
          .eq("id", profile.id);
        if (profileResult.error) throw profileResult.error;
      }
      const cleanupMessages = await cleanupHeroMedia(previousUrls);
      setDraft(null);
      setPublished(null);
      setSelectedFile(null);
      clearLocalPreview();
      setLocalPreview("");
      setMetadata(null);
      setControls(defaultControls);
      const refreshWarning = await getRefreshWarning(refresh);
      const warnings = [...cleanupMessages, refreshWarning].filter(Boolean);
      setStatus({
        type: "success",
        message: `Hero image removed.${warnings.length ? ` ${warnings.join(" ")}` : ""}`,
      });
    } catch (error) {
      setStatus({ type: "error", message: error.message || "Remove failed." });
    } finally {
      setSaving(false);
    }
  };

  const previewSource = localPreview || draft?.url || published?.url || "";
  const activeControls = selectedFile ? controls : draft ? {
    fit: draft.fit || controls.fit,
    position: draft.position || controls.position,
    radius: draft.radius ?? controls.radius,
  } : published ? {
    fit: published.fit || controls.fit,
    position: published.position || controls.position,
    radius: published.radius ?? controls.radius,
  } : controls;

  const setControl = (key, value) => {
    setControls((current) => ({ ...current, [key]: value }));
  };

  return (
    <div className="admin-page hero-studio-page">
      <div className="admin-page-heading">
        <div><span>PUBLIC HERO MEDIA</span><h1>Hero Image Management</h1></div>
        <div className="hero-studio-heading-actions">
          <button className="admin-secondary-button" type="button" onClick={() => setPreviewOpen(true)} disabled={!previewSource}>
            <Eye size={16} />Preview Image
          </button>
        </div>
      </div>

      {loading ? (
        <div className="hero-studio-panel hero-studio-loading" role="status"><span className="admin-spinner" />Loading hero image…</div>
      ) : (
        <div className="hero-studio-layout">
          <section className="hero-studio-workspace">
            <div
              className={`hero-studio-dropzone${dragging ? " is-dragging" : ""}`}
              onDragEnter={(event) => { event.preventDefault(); setDragging(true); }}
              onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                void selectFile(event.dataTransfer.files?.[0]);
              }}
            >
              {previewSource ? (
                <img
                  src={previewSource}
                  alt="Selected hero preview"
                  style={{
                    objectFit: "cover",
                    objectPosition: activeControls.position,
                    borderRadius: `${activeControls.radius}px`,
                  }}
                />
              ) : (
                <div className="hero-studio-empty">
                  <ImageIcon size={32} />
                  <strong>No hero image selected</strong>
                  <span>Drop an image here or browse from your device</span>
                </div>
              )}
              {previewSource && <span className="hero-studio-preview-label">LIVE COMPOSITION PREVIEW</span>}
            </div>

            <div className="hero-studio-upload-actions">
              <input
                ref={fileInputRef}
                className="hero-studio-file-input"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  void selectFile(file);
                }}
              />
              <button className="admin-primary-button" type="button" onClick={() => fileInputRef.current?.click()}>
                {previewSource ? <Replace size={16} /> : <FolderOpen size={16} />}
                {previewSource ? "Replace Image" : "Browse Files"}
              </button>
              {selectedFile && (
                <button className="admin-secondary-button" type="button" onClick={() => {
                  setSelectedFile(null);
                  clearLocalPreview();
                  setLocalPreview("");
                  setMetadata(null);
                }}>
                  <RotateCcw size={16} />Reset selection
                </button>
              )}
            </div>
          </section>

          <aside className="hero-studio-controls">
            <section className="hero-studio-control-panel">
              <div className="hero-studio-panel-heading"><span>IMAGE SETTINGS</span><h2>Composition</h2></div>
              <label>
                Image position
                <select value={controls.position} onChange={(event) => setControl("position", event.target.value)}>
                  <option value="50% 50%">Center</option>
                  <option value="50% 20%">Top</option>
                  <option value="50% 80%">Bottom</option>
                  <option value="20% 50%">Left</option>
                  <option value="80% 50%">Right</option>
                </select>
              </label>
              <label>
                Border radius
                <input type="range" min="0" max="80" value={controls.radius} onChange={(event) => setControl("radius", Number(event.target.value))} />
                <span className="hero-studio-range-value">{controls.radius}px</span>
              </label>
            </section>

            <section className="hero-studio-control-panel">
              <div className="hero-studio-panel-heading"><span>FILE DETAILS</span><h2>Metadata</h2></div>
              {metadata || draft || published ? (
                <dl className="hero-studio-meta">
                  <div><dt>File</dt><dd>{metadata?.name || draft?.name || published?.name || "Existing image"}</dd></div>
                  <div><dt>Dimensions</dt><dd>{metadata ? `${metadata.width} × ${metadata.height}` : draft?.width && draft?.height ? `${draft.width} × ${draft.height}` : "Not stored"}</dd></div>
                  <div><dt>Size</dt><dd>{metadata ? `${(metadata.size / 1024 / 1024).toFixed(2)} MB` : draft?.size ? `${(draft.size / 1024 / 1024).toFixed(2)} MB` : "Not stored"}</dd></div>
                  <div><dt>Format</dt><dd>{metadata?.type?.split("/")[1]?.toUpperCase() || draft?.type?.split("/")[1]?.toUpperCase() || published?.type?.split("/")[1]?.toUpperCase() || "Unknown"}</dd></div>
                </dl>
              ) : (
                <p className="hero-studio-meta-empty">Select an image to see dimensions, size, and format.</p>
              )}
            </section>

            <section className="hero-studio-control-panel hero-studio-actions">
              <div className="hero-studio-panel-heading"><span>ACTIONS</span><h2>Publish control</h2></div>
              {status.message && (
                <p className={`hero-studio-status ${status.type}`} role="status" aria-live="polite">
                  {status.type === "success" ? <CheckCircle2 size={16} /> : status.type === "error" ? <AlertCircle size={16} /> : null}
                  {status.message}
                </p>
              )}
              <button className="admin-secondary-button" type="button" onClick={saveDraft} disabled={saving}>
                <Save size={16} />{saving ? "Saving…" : "Save Changes"}
              </button>
              <button className="admin-primary-button" type="button" onClick={publish} disabled={saving}>
                <Send size={16} />Publish to Portfolio
              </button>
              <button className="hero-studio-remove" type="button" onClick={removeImage} disabled={saving || (!draft && !published)}>
                <Trash2 size={16} />Remove Image
              </button>
            </section>
          </aside>
        </div>
      )}

      {previewOpen && previewSource && (
        <div className="hero-studio-modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setPreviewOpen(false);
        }}>
          <section className="hero-studio-modal" role="dialog" aria-modal="true" aria-label="Hero image preview">
            <button type="button" className="hero-studio-modal-close" onClick={() => setPreviewOpen(false)} aria-label="Close preview">
              <X size={18} />
            </button>
            <img
              src={previewSource}
              alt="Expanded hero image preview"
              style={{
                objectFit: "cover",
                objectPosition: activeControls.position,
                borderRadius: `${activeControls.radius}px`,
              }}
            />
          </section>
        </div>
      )}
    </div>
  );
}
