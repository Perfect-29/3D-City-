import { useEffect, useState } from "react";
import { Plus, Pencil, Trash2, X, Save } from "lucide-react";
import { supabase } from "../../lib/supabase.js";
import { uploadMedia } from "../../services/adminService.js";

const schemas = {
  skills: [["name", "Skill Name"], ["category", "Category"], ["icon", "Icon"], ["proficiency", "Proficiency (0–100)"], ["display_order", "Display Order"], ["visible", "Visible"]],
  education: [["degree", "Degree"], ["institution", "Institution"], ["university", "University"], ["department", "Department"], ["start_year", "Start Year"], ["end_year", "End Year"], ["cgpa", "CGPA"], ["description", "Description"], ["visible", "Visible"]],
  experience: [["company", "Company"], ["role", "Role"], ["employment_type", "Employment Type"], ["start_date", "Start Date"], ["end_date", "End Date"], ["description", "Description"], ["technologies", "Technologies"], ["status", "Status"]],
  achievements: [["title", "Title"], ["description", "Description"], ["organization", "Organization"], ["date", "Date"], ["image_url", "Image URL"], ["featured", "Featured"], ["status", "Status"]],
  certifications: [["name", "Name"], ["issuer", "Issuing Organization"], ["issue_date", "Issue Date"], ["credential_id", "Credential ID"], ["credential_url", "Credential URL"], ["certificate_url", "Certificate URL"], ["status", "Status"]],
  contact_messages: [["sender_name", "Sender"], ["sender_email", "Email"], ["subject", "Subject"], ["message", "Message"], ["is_read", "Read"]],
  website_settings: [["setting_key", "Setting Key"], ["setting_value", "Setting Value (JSON)"], ["public_visible", "Public"]],
};

export default function GenericAdmin({ table, title, readOnly = false }) {
  const [rows, setRows] = useState([]);
  const [editing, setEditing] = useState(null);
  const [status, setStatus] = useState("");

  const load = async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from(table).select("*").order("created_at", { ascending: false });
    if (error) setStatus(error.message);
    else setRows(data || []);
  };
  useEffect(() => { load(); }, [table]);

  const set = (key, value) => setEditing((current) => ({ ...current, [key]: value }));
  const save = async (event) => {
    event.preventDefault();
    const payload = { ...editing };
    ["technologies"].forEach((key) => {
      if (typeof payload[key] === "string") payload[key] = payload[key].split(",").map((item) => item.trim()).filter(Boolean);
    });
    if (typeof payload.setting_value === "string") {
      try { payload.setting_value = JSON.parse(payload.setting_value); } catch { setStatus("Setting value must be valid JSON."); return; }
    }
    const { error } = payload.id
      ? await supabase.from(table).update(payload).eq("id", payload.id)
      : await supabase.from(table).insert(payload);
    if (error) setStatus(error.message);
    else { setEditing(null); setStatus("Saved."); load(); }
  };
  const remove = async (row) => {
    if (!window.confirm("Delete this item?")) return;
    const { error } = await supabase.from(table).delete().eq("id", row.id);
    if (error) setStatus(error.message);
    else load();
  };
  const markRead = async (row) => {
    await supabase.from(table).update({ is_read: true }).eq("id", row.id);
    load();
  };
  const uploadDocument = async (event, field) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const isAchievement = table === "achievements";
      const allowedTypes = isAchievement
        ? ["image/jpeg", "image/png", "image/webp"]
        : ["image/jpeg", "image/png", "image/webp", "application/pdf"];
      const uploaded = await uploadMedia(
        isAchievement ? "achievement-media" : "certification-media",
        table,
        file,
        allowedTypes,
        (isAchievement ? 5 : 10) * 1024 * 1024,
      );
      set(field, uploaded.url);
      setStatus("File uploaded.");
    } catch (error) {
      setStatus(error.message);
    }
  };

  const fields = schemas[table] || [];
  return (
    <div className="admin-page">
      <div className="admin-page-heading"><div><span>CONTENT MANAGEMENT</span><h1>{title}</h1></div>{!readOnly && <button className="admin-primary-button" type="button" onClick={() => setEditing({})}><Plus size={16} />Add {title.replace(/s$/, "")}</button>}</div>
      {status && <div className="admin-toast">{status}<button type="button" onClick={() => setStatus("")}><X size={14} /></button></div>}
      <div className="admin-table-panel"><table className="admin-table"><thead><tr>{fields.slice(0, 4).map(([, label]) => <th key={label}>{label}</th>)}<th>Actions</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}>{fields.slice(0, 4).map(([key]) => <td key={key}>{typeof row[key] === "boolean" ? (row[key] ? "Yes" : "No") : (Array.isArray(row[key]) ? row[key].join(", ") : String(row[key] ?? "—"))}</td>)}<td><div className="admin-row-actions">{table === "contact_messages" && <button type="button" onClick={() => markRead(row)}>Read</button>} {!readOnly && <button type="button" onClick={() => setEditing(row)} aria-label={`Edit ${title}`}><Pencil /></button>}<button type="button" onClick={() => remove(row)} aria-label={`Delete ${title}`}><Trash2 /></button></div></td></tr>)}</tbody></table>{!rows.length && <p className="admin-empty">No entries yet.</p>}</div>
      {editing && !readOnly && <div className="admin-modal-backdrop"><form className="admin-editor" onSubmit={save}><div className="admin-editor-heading"><div><span>{title.toUpperCase()}</span><h2>{editing.id ? "Edit entry" : "Add entry"}</h2></div><button type="button" onClick={() => setEditing(null)}><X /></button></div><div className="admin-form-grid">{fields.map(([key, label]) => {
        const bool = ["visible", "featured", "is_read", "public_visible"].includes(key);
        const area = ["description", "message", "short_introduction", "about_me"].includes(key);
        const json = key === "setting_value";
        const statusField = ["status"].includes(key);
        return <label key={key}>{label}{bool ? <select value={String(editing[key] ?? false)} onChange={(event) => set(key, event.target.value === "true")}><option value="false">No</option><option value="true">Yes</option></select> : statusField ? <select value={editing[key] || "draft"} onChange={(event) => set(key, event.target.value)}><option value="draft">Draft</option><option value="published">Published</option></select> : json ? <textarea rows="5" value={typeof editing.setting_value === "string" ? editing.setting_value : JSON.stringify(editing.setting_value || {}, null, 2)} onChange={(event) => set(key, event.target.value)} /> : area ? <textarea rows="4" value={editing[key] || ""} onChange={(event) => set(key, event.target.value)} /> : <input type={key.includes("date") ? "date" : key.includes("year") || key === "display_order" || key === "proficiency" ? "number" : key.includes("url") ? "url" : "text"} value={editing[key] ?? ""} onChange={(event) => set(key, event.target.value)} />}</label>;
      })}</div>
      {(table === "achievements" || table === "certifications") && (
        <label>{table === "achievements" ? "Achievement Image" : "Certificate File"}
          <input type="file" accept={table === "achievements" ? "image/jpeg,image/png,image/webp" : "image/jpeg,image/png,image/webp,application/pdf"} onChange={(event) => uploadDocument(event, table === "achievements" ? "image_url" : "certificate_url")} />
        </label>
      )}
      <div className="admin-editor-actions"><button type="button" onClick={() => setEditing(null)}>Cancel</button><button type="submit" className="admin-primary-button"><Save size={16} />Save</button></div></form></div>}
    </div>
  );
}
