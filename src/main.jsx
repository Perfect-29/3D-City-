import React, { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import PublicScroll from "./PublicScroll.jsx";
import App from "./App.jsx";
import { PortfolioProvider } from "./context/PortfolioContext.jsx";
import AdminRoute from "./admin/AdminRoute.jsx";
import "./styles.css";

const InteractionEffects = lazy(() => import("./InteractionEffects.jsx"));
const AdminLogin = lazy(() => import("./admin/pages/AdminLogin.jsx"));
const AdminLayout = lazy(() => import("./admin/AdminLayout.jsx"));
const Dashboard = lazy(() => import("./admin/pages/Dashboard.jsx"));
const ProfileAdmin = lazy(() => import("./admin/pages/ProfileAdmin.jsx"));
const ProjectsAdmin = lazy(() => import("./admin/pages/ProjectsAdmin.jsx"));
const HeroImageStudio = lazy(() => import("./admin/pages/HeroImageStudio.jsx"));
const GenericAdmin = lazy(() => import("./admin/pages/GenericAdmin.jsx"));
const SectionVisibilityAdmin = lazy(() => import("./admin/pages/SectionVisibilityAdmin.jsx"));

function PublicInteractionEffects() {
  const { pathname } = useLocation();
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return null;
  return <Suspense fallback={null}><InteractionEffects /></Suspense>;
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <PublicScroll />
      <PortfolioProvider>
        <PublicInteractionEffects />
        <Suspense fallback={<div className="admin-loading" role="status">Preparing this page…</div>}>
          <Routes>
            <Route path="/" element={<App />} />
            <Route path="/admin" element={<AdminLogin />} />
            <Route element={<AdminRoute />}>
              <Route element={<AdminLayout />}>
                <Route path="/admin/dashboard" element={<Dashboard />} />
                <Route path="/admin/profile" element={<ProfileAdmin />} />
                <Route path="/admin/about" element={<ProfileAdmin about />} />
                <Route path="/admin/hero-image-studio" element={<HeroImageStudio />} />
                <Route path="/admin/section-visibility" element={<SectionVisibilityAdmin />} />
                <Route path="/admin/projects" element={<ProjectsAdmin />} />
                <Route path="/admin/skills" element={<GenericAdmin table="skills" title="Skills" />} />
                <Route path="/admin/education" element={<GenericAdmin table="education" title="Education" />} />
                <Route path="/admin/experience" element={<GenericAdmin table="experience" title="Experience" />} />
                <Route path="/admin/internships" element={<GenericAdmin table="experience" variant="internships" title="Internships" scope="employment_type" scopeValue="internship" defaultValues={{ employment_type: "internship" }} />} />
                <Route path="/admin/achievements" element={<GenericAdmin table="achievements" title="Achievements" />} />
                <Route path="/admin/workshops" element={<GenericAdmin table="achievements" variant="workshops" title="Workshops" scope="content_type" scopeValue="workshop" defaultValues={{ content_type: "workshop" }} />} />
                <Route path="/admin/certifications" element={<GenericAdmin table="certifications" title="Certifications" />} />
                <Route path="/admin/social-links" element={<ProfileAdmin social />} />
                <Route path="/admin/coding-profiles" element={<GenericAdmin table="social_links" variant="codingProfiles" title="Coding Profiles" scope="category" scopeValue="coding" defaultValues={{ category: "coding" }} />} />
                <Route path="/admin/publications" element={<GenericAdmin table="publications" title="Publications" />} />
                <Route path="/admin/resume" element={<ProfileAdmin resume />} />
                <Route path="/admin/messages" element={<GenericAdmin table="contact_messages" title="Messages" readOnly />} />
                <Route path="/admin/settings" element={<GenericAdmin table="website_settings" title="Website Settings" />} />
              </Route>
            </Route>
            <Route path="/admin/*" element={<AdminRoute />} />
            <Route path="*" element={<App />} />
          </Routes>
        </Suspense>
      </PortfolioProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
