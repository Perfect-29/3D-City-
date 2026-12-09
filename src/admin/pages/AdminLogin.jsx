import { useEffect, useState } from "react";
import { Eye, EyeOff, LockKeyhole, LogIn } from "lucide-react";
import { Navigate, useNavigate } from "react-router-dom";
import { supabase, isSupabaseConfigured } from "../../lib/supabase.js";
import { isActiveAdmin } from "../../services/adminAuthService.js";

export default function AdminLogin() {
  const [email, setEmail] = useState("admin@rokith.dev");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [resetSent, setResetSent] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let active = true;

    const checkExistingSession = async () => {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (!active) return;
      if (sessionError) {
        setError(`Unable to check the current session: ${sessionError.message}`);
        return;
      }

      const user = data.session?.user;
      if (!user) return;

      try {
        if (await isActiveAdmin(user.id) && active) setAuthorized(true);
      } catch (authorizationError) {
        if (active) {
          setError(`Unable to verify admin authorization: ${authorizationError.message}`);
        }
      }
    };

    checkExistingSession();
    return () => {
      active = false;
    };
  }, []);

  if (authorized) return <Navigate to="/admin/dashboard" replace />;

  const login = async (event) => {
    event.preventDefault();
    setError("");
    if (!email || !password) {
      setError("Enter both email and password.");
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      setError("Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.");
      return;
    }
    setLoading(true);
    const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) {
      setError(signInError.message);
      setLoading(false);
      return;
    }
    if (!data.user) {
      setError("Sign-in succeeded without returning an authenticated user.");
      setLoading(false);
      return;
    }

    let authorized;
    try {
      authorized = await isActiveAdmin(data.user.id);
    } catch (authorizationError) {
      const { error: signOutError } = await supabase.auth.signOut();
      setError(
        `Unable to verify admin authorization: ${authorizationError.message}${
          signOutError ? ` Sign-out failed: ${signOutError.message}` : ""
        }`,
      );
      setLoading(false);
      return;
    }
    setLoading(false);
    if (!authorized) {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) {
        setError(`This account is not authorized to manage the portfolio. Sign-out failed: ${signOutError.message}`);
        return;
      }
      setError("This account is not authorized to manage the portfolio.");
      return;
    }
    navigate("/admin/dashboard", { replace: true });
  };

  const reset = async () => {
    setError("");
    setResetSent(false);
    if (!email) {
      setError("Enter your email before requesting a reset.");
      return;
    }
    if (!supabase) return;
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/admin`,
    });
    if (resetError) setError(resetError.message);
    else setResetSent(true);
  };

  return (
    <main className="admin-login-page">
      <div className="admin-login-orb" />
      <form className="admin-login-card" onSubmit={login}>
        <div className="admin-login-mark"><LockKeyhole /></div>
        <span className="admin-login-eyebrow">SECURE OWNER ACCESS</span>
        <h1>Welcome back.</h1>
        <p>Sign in to manage your portfolio.</p>
        <label>Email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="admin@rokith.dev" autoComplete="email" required /></label>
        <label>Password<div className="password-field"><input type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter password" autoComplete="current-password" required /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff /> : <Eye />}</button></div></label>
        {error && <div className="admin-form-error" role="alert">{error}</div>}
        {resetSent && <div className="admin-form-success" role="status">Password reset instructions sent.</div>}
        <button className="admin-login-submit" type="submit" disabled={loading}>{loading ? <span className="admin-spinner" /> : <><LogIn size={17} />Sign in</>}</button>
        <button className="admin-reset-link" type="button" onClick={reset}>Forgot password?</button>
      </form>
    </main>
  );
}
