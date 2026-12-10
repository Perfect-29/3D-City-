import { useCallback, useEffect, useRef, useState } from "react";
import { supabase, isSupabaseConfigured } from "../lib/supabase.js";
import { getPublicPortfolio, subscribeToPortfolio, unsubscribeFromPortfolio } from "../services/portfolioService.js";

const emptyProfile = {
  name: "",
  initials: "RS",
  role: "",
  academicRole: "",
  location: "",
  email: "",
  github: "",
  linkedin: "",
  resumeUrl: "",
  resumeFileName: "",
  photoUrl: "",
  backgroundUrl: "",
  backgroundFit: "cover",
  backgroundPosition: "50% 50%",
  backgroundRadius: 0,
  headline: "",
  subtitle: "",
  shortIntroduction: "",
  about: "",
  careerObjective: "",
};

const emptyState = {
  profile: emptyProfile,
  specialties: [],
  skills: [],
  projects: [],
  education: [],
  experience: [],
  achievements: [],
  workshops: [],
  certifications: [],
  publications: [],
  socialLinks: [],
  codingProfiles: [],
  settings: {},
};

function mapPortfolio(portfolio) {
  const dbProfile = portfolio?.profile || null;
  const socials = portfolio?.social_links || [];
  const social = Object.fromEntries(socials.map((item) => [item.platform?.toLowerCase(), item.url]));
  const emailLink = socials.find((item) => item.platform?.toLowerCase() === "email")?.url || "";
  const studio = portfolio?.settings?.hero_image_studio || {};
  const publishedStudio = studio.published || {};

  return {
    profile: dbProfile ? {
      ...emptyProfile,
      name: dbProfile.full_name || emptyProfile.name,
      initials: dbProfile.initials || emptyProfile.initials,
      role: dbProfile.professional_title || "",
      academicRole: dbProfile.academic_background || "",
      location: dbProfile.location || "",
      email: dbProfile.email || emailLink.replace(/^mailto:/i, ""),
      github: social.github || "",
      linkedin: social.linkedin || "",
      resumeUrl: dbProfile.resume_url || "",
      resumeFileName: dbProfile.resume_filename || "",
      photoUrl: dbProfile.profile_image || "",
      backgroundUrl: publishedStudio.url || dbProfile.profile_background_image || "",
      backgroundFit: publishedStudio.fit || "cover",
      backgroundPosition: publishedStudio.position || "50% 50%",
      backgroundRadius: publishedStudio.radius ?? 0,
      headline: dbProfile.headline || "",
      subtitle: dbProfile.subtitle || "",
      shortIntroduction: dbProfile.short_introduction || "",
      about: dbProfile.about || "",
      careerObjective: dbProfile.career_objective || "",
    } : emptyProfile,
    specialties: dbProfile?.specialties || [],
    skills: (portfolio?.skills || []).map((skill) => ({
      name: skill.name,
      category: skill.category,
      mark: skill.icon || skill.name.slice(0, 3),
      level: skill.proficiency,
    })),
    projects: (portfolio?.projects || []).map((project, index) => ({
      number: String(index + 1).padStart(2, "0"),
      year: project.year || "",
      title: project.title,
      category: project.category || "Project",
      tags: project.technologies || [],
      problem: project.problem_statement || "",
      solution: project.solution || "",
      brief: project.description || "",
      research: project.research || "",
      wireframeUrls: project.wireframe_urls || [],
      visualDesign: project.visual_design || "",
      iterations: project.iterations || "",
      finalResult: project.final_result || project.solution || "",
      technicalDecisions: project.technical_decisions || "",
      screenshotUrls: project.screenshot_urls || [],
      features: project.features || [],
      tone: project.tone || "violet",
      repo: project.github_url || "",
      demo: project.demo_url || "",
      imageUrl: project.image_url || "",
    })),
    education: portfolio?.education || [],
    experience: (portfolio?.experience || []).map((item) => {
      const startYear = item.start_date?.slice(0, 4);
      const endYear = item.end_date?.slice(0, 4) || (startYear ? "Present" : "");
      return {
        role: item.role,
        organization: item.company,
        employmentType: item.employment_type || "",
        period: item.duration || [startYear, endYear].filter(Boolean).join(" — "),
        description: item.description,
        technologies: item.technologies,
      };
    }),
    achievements: (portfolio?.achievements || []).map((item) => ({
      label: item.title,
      detail: item.description,
      organization: item.organization || "",
      date: item.date || "",
      imageUrl: item.image_url || "",
      icon: "✳",
    })),
    workshops: (portfolio?.workshops || []).map((item) => ({
      title: item.title,
      organization: item.organization || "",
      description: item.description || "",
      date: item.date || "",
      imageUrl: item.image_url || "",
    })),
    certifications: portfolio?.certifications || [],
    publications: portfolio?.publications || [],
    socialLinks: socials,
    codingProfiles: portfolio?.coding_profiles || [],
    settings: portfolio?.settings || {},
  };
}

export function usePortfolioData() {
  const [data, setData] = useState(emptyState);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState("");
  const [changeVersion, setChangeVersion] = useState(0);
  const activeRef = useRef(false);
  const requestRef = useRef(0);

  const refresh = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return { data: null, error: null };
    }

    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setLoading(true);
    setError("");

    try {
      const { data: portfolio, error: portfolioError } = await getPublicPortfolio();
      if (!activeRef.current || requestId !== requestRef.current) {
        return { data: portfolio, error: portfolioError };
      }
      if (portfolioError) {
        setError("Portfolio content could not be loaded. Published project and profile data may be unavailable.");
        setLoading(false);
        return { data: null, error: portfolioError };
      }

      setData(mapPortfolio(portfolio));
      setLoading(false);
      return { data: portfolio, error: null };
    } catch (portfolioError) {
      if (!activeRef.current || requestId !== requestRef.current) {
        return { data: null, error: portfolioError };
      }
      setError(`Portfolio content could not be loaded: ${portfolioError.message || "the Supabase request failed."}`);
      setLoading(false);
      return { data: null, error: portfolioError };
    }
  }, []);

  const updateProfile = useCallback((updates) => {
    setData((current) => ({
      ...current,
      profile: { ...current.profile, ...updates },
    }));
  }, []);

  const updateSetting = useCallback((key, value) => {
    setData((current) => ({
      ...current,
      settings: { ...current.settings, [key]: value },
    }));
    setChangeVersion((current) => current + 1);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return undefined;
    }

    activeRef.current = true;
    void refresh();
    const channel = subscribeToPortfolio(
      () => {
        setChangeVersion((current) => current + 1);
        void refresh();
      },
      (subscriptionError) => {
        if (activeRef.current) {
          setError(`Live portfolio updates are unavailable: ${subscriptionError.message || subscriptionError}`);
        }
      },
    );

    return () => {
      activeRef.current = false;
      unsubscribeFromPortfolio(channel);
    };
  }, [refresh]);

  return { ...data, loading, error, refresh, updateProfile, updateSetting, changeVersion };
}
