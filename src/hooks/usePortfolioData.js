import { useCallback, useEffect, useRef, useState } from "react";
import { supabase, isSupabaseConfigured } from "../lib/supabase.js";
import { getPublicPortfolio, subscribeToPortfolio, unsubscribeFromPortfolio } from "../services/portfolioService.js";
import * as fallback from "../data.js";

const emptyState = {
  profile: fallback.profile,
  specialties: fallback.specialties,
  skills: fallback.skills,
  projects: [],
  education: [],
  experience: [],
  achievements: fallback.milestones,
  certifications: [],
  socialLinks: {
    github: fallback.profile.github,
    linkedin: fallback.profile.linkedin,
    instagram: fallback.profile.instagram,
    email: fallback.profile.email,
  },
  repositories: fallback.repositories,
  settings: {},
};

function mapPortfolio(portfolio) {
  const dbProfile = portfolio?.profile || null;
  const socials = portfolio?.social_links || [];
  const social = Object.fromEntries(socials.map((item) => [item.platform?.toLowerCase(), item.url]));
  const studio = portfolio?.settings?.hero_image_studio || {};
  const publishedStudio = studio.published || {};

  return {
    profile: dbProfile ? {
      ...fallback.profile,
      name: dbProfile.full_name || fallback.profile.name,
      initials: dbProfile.initials || fallback.profile.initials,
      role: dbProfile.professional_title || fallback.profile.role,
      academicRole: dbProfile.academic_background || fallback.profile.academicRole,
      location: dbProfile.location || fallback.profile.location,
      email: dbProfile.email || social.email || "",
      github: social.github || "",
      linkedin: social.linkedin || "",
      resumeUrl: dbProfile.resume_url || "",
      resumeFileName: dbProfile.resume_filename || "resume.pdf",
      photoUrl: dbProfile.profile_image || "",
      backgroundUrl: publishedStudio.url || dbProfile.profile_background_image || "",
      backgroundFit: publishedStudio.fit || "cover",
      backgroundPosition: publishedStudio.position || "50% 50%",
      backgroundRadius: publishedStudio.radius ?? 0,
      headline: dbProfile.headline || "",
      subtitle: dbProfile.subtitle || "",
      shortIntroduction: dbProfile.short_introduction || "",
      about: dbProfile.about || "",
    } : fallback.profile,
    specialties: dbProfile?.specialties?.length ? dbProfile.specialties : fallback.specialties,
    skills: portfolio?.skills?.length ? portfolio.skills.map((skill) => ({
      name: skill.name,
      category: skill.category,
      mark: skill.icon || skill.name.slice(0, 3),
      level: skill.proficiency,
    })) : fallback.skills,
    projects: portfolio?.projects?.length ? portfolio.projects.map((project, index) => ({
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
    })) : [],
    education: portfolio?.education || [],
    experience: portfolio?.experience?.length ? portfolio.experience.map((item) => {
      const startYear = item.start_date?.slice(0, 4);
      const endYear = item.end_date?.slice(0, 4) || (startYear ? "Present" : "");
      return {
        role: item.role,
        organization: item.company,
        period: item.duration || [startYear, endYear].filter(Boolean).join(" — "),
        description: item.description,
        technologies: item.technologies,
      };
    }) : [],
    achievements: portfolio?.achievements?.length ? portfolio.achievements.map((item) => ({
      label: item.title,
      detail: item.description,
      icon: "✳",
    })) : fallback.milestones,
    certifications: portfolio?.certifications || [],
    socialLinks: social,
    repositories: fallback.repositories,
    settings: portfolio?.settings || {},
  };
}

export function usePortfolioData() {
  const [data, setData] = useState(emptyState);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState("");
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
  }, []);

  const updateProfile = useCallback((updates) => {
    setData((current) => ({
      ...current,
      profile: { ...current.profile, ...updates },
    }));
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return undefined;
    }

    activeRef.current = true;
    void refresh();
    const channel = subscribeToPortfolio(() => void refresh());

    return () => {
      activeRef.current = false;
      unsubscribeFromPortfolio(channel);
    };
  }, [refresh]);

  return { ...data, loading, error, refresh, updateProfile };
}
