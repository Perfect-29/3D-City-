import { useEffect, useMemo, useRef, useState } from "react";
import { Eye, Plus, Pencil, Trash2, X, Save } from "lucide-react";
import { supabase, isSupabaseConfigured } from "../../lib/supabase.js";
import { deleteMedia, deleteUnreferencedMedia, uploadMedia } from "../../services/adminService.js";
import { usePortfolio } from "../../context/PortfolioContext.jsx";
import { SECTION_VISIBILITY_SETTING_KEY } from "../../config/portfolioSections.js";

const schemas = {
  skills: [["name", "Skill Name"], ["category", "Category"], ["icon", "Icon"], ["proficiency", "Proficiency (0–100)"], ["display_order", "Display Order"], ["visible", "Visible"]],
  education: [["degree", "Degree"], ["institution", "Institution"], ["university", "University"], ["department", "Department"], ["start_year", "Start Year"], ["end_year", "End Year"], ["cgpa", "CGPA"], ["description", "Description"], ["visible", "Visible"], ["display_order", "Display Order"]],
  experience: [["role", "Position"], ["company", "Company"], ["employment_type", "Employment Type"], ["start_date", "Start Date"], ["end_date", "End Date"], ["description", "Description"], ["technologies", "Technologies"], ["status", "Status"], ["display_order", "Display Order"]],
  internships: [["role", "Position"], ["company", "Company"], ["start_date", "Start Date"], ["end_date", "End Date"], ["description", "Description"], ["technologies", "Technologies"], ["status", "Status"], ["display_order", "Display Order"]],
  achievements: [["title", "Title"], ["description", "Description"], ["organization", "Organization"], ["date", "Date"], ["image_url", "Image URL"], ["featured", "Featured"], ["status", "Status"], ["display_order", "Display Order"]],
  workshops: [["title", "Workshop"], ["organization", "Host"], ["description", "Description"], ["date", "Date"], ["image_url", "Image URL"], ["featured", "Featured"], ["status", "Status"], ["display_order", "Display Order"]],
  certifications: [["name", "Name"], ["issuer", "Issuing Organization"], ["issue_date", "Issue Date"], ["credential_id", "Credential ID"], ["credential_url", "Credential URL"], ["certificate_url", "Certificate URL"], ["status", "Status"], ["display_order", "Display Order"]],
  codingProfiles: [["platform", "Platform"], ["url", "Profile URL"], ["icon", "Icon"], ["visible", "Visible"], ["display_order", "Display Order"]],
  publications: [["title", "Title"], ["authors", "Authors"], ["publisher", "Publisher"], ["publication_date", "Publication Date"], ["description", "Description"], ["url", "Publication URL"], ["doi", "DOI"], ["featured", "Featured"], ["status", "Status"], ["display_order", "Display Order"]],
  contact_messages: [["sender_name", "Sender"], ["sender_email", "Email"], ["subject", "Subject"], ["message", "Message"], ["is_read", "Read"]],
  website_settings: [["setting_key", "Setting Key"], ["setting_value", "Setting Value (JSON)"], ["public_visible", "Public"]],
};

const requiredFields = {
  skills: ["name"],
  education: ["degree"],
  experience: ["role"],
  internships: ["role", "company"],
  achievements: ["title"],
  workshops: ["title"],
  certifications: ["name"],
  codingProfiles: ["platform", "url"],
  publications: ["title"],
  website_settings: ["setting_key"],
};

const booleanFields = new Set(["visible", "featured", "is_read", "public_visible"]);
const numberFields = new Set(["proficiency", "display_order", "start_year", "end_year"]);
const dateFields = new Set(["start_date", "end_date", "date", "issue_date", "publication_date"]);
const textAreaFields = new Set(["description", "message"]);
const listFields = new Set(["technologies"]);

function displayValue(value) {
  return Array.isArray(value) ? value.join(", ") : String(value ?? "—");
}

async function removeStagedUploads(uploads) {
  const results = await Promise.all(uploads.map(async ({ bucket, path }) => {
    try {
      return await deleteMedia(bucket, path);
    } catch (error) {
      return { error };
    }
  }));
  return results.find((result) => result.error)?.error;
}

