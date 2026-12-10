export const PORTFOLIO_SECTIONS = [
  { key: "home", label: "Home / Hero", targetId: "home" },
  { key: "about", label: "About Me", targetId: "about" },
  { key: "education", label: "Education", targetId: "education" },
  { key: "technical_skills", label: "Technical Skills", targetId: "skills" },
  { key: "projects", label: "Projects", targetId: "work" },
  { key: "internships", label: "Internships", targetId: "internships" },
  { key: "certifications", label: "Certifications", targetId: "certifications" },
  { key: "achievements", label: "Achievements", targetId: "achievements" },
  { key: "workshops_events", label: "Workshops & Events", targetId: "workshops" },
  { key: "coding_profiles", label: "Coding Profiles", targetId: "coding-profiles" },
  { key: "leadership_activities", label: "Leadership & Activities", targetId: "leadership" },
  { key: "resume", label: "Resume", targetId: "resume" },
  { key: "contact", label: "Contact", targetId: "contact" },
];

export const SECTION_VISIBILITY_SETTING_KEY = "portfolio_section_visibility";

export function isPortfolioSectionEnabled(settings, sectionKey) {
  const visibility = settings?.[SECTION_VISIBILITY_SETTING_KEY];
  return visibility?.[sectionKey] !== false;
}

export function getVisiblePortfolioSections(settings) {
  return PORTFOLIO_SECTIONS.filter(({ key }) => isPortfolioSectionEnabled(settings, key));
}
