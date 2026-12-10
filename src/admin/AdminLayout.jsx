import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, UserRound, FolderKanban, Wrench, GraduationCap, Briefcase,
  Award, BadgeCheck, Link2, FileText, MessageSquare, Settings, LogOut, Menu, X, Image, Eye,
  BookOpen, Code2, Newspaper, Sparkles,
} from "lucide-react";
import { supabase } from "../lib/supabase.js";

const links = [
  ["/admin/dashboard", "Dashboard", LayoutDashboard],
  ["/admin/section-visibility", "Portfolio Section Visibility", Eye],
  ["/admin/profile", "Profile", UserRound],
  ["/admin/about", "About", Sparkles],
  ["/admin/hero-image-studio", "Hero Image Management", Image],
  ["/admin/projects", "Projects", FolderKanban],
  ["/admin/skills", "Skills", Wrench],
  ["/admin/education", "Education", GraduationCap],
  ["/admin/experience", "Experience", Briefcase],
  ["/admin/internships", "Internships", Briefcase],
  ["/admin/achievements", "Achievements", Award],
  ["/admin/workshops", "Workshops", BookOpen],
  ["/admin/certifications", "Certifications", BadgeCheck],
  ["/admin/social-links", "Social Links", Link2],
  ["/admin/coding-profiles", "Coding Profiles", Code2],
  ["/admin/publications", "Publications", Newspaper],
  ["/admin/resume", "Resume", FileText],
  ["/admin/messages", "Messages", MessageSquare],
  ["/admin/settings", "Website Settings", Settings],
];

export default function AdminLayout() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  const logout = async () => {
    await supabase?.auth.signOut();
    navigate("/admin", { replace: true });
  };

  return (
    <div className="admin-shell">
      <aside className={`admin-sidebar ${open ? "is-open" : ""}`}>
        <div className="admin-brand"><span>RS</span><div><strong>ROKITH S</strong><small>ADMIN CONTROL</small></div></div>
        <button className="admin-sidebar-close" type="button" onClick={() => setOpen(false)} aria-label="Close sidebar"><X /></button>
        <nav>
          {links.map(([path, label, Icon]) => (
            <NavLink key={path} to={path} onClick={() => setOpen(false)}>
              <Icon size={17} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <button className="admin-logout" type="button" onClick={logout}><LogOut size={17} />Logout</button>
      </aside>
      {open && <button className="admin-backdrop" type="button" aria-label="Close menu" onClick={() => setOpen(false)} />}
      <main className="admin-main">
        <header className="admin-topbar">
          <button className="admin-menu" type="button" aria-label="Open sidebar" onClick={() => setOpen(true)}><Menu /></button>
          <div><span className="admin-live-dot" />CMS ONLINE</div>
          <a href="/" target="_blank" rel="noreferrer">View website</a>
        </header>
        <Outlet />
      </main>
    </div>
  );
}
