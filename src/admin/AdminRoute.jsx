import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { supabase, isSupabaseConfigured } from "../lib/supabase.js";
import { isActiveAdmin } from "../services/adminAuthService.js";

export default function AdminRoute() {
  const [state, setState] = useState({ loading: true, authorized: false, error: "" });
  const location = useLocation();

  useEffect(() => {
    let active = true;
    if (!isSupabaseConfigured || !supabase) {
      setState({ loading: false, authorized: false });
      return undefined;
    }

    const check = async () => {
      try {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        const user = sessionData.session?.user;
        if (!user) {
          if (active) setState({ loading: false, authorized: false, error: "" });
          return;
        }

        const authorized = await isActiveAdmin(user.id);
        if (active) setState({ loading: false, authorized, error: "" });
      } catch (error) {
        if (active) {
          setState({
            loading: false,
            authorized: false,
            error: `Unable to verify admin authorization: ${error.message}`,
          });
        }
      }
    };

    check();
    const { data: listener } = supabase.auth.onAuthStateChange(() => check());
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  if (state.loading) return <div className="admin-loading"><span />Checking secure session…</div>;
  if (state.error) return <div className="admin-loading" role="alert">{state.error}</div>;
  if (!state.authorized) return <Navigate to="/admin" replace />;
  const knownAdminPaths = [
    "/admin/dashboard", "/admin/profile", "/admin/about", "/admin/hero-image-studio", "/admin/projects", "/admin/skills",
    "/admin/section-visibility",
    "/admin/education", "/admin/experience", "/admin/achievements",
    "/admin/internships", "/admin/workshops", "/admin/publications",
    "/admin/certifications", "/admin/social-links", "/admin/coding-profiles", "/admin/resume",
    "/admin/messages", "/admin/settings",
  ];
  if (!knownAdminPaths.includes(location.pathname)) return <Navigate to="/admin/dashboard" replace />;
  return <Outlet />;
}
