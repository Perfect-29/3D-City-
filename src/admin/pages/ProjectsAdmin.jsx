import { useEffect, useState } from "react";
import { Plus, Pencil, Trash2, Upload, Save, X } from "lucide-react";
import { supabase } from "../../lib/supabase.js";
import { uploadMedia } from "../../services/adminService.js";

const blank = {
  title: "", slug: "", description: "", problem_statement: "", solution: "",
  research: "", wireframe_urls: [], visual_design: "", iterations: "",
  final_result: "", technical_decisions: "", screenshot_urls: [],
  technologies: [], github_url: "", demo_url: "", category: "",
  featured: false, status: "draft", image_url: "",
};

function splitList(value, separator = /\r?\n/) {
  const items = Array.isArray(value) ? value : String(value || "").split(separator);
  return items.map((item) => String(item).trim()).filter(Boolean);
}

function projectPayload(project, status) {
  return {
    ...project,
    status,
    technologies: splitList(project.technologies, /,/),
    wireframe_urls: splitList(project.wireframe_urls),
    screenshot_urls: splitList(project.screenshot_urls),
  };
}

function isWebUrl(value) {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function missingCaseStudyDetails(project) {
  const missing = [];
  if (!project.description?.trim()) missing.push("project brief");
  if (!project.problem_statement?.trim()) missing.push("problem statement");
  if (!project.research?.trim()) missing.push("research");
  const wireframes = splitList(project.wireframe_urls);
  if (!wireframes.length) missing.push("wireframe image");
  else if (wireframes.some((url) => !isWebUrl(url))) missing.push("valid wireframe image URLs");
  if (!project.visual_design?.trim()) missing.push("visual design");
  if (!project.iterations?.trim()) missing.push("iterations");
  if (!(project.final_result || project.solution)?.trim()) missing.push("final result");
  const screenshots = splitList(project.screenshot_urls);
  if (!screenshots.length) missing.push("screenshots");
  else if (screenshots.some((url) => !isWebUrl(url))) missing.push("valid screenshot image URLs");
  if (!project.technical_decisions?.trim()) missing.push("technical decisions");
  if (!project.demo_url?.trim()) missing.push("live demo URL");
  if (!project.github_url?.trim()) missing.push("GitHub URL");
  return missing;
}

export default function ProjectsAdmin() {
  const [projects, setProjects] = useState([]);
  const [editing, setEditing] = useState(null);
  const [status, setStatus] = useState("");

  const load = async () => {
    const { data } = await supabase.from("projects").select("*").order("created_at", { ascending: false });
    setProjects(data || []);
  };
  useEffect(() => { if (supabase) load(); }, []);

  const set = (key, value) => setEditing((current) => ({ ...current, [key]: value }));

  const persist = async (status) => {
    const payload = projectPayload(editing, status);
    const { error } = editing.id
      ? await supabase.from("projects").update(payload).eq("id", editing.id)
      : await supabase.from("projects").insert(payload);
    if (error) setStatus(error.message);
    else { setStatus(payload.status === "published" ? "Project published." : "Draft saved."); setEditing(null); load(); }
  };

  const save = (event) => {
    event.preventDefault();
    const missing = missingCaseStudyDetails(editing);
    if (missing.length) {
      setStatus(`Complete before publishing: ${missing.join(", ")}.`);
      return;
    }
    void persist("published");
  };

  const saveDraft = () => { void persist("draft"); };

  const remove = async (project) => {
    if (!window.confirm(`Delete "${project.title}"?`)) return;
    const { error } = await supabase.from("projects").delete().eq("id", project.id);
    if (error) setStatus(error.message);
    else load();
  };

  const upload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setStatus("Use a JPG, PNG, or WebP image smaller than 5 MB.");
      return;
    }
    setStatus("Uploading…");
    try {
      const uploaded = await uploadMedia("project-media", "projects", file, ["image/jpeg", "image/png", "image/webp"], 5 * 1024 * 1024);
      set("image_url", uploaded.url);
      setStatus("Image uploaded.");
    } catch (error) {
      setStatus(error.message);
    }
  };

  return (
    <div className="admin-page">
      <div className="admin-page-heading"><div><span>CONTENT</span><h1>Projects</h1></div><button className="admin-primary-button" type="button" onClick={() => setEditing({ ...blank })}><Plus size={16} />Add project</button></div>
      {status && <div className="admin-toast">{status}<button type="button" onClick={() => setStatus("")}><X size={14} /></button></div>}
      <div className="admin-table-panel"><table className="admin-table"><thead><tr><th>Project</th><th>Category</th><th>Status</th><th>Actions</th></tr></thead><tbody>{projects.map((project) => <tr key={project.id}><td><strong>{project.title}</strong><small>{project.slug}</small></td><td>{project.category || "—"}</td><td><span className={`admin-status ${project.status}`}>{project.status}</span></td><td><div className="admin-row-actions"><button type="button" onClick={() => setEditing(project)} aria-label={`Edit ${project.title}`}><Pencil /></button><button type="button" onClick={() => remove(project)} aria-label={`Delete ${project.title}`}><Trash2 /></button></div></td></tr>)}</tbody></table>{!projects.length && <p className="admin-empty">No projects yet.</p>}</div>
      {editing && <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setEditing(null)}><form className="admin-editor" onSubmit={save}><div className="admin-editor-heading"><div><span>PROJECT EDITOR</span><h2>{editing.id ? "Edit project" : "New project"}</h2></div><button type="button" onClick={() => setEditing(null)}><X /></button></div><div className="admin-form-grid">
        <label>Project Title<input required value={editing.title || ""} onChange={(event) => set("title", event.target.value)} /></label>
        <label>Slug<input value={editing.slug || ""} onChange={(event) => set("slug", event.target.value)} /></label>
        <label>Category<input value={editing.category || ""} onChange={(event) => set("category", event.target.value)} /></label>
        <label>Technologies<input value={Array.isArray(editing.technologies) ? editing.technologies.join(", ") : editing.technologies || ""} onChange={(event) => set("technologies", event.target.value)} /></label>
        <label className="admin-span-2">Project Brief<textarea rows="3" value={editing.description || ""} onChange={(event) => set("description", event.target.value)} /></label>
        <label className="admin-span-2">Problem Statement<textarea rows="3" value={editing.problem_statement || ""} onChange={(event) => set("problem_statement", event.target.value)} /></label>
        <label className="admin-span-2">Research<textarea rows="3" value={editing.research || ""} onChange={(event) => set("research", event.target.value)} /></label>
        <label className="admin-span-2">Wireframe Image URLs <small>Required to publish. One public image URL per line.</small><textarea rows="3" value={Array.isArray(editing.wireframe_urls) ? editing.wireframe_urls.join("\n") : editing.wireframe_urls || ""} onChange={(event) => set("wireframe_urls", event.target.value)} /></label>
        <label className="admin-span-2">Visual Design<textarea rows="3" value={editing.visual_design || ""} onChange={(event) => set("visual_design", event.target.value)} /></label>
        <label className="admin-span-2">Iterations<textarea rows="3" value={editing.iterations || ""} onChange={(event) => set("iterations", event.target.value)} /></label>
        <label className="admin-span-2">Final Result<textarea rows="3" value={editing.final_result || editing.solution || ""} onChange={(event) => set("final_result", event.target.value)} /></label>
        <label className="admin-span-2">Technical Decisions<textarea rows="3" value={editing.technical_decisions || ""} onChange={(event) => set("technical_decisions", event.target.value)} /></label>
        <label className="admin-span-2">Screenshot Image URLs <small>Required to publish. One public image URL per line.</small><textarea rows="3" value={Array.isArray(editing.screenshot_urls) ? editing.screenshot_urls.join("\n") : editing.screenshot_urls || ""} onChange={(event) => set("screenshot_urls", event.target.value)} /></label>
        <label>GitHub URL<input type="url" value={editing.github_url || ""} onChange={(event) => set("github_url", event.target.value)} /></label>
        <label>Live Demo URL<input type="url" value={editing.demo_url || ""} onChange={(event) => set("demo_url", event.target.value)} /></label>
        <label>Status<select value={editing.status || "draft"} onChange={(event) => set("status", event.target.value)}><option value="draft">Draft</option><option value="published">Published</option></select></label>
        <label>Featured<select value={String(editing.featured)} onChange={(event) => set("featured", event.target.value === "true")}><option value="false">No</option><option value="true">Yes</option></select></label>
        <label className="admin-span-2">Project Image<input type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} />{editing.image_url && <img className="admin-image-preview" src={editing.image_url} alt="Project preview" />}</label>
      </div><div className="admin-editor-actions"><button type="button" onClick={saveDraft}>Save draft</button><button type="submit" className="admin-primary-button"><Save size={16} />Publish</button></div></form></div>}
    </div>
  );
}
