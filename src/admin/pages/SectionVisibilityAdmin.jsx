import { useEffect, useMemo, useState } from "react";
import { Check, Eye, EyeOff, Save } from "lucide-react";
import { supabase, isSupabaseConfigured } from "../../lib/supabase.js";
import { usePortfolio } from "../../context/PortfolioContext.jsx";
import {
  PORTFOLIO_SECTIONS,
  SECTION_VISIBILITY_SETTING_KEY,
  isPortfolioSectionEnabled,
} from "../../config/portfolioSections.js";

export default function SectionVisibilityAdmin() {
  const { settings, updateSetting, changeVersion } = usePortfolio();
  const [updatedAt, setUpdatedAt] = useState("");
  const [savedVisibility, setSavedVisibility] = useState(null);
  const [rowLoaded, setRowLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState({ type: "", message: "" });
  const visibility = useMemo(() => Object.fromEntries(
    PORTFOLIO_SECTIONS.map(({ key }) => [
      key,
      savedVisibility ? savedVisibility[key] !== false : isPortfolioSectionEnabled(settings, key),
    ]),
  ), [savedVisibility, settings]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setStatus({ type: "error", message: "Configure Supabase before managing section visibility." });
      return undefined;
    }

    let active = true;
    supabase.from("website_settings")
      .select("setting_value, updated_at")
      .eq("setting_key", SECTION_VISIBILITY_SETTING_KEY)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setStatus({ type: "error", message: `Section visibility timestamp could not be loaded: ${error.message}` });
          return;
        }
        setSavedVisibility(data?.setting_value && typeof data.setting_value === "object" ? data.setting_value : {});
        setUpdatedAt(data?.updated_at || "");
        setRowLoaded(true);
      })
      .catch((error) => {
        if (active) setStatus({ type: "error", message: `Section visibility could not be loaded: ${error.message}` });
      });

    return () => { active = false; };
  }, [changeVersion]);

  const persist = async (nextVisibility) => {
    if (!isSupabaseConfigured || !supabase) {
      setStatus({ type: "error", message: "Configure Supabase before saving section visibility." });
      return;
    }

    setSaving(true);
    setStatus({ type: "", message: "" });
    try {
      const { data, error } = await supabase.from("website_settings").upsert({
        setting_key: SECTION_VISIBILITY_SETTING_KEY,
        setting_value: nextVisibility,
        public_visible: true,
      }, { onConflict: "setting_key" }).select("setting_value, updated_at").single();
      if (error) throw error;
      if (!data) throw new Error("The visibility update returned no settings row.");

      updateSetting(SECTION_VISIBILITY_SETTING_KEY, data.setting_value);
      setSavedVisibility(data.setting_value);
      setUpdatedAt(data.updated_at || "");
      setRowLoaded(true);
      setStatus({ type: "success", message: "Section visibility saved and published." });
    } catch (error) {
      setStatus({ type: "error", message: `Section visibility could not be saved: ${error.message}` });
    } finally {
      setSaving(false);
    }
  };

  const updateOne = (key, enabled) => {
    void persist({ ...visibility, [key]: enabled });
  };

  const setAll = (enabled) => {
    if (!enabled && !window.confirm("Hide all 13 sections from the public portfolio? Your content will not be deleted.")) return;
    void persist(Object.fromEntries(PORTFOLIO_SECTIONS.map(({ key }) => [key, enabled])));
  };

  return (
    <div className="admin-page section-visibility-page">
      <div className="admin-page-heading">
        <div><span>PUBLIC PRESENTATION</span><h1>Portfolio Section Visibility</h1></div>
        <div className="section-visibility-bulk-actions">
          <button className="admin-secondary-button" type="button" disabled={saving || !rowLoaded} onClick={() => setAll(true)}>
            <Eye size={16} />Enable All
          </button>
          <button className="admin-secondary-button" type="button" disabled={saving || !rowLoaded} onClick={() => setAll(false)}>
            <EyeOff size={16} />Disable All
          </button>
        </div>
      </div>

      <p className="section-visibility-intro">
        Control which sections appear on the public portfolio. Hiding a section never deletes its content or media.
      </p>
      {status.message && <p className={`admin-form-status ${status.type}`} role={status.type === "error" ? "alert" : "status"} aria-live="polite">{status.message}</p>}

      <div className="section-visibility-list">
        {PORTFOLIO_SECTIONS.map(({ key, label }) => {
          const enabled = visibility[key];
          return (
            <article className="section-visibility-row" key={key}>
              <div className={`section-visibility-icon${enabled ? " is-enabled" : ""}`} aria-hidden="true">
                {enabled ? <Eye size={18} /> : <EyeOff size={18} />}
              </div>
              <div className="section-visibility-copy">
                <h2>{label}</h2>
                <p>{enabled ? "Visible on the public portfolio" : "Hidden; content remains in Admin"}</p>
                <small>{updatedAt ? `Last updated ${new Date(updatedAt).toLocaleString()}` : "Last updated time unavailable"}</small>
              </div>
              <label className="section-visibility-switch">
                <span className="visually-hidden">Show {label}</span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={enabled}
                  disabled={saving || !rowLoaded}
                  onChange={(event) => updateOne(key, event.target.checked)}
                />
                <span className="section-visibility-switch-track" aria-hidden="true" />
                <span className={`section-visibility-state${enabled ? " is-enabled" : ""}`}>{enabled ? "ON" : "OFF"}</span>
              </label>
            </article>
          );
        })}
      </div>
      {saving && <p className="section-visibility-saving" role="status"><Save size={14} />Saving visibility…</p>}
      {!saving && status.type === "success" && <p className="section-visibility-saving success" role="status"><Check size={14} />Changes are live in this tab; other tabs update through Realtime.</p>}
    </div>
  );
}
