import { useEffect, useState } from "react";
import { FolderKanban, Wrench, BadgeCheck, Award, MessageSquare, Eye, FilePenLine, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabase.js";

export default function Dashboard() {
  const [counts, setCounts] = useState({});
  const [activities, setActivities] = useState([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!supabase) return;
    const tables = ["projects", "skills", "certifications", "achievements", "contact_messages"];
    Promise.all([
      ...tables.map((table) => supabase.from(table).select("*", { count: "exact", head: true })),
      supabase.from("projects").select("*", { count: "exact", head: true }).eq("status", "published"),
      supabase.from("projects").select("*", { count: "exact", head: true }).eq("status", "draft"),
    ]).then((results) => {
      setCounts(Object.fromEntries([
        ...tables.map((table, index) => [table, results[index].count || 0]),
        ["published", results[5]?.count || 0],
        ["draft", results[6]?.count || 0],
      ]));
    });
    supabase.from("activity_logs").select("*").order("created_at", { ascending: false }).limit(8).then(({ data }) => setActivities(data || []));
  }, []);

  const cards = [
    ["projects", "Total Projects", FolderKanban],
    ["skills", "Total Skills", Wrench],
    ["certifications", "Total Certifications", BadgeCheck],
    ["achievements", "Total Achievements", Award],
    ["contact_messages", "Contact Messages", MessageSquare],
  ];

  const filteredActivities = activities.filter((item) =>
    `${item.action || ""} ${item.entity_type || ""}`.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="admin-page">
      <div className="admin-page-heading"><div><span>CONTROL CENTER</span><h1>Dashboard</h1></div><div className="admin-dashboard-tools"><input aria-label="Search recent activity" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search activity…" /><Link className="admin-primary-button" to="/admin/projects"><Plus size={16} />New project</Link></div></div>
      <div className="admin-stats-grid">
        {cards.map(([key, label, Icon]) => <article className="admin-stat-card" key={key}><div className="admin-stat-icon"><Icon /></div><div><span>{label}</span><strong>{counts[key] ?? "—"}</strong></div></article>)}
        <article className="admin-stat-card"><div className="admin-stat-icon"><Eye /></div><div><span>Published</span><strong>{counts.published || 0}</strong></div></article>
        <article className="admin-stat-card"><div className="admin-stat-icon"><FilePenLine /></div><div><span>Draft Content</span><strong>{counts.draft || 0}</strong></div></article>
      </div>
      <div className="admin-dashboard-grid">
        <section className="admin-panel"><div className="admin-panel-heading"><div><span>ACTIVITY</span><h2>Recent activity</h2></div></div><div className="admin-activity">
          {filteredActivities.length ? filteredActivities.map((item) => <div className="admin-activity-row" key={item.id}><span /><div><strong>{item.action}</strong><p>{item.entity_type}</p></div><time>{new Date(item.created_at).toLocaleString()}</time></div>) : <p className="admin-empty">No matching admin activity.</p>}
        </div></section>
        <section className="admin-panel"><div className="admin-panel-heading"><div><span>QUICK ACTIONS</span><h2>Manage portfolio</h2></div></div><div className="admin-quick-actions"><Link to="/admin/profile">Edit profile</Link><Link to="/admin/projects">Manage projects</Link><Link to="/admin/skills">Update skills</Link><Link to="/admin/messages">Review messages</Link></div></section>
      </div>
    </div>
  );
}