function initialValues(fields, rowCount) {
  return Object.fromEntries(fields.map(([key]) => [
    key,
    key === "status" ? "draft"
      : booleanFields.has(key) ? key === "visible" || key === "public_visible"
        : key === "display_order" ? rowCount
          : listFields.has(key) ? ""
            : key === "setting_value" ? "{}" : "",
  ]));
}

export default function GenericAdmin({
  table,
  title,
  readOnly = false,
  variant,
  scope,
  scopeValue,
  defaultValues = {},
  fields: customFields,
}) {
  const { refresh, changeVersion } = usePortfolio();
  const schemaKey = variant || table;
  const fields = customFields || schemas[schemaKey] || schemas[table] || [];
  const required = requiredFields[schemaKey] || [];
  const [rows, setRows] = useState([]);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(false);
  const [status, setStatus] = useState({ type: "", message: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [search, setSearch] = useState("");
  const pendingUploads = useRef(new Map());

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!isSupabaseConfigured || !supabase) {
        setLoading(false);
        setStatus({ type: "error", message: "Configure Supabase before managing portfolio content." });
        return;
      }
      setLoading(true);
      try {
        let query = supabase.from(table).select("*").order("created_at", { ascending: false });
        if (table === "website_settings") query = query.neq("setting_key", SECTION_VISIBILITY_SETTING_KEY);
        if (scope) {
          query = scope === "employment_type"
            ? query.ilike(scope, "%intern%")
            : query.eq(scope, scopeValue);
        }
        const { data, error } = await query;
        if (!active) return;
        if (error) setStatus({ type: "error", message: `Could not load ${title.toLowerCase()}: ${error.message}` });
        else {
          const visibleRows = table === "experience" && schemaKey === "experience"
            ? (data || []).filter((row) => !String(row.employment_type || "").toLowerCase().includes("intern"))
            : data || [];
          setRows(visibleRows);
          setStatus({ type: "", message: "" });
        }
      } catch (error) {
        if (active) setStatus({ type: "error", message: `Could not load ${title.toLowerCase()}: ${error.message}` });
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [table, scope, scopeValue, title, schemaKey, changeVersion]);

  const filteredRows = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    if (!normalized) return rows;
    return rows.filter((row) => fields.some(([key]) => displayValue(row[key]).toLowerCase().includes(normalized)));
  }, [fields, rows, search]);

  const set = (key, value) => setEditing((current) => ({ ...current, [key]: value }));

  const closeEditor = async () => {
    const staged = [...pendingUploads.current.values()];
    pendingUploads.current.clear();
    const cleanupError = await removeStagedUploads(staged);
    setEditing(null);
    if (cleanupError) {
      setStatus({ type: "error", message: `Editor closed, but an unused uploaded file could not be removed: ${cleanupError.message}` });
    }
  };

  const openNew = () => {
    setViewing(false);
    setEditing({ ...initialValues(fields, rows.length), ...defaultValues });
  };

  const save = async (event) => {
    event.preventDefault();
    if (!supabase || !editing) return;
    for (const key of required) {
      if (!String(editing[key] || "").trim()) {
        setStatus({ type: "error", message: `${fields.find(([field]) => field === key)?.[1] || key} is required.` });
        return;
      }
    }
    const payload = { ...editing };
    delete payload.id;
    delete payload.created_at;
    delete payload.updated_at;
    for (const key of listFields) {
      if (typeof payload[key] === "string") {
        payload[key] = payload[key].split(",").map((item) => item.trim()).filter(Boolean);
      }
    }
    for (const key of numberFields) {
      if (payload[key] === "" || payload[key] === null) payload[key] = null;
      else if (payload[key] !== undefined) payload[key] = Number(payload[key]);
    }
    for (const key of dateFields) {
      if (payload[key] === "") payload[key] = null;
    }
    for (const key of ["url", "credential_url", "certificate_url"]) {
      if (!required.includes(key) && payload[key] === "") payload[key] = null;
    }
    if (typeof payload.setting_value === "string") {
      try {
        payload.setting_value = JSON.parse(payload.setting_value);
      } catch {
        setStatus({ type: "error", message: "Setting value must be valid JSON." });
        return;
      }
    }
    if (table === "website_settings" && payload.setting_key === SECTION_VISIBILITY_SETTING_KEY) {
      setStatus({ type: "error", message: "Manage portfolio section visibility in the dedicated visibility page." });
      return;
    }
    if (scope) payload[scope] = scopeValue;
    setSaving(true);
    setStatus({ type: "", message: "" });
    try {
      const result = editing.id
        ? await supabase.from(table).update(payload).eq("id", editing.id).select("*").single()
        : await supabase.from(table).insert(payload).select("*").single();
      if (result.error) {
        setStatus({ type: "error", message: `Could not save ${title.toLowerCase()}: ${result.error.message}` });
        return;
      }
      if (!result.data) {
        setStatus({ type: "error", message: `The ${title.toLowerCase()} save returned no database row.` });
        return;
      }
      setRows((current) => editing.id
        ? current.map((row) => row.id === result.data.id ? result.data : row)
        : [result.data, ...current]);
      const oldMedia = table === "achievements" ? editing.image_url
        : table === "certifications" ? editing.certificate_url : "";
      const mediaField = table === "achievements" ? "image_url"
        : table === "certifications" ? "certificate_url" : "";
      let cleanupMessage = "";
      if (oldMedia && mediaField && oldMedia !== result.data[mediaField]) {
        const bucket = table === "achievements" ? "achievement-media" : "certification-media";
        const cleanup = await deleteUnreferencedMedia(bucket, oldMedia);
        if (!cleanup.deleted && !cleanup.reason.startsWith("No configured")) cleanupMessage = ` ${cleanup.reason}`;
      }
      const detachedUploads = [...pendingUploads.current.entries()]
        .filter(([field, uploaded]) => payload[field] !== uploaded.url);
      pendingUploads.current.clear();
      setEditing(null);
      const cleanupError = await removeStagedUploads(detachedUploads.map(([, uploaded]) => uploaded));
      let refreshError;
      try {
        ({ error: refreshError } = await refresh());
      } catch (error) {
        refreshError = error;
      }
      const notices = [
        cleanupMessage.trim(),
        cleanupError && `An unused uploaded file could not be removed: ${cleanupError.message}`,
        refreshError && `Portfolio refresh failed: ${refreshError.message}`,
      ].filter(Boolean);
      setStatus({ type: notices.length ? "error" : "success", message: `${title.replace(/s$/, "")} saved.${notices.length ? ` ${notices.join(" ")}` : ""}` });
    } catch (error) {
      setStatus({ type: "error", message: `Could not save ${title.toLowerCase()}: ${error.message}` });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row) => {
    if (!supabase || !window.confirm(`Permanently delete "${row.title || row.name || row.role || row.platform || title}"?`)) return;
    setDeletingId(row.id);
    try {
      const { data, error } = await supabase.from(table).delete().eq("id", row.id).select("id").single();
      if (error) {
        setStatus({ type: "error", message: `Could not delete the record: ${error.message}` });
        return;
      }
      if (!data) {
        setStatus({ type: "error", message: "The delete completed without confirming a database record." });
        return;
      }
      setRows((current) => current.filter((item) => item.id !== row.id));
      const mediaField = table === "achievements" ? ["achievement-media", row.image_url]
        : table === "certifications" ? ["certification-media", row.certificate_url] : null;
      let cleanup = null;
      try {
        cleanup = mediaField ? await deleteUnreferencedMedia(...mediaField) : null;
      } catch (error) {
        cleanup = { deleted: false, reason: `The record was deleted, but media cleanup failed: ${error.message}` };
      }
      let refreshError;
      try {
        ({ error: refreshError } = await refresh());
      } catch (error) {
        refreshError = error;
      }
      const notices = [
        cleanup && !cleanup.deleted && !cleanup.reason.startsWith("No configured") ? cleanup.reason : "",
        cleanup?.deleted ? "Unused media removed." : "",
        refreshError ? `Portfolio refresh failed: ${refreshError.message}` : "",
      ].filter(Boolean);
      setStatus({ type: notices.length ? "error" : "success", message: `${title.replace(/s$/, "")} deleted.${notices.length ? ` ${notices.join(" ")}` : ""}` });
    } catch (error) {
      setStatus({ type: "error", message: `Could not delete the record: ${error.message}` });
    } finally {
      setDeletingId("");
    }
  };

  const markRead = async (row) => {
    try {
      const { data, error } = await supabase.from(table).update({ is_read: true }).eq("id", row.id).select("*").single();
      if (error) {
        setStatus({ type: "error", message: `Could not mark message as read: ${error.message}` });
        return;
      }
      setRows((current) => current.map((item) => item.id === row.id ? data : item));
      setStatus({ type: "success", message: "Message marked as read." });
    } catch (error) {
      setStatus({ type: "error", message: `Could not mark message as read: ${error.message}` });
    }
  };

  const uploadDocument = async (event, field) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const isImage = table === "achievements" || schemaKey === "workshops";
    const allowedTypes = isImage
      ? ["image/jpeg", "image/png", "image/webp"]
      : ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    const bucket = isImage ? "achievement-media" : "certification-media";
    setUploading(true);
    setStatus({ type: "", message: "" });
    try {
      const uploaded = await uploadMedia(bucket, table, file, allowedTypes, (isImage ? 5 : 10) * 1024 * 1024);
      const previous = pendingUploads.current.get(field);
      if (previous) {
        const { error: cleanupError } = await deleteMedia(previous.bucket, previous.path);
        if (cleanupError) {
          const { error: newUploadCleanupError } = await deleteMedia(bucket, uploaded.path);
          throw new Error(`The previous staged file could not be removed: ${cleanupError.message}${newUploadCleanupError ? ` The new upload could not be removed either: ${newUploadCleanupError.message}` : ""}`);
        }
      }
      pendingUploads.current.set(field, { bucket, path: uploaded.path, url: uploaded.url });
      set(field, uploaded.url);
      setStatus({ type: "success", message: "File uploaded. Save the entry to attach it." });
    } catch (error) {
      setStatus({ type: "error", message: error.message || "The file upload failed." });
    } finally {
      setUploading(false);
    }
  };

  const uploadField = table === "achievements" || schemaKey === "workshops"
    ? ["image_url", "Achievement image", "image/jpeg,image/png,image/webp"]
    : table === "certifications" ? ["certificate_url", "Certificate file", "image/jpeg,image/png,image/webp,application/pdf"] : null;

  const renderField = ([key, label]) => {
    const value = editing[key] ?? "";
    const isRequired = required.includes(key);
    if (booleanFields.has(key)) {
      return <label key={key}>{label}<select value={String(Boolean(value))} disabled={viewing} onChange={(event) => set(key, event.target.value === "true")}><option value="false">No</option><option value="true">Yes</option></select></label>;
    }
    if (key === "status") {
      return <label key={key}>{label}<select value={value || "draft"} disabled={viewing} onChange={(event) => set(key, event.target.value)}><option value="draft">Draft</option><option value="published">Published</option></select></label>;
    }
    if (key === "setting_value") {
      return <label className="admin-span-2" key={key}>{label}<textarea rows="7" required={isRequired} disabled={viewing} value={typeof value === "string" ? value : JSON.stringify(value || {}, null, 2)} onChange={(event) => set(key, event.target.value)} /></label>;
    }
    if (textAreaFields.has(key)) {
      return <label className="admin-span-2" key={key}>{label}<textarea rows={key === "message" ? 6 : 4} required={isRequired} disabled={viewing} value={value} onChange={(event) => set(key, event.target.value)} /></label>;
    }
    if (listFields.has(key)) {
      return <label key={key}>{label}<input required={isRequired} disabled={viewing} value={Array.isArray(value) ? value.join(", ") : value} placeholder="Separate values with commas" onChange={(event) => set(key, event.target.value)} /></label>;
    }
    const type = key.includes("date") ? "date"
      : numberFields.has(key) ? "number"
        : key.includes("url") ? "url" : key === "sender_email" ? "email" : "text";
    return <label key={key}>{label}<input type={type} required={isRequired} disabled={viewing} min={key === "proficiency" ? 0 : undefined} max={key === "proficiency" ? 100 : undefined} value={value} onChange={(event) => set(key, event.target.value)} /></label>;
  };

  return (
    <div className="admin-page">
      <div className="admin-page-heading">
        <div><span>CONTENT MANAGEMENT</span><h1>{title}</h1></div>
        <div className="admin-dashboard-tools">
          <input aria-label={`Search ${title}`} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Search ${title.toLowerCase()}…`} />
          {!readOnly && <button className="admin-primary-button" type="button" onClick={openNew}><Plus size={16} />Add {title.replace(/s$/, "")}</button>}
        </div>
      </div>
      {status.message && <div className={`admin-toast ${status.type}`} role={status.type === "error" ? "alert" : "status"}>{status.message}<button type="button" onClick={() => setStatus({ type: "", message: "" })} aria-label="Dismiss notification"><X size={14} /></button></div>}
      <div className="admin-table-panel">
        <table className="admin-table">
          <thead><tr>{fields.slice(0, 4).map(([, label]) => <th key={label}>{label}</th>)}<th>Actions</th></tr></thead>
          <tbody>{filteredRows.map((row) => <tr key={row.id}>
            {fields.slice(0, 4).map(([key]) => <td key={key}>{typeof row[key] === "boolean" ? (row[key] ? "Yes" : "No") : displayValue(row[key])}</td>)}
            <td><div className="admin-row-actions">
              <button type="button" onClick={() => { setViewing(true); setEditing(row); }} aria-label={`View ${title}`}><Eye /></button>
              {table === "contact_messages" && !row.is_read && <button type="button" onClick={() => void markRead(row)}>Mark read</button>}
              {!readOnly && <button type="button" onClick={() => { setViewing(false); setEditing(row); }} aria-label={`Edit ${title}`}><Pencil /></button>}
              <button type="button" disabled={deletingId === row.id} onClick={() => void remove(row)} aria-label={`Delete ${title}`}><Trash2 /></button>
            </div></td>
          </tr>)}</tbody>
        </table>
        {loading ? <p className="admin-empty" role="status">Loading {title.toLowerCase()}…</p>
          : status.type === "error" ? <p className="admin-empty" role="status">{title} content is unavailable until the database request succeeds.</p>
          : filteredRows.length ? null
            : <p className="admin-empty" role="status">{search ? "No entries match your search." : `No ${title.toLowerCase()} have been added yet.`}</p>}
      </div>
      {editing && (
        <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setEditing(null)}>
          <form className="admin-editor" onSubmit={viewing ? (event) => event.preventDefault() : save}>
            <div className="admin-editor-heading"><div><span>{title.toUpperCase()}</span><h2>{viewing ? "View entry" : editing.id ? "Edit entry" : "Add entry"}</h2></div><button type="button" disabled={saving || uploading} onClick={() => void closeEditor()} aria-label="Close editor"><X /></button></div>
            <div className="admin-form-grid">{fields.map(renderField)}</div>
            {uploadField && !viewing && (
              <div className="admin-editor-media"><label htmlFor={`upload-${table}-${uploadField[0]}`}>{uploadField[1]}</label><input id={`upload-${table}-${uploadField[0]}`} type="file" accept={uploadField[2]} disabled={uploading} onChange={(event) => void uploadDocument(event, uploadField[0])} />
                {editing[uploadField[0]] && (editing[uploadField[0]].toLowerCase().includes(".pdf")
                  ? <a href={editing[uploadField[0]]} target="_blank" rel="noreferrer">View uploaded file</a>
                  : <img className="admin-image-preview" src={editing[uploadField[0]]} alt={`${uploadField[1]} preview`} />)}
                  {editing[uploadField[0]] && <button type="button" onClick={() => {
                    if (window.confirm(`Remove this ${uploadField[1].toLowerCase()} when the entry is saved?`)) set(uploadField[0], "");
                  }}>Remove file</button>}
              </div>
            )}
            {viewing && uploadField && editing[uploadField[0]] && <p>{editing[uploadField[0]].toLowerCase().includes(".pdf") ? <a href={editing[uploadField[0]]} target="_blank" rel="noreferrer">View uploaded file</a> : <img className="admin-image-preview" src={editing[uploadField[0]]} alt={`${uploadField[1]} preview`} />}</p>}
            <div className="admin-editor-actions"><button type="button" disabled={saving || uploading} onClick={() => void closeEditor()}>{viewing ? "Close" : "Cancel"}</button>{!viewing && <button type="submit" className="admin-primary-button" disabled={saving || uploading}><Save size={16} />{saving ? "Saving…" : "Save"}</button>}</div>
          </form>
        </div>
      )}
    </div>
  );
}
