import { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Upload, Save, X, Eye, ArrowUpRight } from "lucide-react";
import { supabase } from "../../lib/supabase.js";
import { deleteMedia, deleteUnreferencedMedia, uploadMedia } from "../../services/adminService.js";
import { usePortfolio } from "../../context/PortfolioContext.jsx";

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
  const values = { ...project };
  delete values.id;
  delete values.created_at;
  delete values.updated_at;
  return {
    ...values,
    slug: String(project.slug || project.title || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, ""),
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
  const { refresh, changeVersion } = usePortfolio();
  const [projects, setProjects] = useState([]);
  const [editing, setEditing] = useState(null);
  const [viewingProject, setViewingProject] = useState(null);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [stagedUpload, setStagedUpload] = useState(null);

  const load = async () => {
    if (!supabase) {
      setLoading(false);
      setStatus("Configure Supabase before managing projects.");
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.from("projects").select("*").order("created_at", { ascending: false });
      if (error) setStatus(`Projects could not be loaded: ${error.message}`);
      else setProjects(data || []);
    } catch (error) {
      setStatus(`Projects could not be loaded: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void load(); }, [changeVersion]);

  const set = (key, value) => setEditing((current) => ({ ...current, [key]: value }));
  const filteredProjects = useMemo(() => {
    const value = search.trim().toLowerCase();
    return value
      ? projects.filter((project) => `${project.title || ""} ${project.slug || ""} ${project.category || ""} ${project.status || ""}`.toLowerCase().includes(value))
      : projects;
  }, [projects, search]);

  const closeEditor = async () => {
    if (saving) return;
    if (stagedUpload) {
      try {
        const { error } = await deleteMedia("project-media", stagedUpload.path);
        if (error) setStatus(`Editor closed, but the unused project image could not be removed: ${error.message}`);
      } catch (error) {
        setStatus(`Editor closed, but the unused project image could not be removed: ${error.message}`);
      }
    }
    setStagedUpload(null);
    setEditing(null);
  };

  const persist = async (status) => {
    if (!editing || !String(editing.title || "").trim()) {
      setStatus("Project title is required.");
      return;
    }
    const payload = projectPayload(editing, status);
    setSaving(true);
    try {
      const result = editing.id
        ? await supabase.from("projects").update(payload).eq("id", editing.id).select("*").single()
        : await supabase.from("projects").insert(payload).select("*").single();
      if (result.error) {
        setStatus(`Project could not be saved: ${result.error.message}`);
        return;
      }
      if (!result.data) {
        setStatus("Project save returned no database row.");
        return;
      }
      setProjects((current) => editing.id
        ? current.map((project) => project.id === result.data.id ? result.data : project)
        : [result.data, ...current]);
      setStagedUpload(null);
      setEditing(null);
      const oldImage = editing.id ? projects.find((project) => project.id === editing.id)?.image_url : "";
      let cleanupMessage = "";
      if (oldImage && oldImage !== result.data.image_url) {
        try {
          const cleanup = await deleteUnreferencedMedia("project-media", oldImage);
          if (!cleanup.deleted) cleanupMessage = ` ${cleanup.reason}`;
        } catch (error) {
          cleanupMessage = ` Project media cleanup failed: ${error.message}`;
        }
      }
      if (stagedUpload && stagedUpload.url !== result.data.image_url) {
        try {
          const { error: stagedCleanupError } = await deleteMedia("project-media", stagedUpload.path);
          if (stagedCleanupError) cleanupMessage += ` Unused uploaded image could not be removed: ${stagedCleanupError.message}`;
        } catch (error) {
          cleanupMessage += ` Unused uploaded image could not be removed: ${error.message}`;
        }
      }
      let refreshError;
      try {
        ({ error: refreshError } = await refresh());
      } catch (error) {
        refreshError = error;
      }
      setStatus(refreshError
        ? `Project saved, but portfolio refresh failed: ${refreshError.message}${cleanupMessage}`
        : `${payload.status === "published" ? "Project published." : "Draft saved."}${cleanupMessage}`);
    } catch (error) {
      setStatus(`Project could not be saved: ${error.message}`);
    } finally {
      setSaving(false);
    }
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
    try {
      const { data, error } = await supabase.from("projects").delete().eq("id", project.id).select("id").single();
      if (error) {
        setStatus(`Project could not be deleted: ${error.message}`);
        return;
      }
      if (!data) {
        setStatus("Project delete completed without confirming a database record.");
        return;
      }
      setProjects((current) => current.filter((item) => item.id !== project.id));
      let cleanup = null;
      if (project.image_url) {
        try {
          cleanup = await deleteUnreferencedMedia("project-media", project.image_url);
        } catch (cleanupError) {
          cleanup = { deleted: false, reason: `Media cleanup failed: ${cleanupError.message}` };
        }
      }
      let refreshError;
      try {
        ({ error: refreshError } = await refresh());
      } catch (error) {
        refreshError = error;
      }
      const cleanupMessage = cleanup?.deleted ? " Unused project media removed." : cleanup?.reason ? ` ${cleanup.reason}` : "";
      setStatus(refreshError
        ? `Project deleted, but portfolio refresh failed: ${refreshError.message}${cleanupMessage}`
        : `Project deleted.${cleanupMessage}`);
    } catch (error) {
      setStatus(`Project could not be deleted: ${error.message}`);
    }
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
      if (stagedUpload) {
        const { error: cleanupError } = await deleteMedia("project-media", stagedUpload.path);
        if (cleanupError) {
          const { error: uploadedCleanupError } = await deleteMedia("project-media", uploaded.path);
          throw new Error(`The previous staged image could not be removed: ${cleanupError.message}${uploadedCleanupError ? ` The new image could not be removed either: ${uploadedCleanupError.message}` : ""}`);
        }
      }
      setStagedUpload({ path: uploaded.path, url: uploaded.url });
      set("image_url", uploaded.url);
      setStatus("Image uploaded.");
    } catch (error) {
      setStatus(error.message);
    }
  };

  return (
    <div className="admin-page">
      <div className="admin-page-heading"><div><span>CONTENT</span><h1>Projects</h1></div><div className="admin-dashboard-tools"><input aria-label="Search projects" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search projects…" /><button className="admin-primary-button" type="button" onClick={() => { setStagedUpload(null); setEditing({ ...blank }); }}><Plus size={16} />Add project</button></div></div>
      {status && <div className="admin-toast">{status}<button type="button" onClick={() => setStatus("")}><X size={14} /></button></div>}
      <div className="admin-table-panel"><table className="admin-table"><thead><tr><th>Project</th><th>Category</th><th>Status</th><th>Actions</th></tr></thead><tbody>{filteredProjects.map((project) => <tr key={project.id}><td><strong>{project.title}</strong><small>{project.slug}</small></td><td>{project.category || "—"}</td><td><span className={`admin-status ${project.status}`}>{project.status}</span></td><td><div className="admin-row-actions"><button type="button" onClick={() => setViewingProject(project)} aria-label={`View ${project.title}`}><Eye /></button><button type="button" onClick={() => { setStagedUpload(null); setEditing(project); }} aria-label={`Edit ${project.title}`}><Pencil /></button><button type="button" onClick={() => remove(project)} aria-label={`Delete ${project.title}`}><Trash2 /></button></div></td></tr>)}</tbody></table>{loading ? <p className="admin-empty" role="status">Loading projects…</p> : !filteredProjects.length && <p className="admin-empty">{search ? "No projects match your search." : "No projects yet."}</p>}</div>
      {editing && <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && void closeEditor()}><form className="admin-editor" onSubmit={save}><div className="admin-editor-heading"><div><span>PROJECT EDITOR</span><h2>{editing.id ? "Edit project" : "New project"}</h2></div><button type="button" disabled={saving} onClick={() => void closeEditor()}><X /></button></div><div className="admin-form-grid">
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
        <div className="admin-span-2"><label>Project Image<input type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} />{editing.image_url && <img className="admin-image-preview" src={editing.image_url} alt="Project preview" />}</label>{editing.image_url && <button type="button" onClick={() => { if (window.confirm("Remove the project image when the project is saved?")) set("image_url", ""); }}>Remove image</button>}</div>
      </div><div className="admin-editor-actions"><button type="button" disabled={saving} onClick={saveDraft}>Save draft</button><button type="submit" className="admin-primary-button" disabled={saving}><Save size={16} />{saving ? "Saving…" : "Publish"}</button><button type="button" disabled={saving} onClick={() => void closeEditor()}>Cancel</button></div></form></div>}
      {viewingProject && <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setViewingProject(null)}><section className="admin-editor" role="dialog" aria-modal="true" aria-label={`Project details: ${viewingProject.title}`}><div className="admin-editor-heading"><div><span>PROJECT DETAILS</span><h2>{viewingProject.title}</h2></div><button type="button" onClick={() => setViewingProject(null)} aria-label="Close project details"><X /></button></div>{viewingProject.image_url && <img className="admin-image-preview" src={viewingProject.image_url} alt={`${viewingProject.title} preview`} />}<p>{viewingProject.description || viewingProject.problem_statement || "No project description has been added."}</p><p><strong>Technologies: </strong>{(viewingProject.technologies || []).join(", ") || "—"}</p><p><strong>Status: </strong>{viewingProject.status}</p><div className="admin-editor-actions">{viewingProject.github_url && <a href={viewingProject.github_url} target="_blank" rel="noreferrer">GitHub <ArrowUpRight size={14} /></a>}{viewingProject.demo_url && <a href={viewingProject.demo_url} target="_blank" rel="noreferrer">Live demo <ArrowUpRight size={14} /></a>}<button type="button" onClick={() => setViewingProject(null)}>Close</button></div></section></div>}
    </div>
  );
}
