import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowDown, ArrowDownRight, ArrowUpRight, Check, Github, Linkedin, Mail, Menu, MessageCircle, Phone, Send, X,
} from "lucide-react";
import { usePortfolio } from "./context/PortfolioContext.jsx";
import { submitContactMessage } from "./services/contactService.js";
import { getSocialLinkHref, getSocialPlatformKey } from "./utils/socialLinks.js";
import {
  getVisiblePortfolioSections,
  isPortfolioSectionEnabled,
} from "./config/portfolioSections.js";

const HeroScene = lazy(() => import("./HeroScene.jsx"));
gsap.registerPlugin(ScrollTrigger);

function isPlaceholder(value) {
  return typeof value === "string" && /^\[.*\]$/.test(value.trim());
}

function isPlaceholderProfileName(value) {
  return /^your (?:full )?name\.?$/i.test(String(value || "").trim());
}

function getProfileDisplayName(profile) {
  const name = String(profile?.name || "").trim();
  return name && !isPlaceholderProfileName(name) ? name : "PORTFOLIO";
}

function NavBar() {
  const { profile, settings } = usePortfolio();
  const displayName = getProfileDisplayName(profile);
  const visibleSections = getVisiblePortfolioSections(settings);
  const firstSection = visibleSections[0];
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState(firstSection?.targetId || "");

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 24);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });

    const sections = visibleSections
      .map(({ targetId }) => document.getElementById(targetId))
      .filter(Boolean);
    setActive(sections[0]?.id || "");
    const observer = new IntersectionObserver((entries) => {
      const current = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (current) setActive(current.target.id);
    }, { rootMargin: "-30% 0px -60% 0px", threshold: [0, 0.15, 0.35] });
    sections.forEach((section) => observer.observe(section));

    return () => {
      window.removeEventListener("scroll", handleScroll);
      observer.disconnect();
    };
  }, [visibleSections.map(({ key }) => key).join("|")]);

  const closeMenu = () => setMenuOpen(false);
  return (
    <header className={`portfolio-nav${scrolled ? " is-scrolled" : ""}`}>
      {firstSection
        ? <a className="portfolio-brand" href={`#${firstSection.targetId}`} aria-label={`${displayName}, portfolio`} onClick={closeMenu}>
          {displayName}<span className="brand-period">.</span>
        </a>
        : <span className="portfolio-brand">{displayName}<span className="brand-period">.</span></span>}
      <nav className={`portfolio-nav-links${menuOpen ? " is-open" : ""}`} aria-label="Main navigation">
        {visibleSections.map(({ key, label, targetId }) => (
          <a key={key} href={`#${targetId}`} className={active === targetId ? "is-active" : ""} onClick={closeMenu}>
            {label === "Home / Hero" ? "Home" : label}
          </a>
        ))}
        {isPortfolioSectionEnabled(settings, "contact") && <a className="portfolio-nav-contact venom-button" href="#contact" onClick={closeMenu}>Get in touch <ArrowUpRight size={14} /></a>}
      </nav>
      <div className="portfolio-availability"><span /> Available for opportunities</div>
      {visibleSections.length > 0 && <button
        className="portfolio-menu-toggle"
        type="button"
        aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((open) => !open)}
      >
        {menuOpen ? <X size={19} /> : <Menu size={19} />}
      </button>}
    </header>
  );
}

function ProfileImagePlaceholder({ className }) {
  return (
    <div className={`profile-image-placeholder ${className}`} aria-hidden="true">
      <span>YOUR PHOTO</span>
    </div>
  );
}

function HeroArtwork({ url, position = "50% 50%", isLoading, onReady }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
    if (!url && !isLoading) onReady?.();
  }, [isLoading, onReady, url]);
  if (!url || failed) {
    return <ProfileImagePlaceholder className="portfolio-hero-artwork-empty" />;
  }
  return (
    <img
      className="portfolio-hero-artwork-image"
      src={url}
      alt="Centrally managed portfolio hero image"
      style={{ objectFit: "cover", objectPosition: position }}
      fetchPriority="high"
      decoding="async"
      onLoad={onReady}
      onError={() => {
        console.warn("Hero artwork could not be loaded; continuing without it.");
        setFailed(true);
        onReady?.();
      }}
    />
  );
}

function HeroSceneFallback() {
  return (
    <div className="hero-city-scene is-loading" aria-hidden="true">
      <div className="hero-city-fallback"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>
    </div>
  );
}

class HeroSceneErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    console.error("Smart City scene failed; continuing with the CSS fallback.", error);
    this.props.onFailure();
  }

  render() {
    return this.state.hasError ? <HeroSceneFallback /> : this.props.children;
  }
}

function Hero({ onBackgroundReady, sectionCount, nextSection }) {
  const { profile, loading, settings } = usePortfolio();
  const displayName = getProfileDisplayName(profile);
  const headline = String(profile.headline || "").trim();
  const heroTitle = headline && !isPlaceholderProfileName(headline) ? headline : profile.role || displayName;
  return (
    <section className="portfolio-hero" id="home">
      <div className="portfolio-hero-inner">
        <div className="portfolio-hero-copy">
          <p className="portfolio-kicker"><span className="kicker-rule" /> {profile.role || "PORTFOLIO"} <span className="kicker-divider">/</span> {profile.location}</p>
          <h1>
            {heroTitle}
          </h1>
          <p className="portfolio-hero-description">
            {profile.shortIntroduction || profile.subtitle}
          </p>
          <div className="portfolio-hero-actions">
            {nextSection && <a className="portfolio-button portfolio-button-light venom-button" href={`#${nextSection.targetId}`}>Explore portfolio <ArrowDownRight size={16} /></a>}
            {isPortfolioSectionEnabled(settings, "contact") && <a className="portfolio-text-link" href="#contact">Let’s connect <ArrowUpRight size={15} /></a>}
          </div>
        </div>
        <div className="portfolio-hero-visual">
          <div className="portfolio-hero-artwork-frame">
            <HeroArtwork
              url={profile.backgroundUrl}
              position={profile.backgroundPosition}
              isLoading={loading}
              onReady={onBackgroundReady}
            />
          </div>
          <div className="hero-visual-index"><span>FIG. 01</span><span>CITY / 001</span></div>
          <div className="hero-visual-caption"><span>FUTURE CITY / INDIA</span><span>EST. {new Date().getFullYear()}</span></div>
        </div>
        {nextSection && <a className="portfolio-scroll-cue" href={`#${nextSection.targetId}`}><span className="scroll-cue-line" /> Scroll to explore <ArrowDown size={13} /></a>}
        <span className="portfolio-hero-count">01 <i>/</i> {String(sectionCount).padStart(2, "0")}</span>
      </div>
    </section>
  );
}

function SectionHeading({ index, eyebrow, title, note }) {
  return (
    <div className="portfolio-section-heading reveal">
      <div className="section-heading-meta"><span>{index}</span><span className="section-heading-rule" /><span>{eyebrow}</span></div>
      <div className="section-heading-content">
        <h2>{title}</h2>
        {note && <p>{note}</p>}
      </div>
    </div>
  );
}

function About({ index = "02" }) {
  const { profile, specialties, loading, error } = usePortfolio();
  const displayName = getProfileDisplayName(profile);
  const introduction = [profile.about, profile.shortIntroduction, profile.careerObjective]
    .find((value) => value && !isPlaceholder(value)) || "";
  const [heroImageFailed, setHeroImageFailed] = useState(false);
  const hasProfileImage = Boolean(profile.backgroundUrl && !heroImageFailed);

  useEffect(() => setHeroImageFailed(false), [profile.backgroundUrl]);

  return (
    <section className="portfolio-section portfolio-about" id="about">
      <div className="portfolio-container">
        <SectionHeading
          index={index}
          eyebrow="A LITTLE ABOUT ME"
          title={<>A thoughtful approach<br /><em>to building.</em></>}
          note={profile.careerObjective}
        />
        <div className="about-editorial">
          <div className="about-lead reveal">
            <span className="about-quote-mark">“</span>
            <p>{introduction || (error ? "About information could not be loaded." : loading ? "Loading About information…" : "About information will appear here when published.")}</p>
            <span className="about-signoff">{displayName} <i>—</i> {profile.role}</span>
          </div>
          <div className="about-profile-column">
            <div className="about-portrait-frame">
              {hasProfileImage
                ? <img src={profile.backgroundUrl} alt={`${displayName} portfolio hero image`} loading="lazy" decoding="async" width="800" height="1024" style={{ objectFit: "cover", objectPosition: "50% 38%" }} onError={() => setHeroImageFailed(true)} />
                : <ProfileImagePlaceholder className="about-portrait-placeholder" />}
              {hasProfileImage && <span className="about-portrait-index">PLATE / 01</span>}
            </div>
            <div className="about-focus">
              {specialties.map((title, index) => (
                <article className="about-focus-row reveal" key={`${title}-${index}`}>
                  <span className="focus-number">{String(index + 1).padStart(2, "0")}</span>
                  <div><h3>{title}</h3></div>
                  <ArrowUpRight size={15} aria-hidden="true" />
                </article>
              ))}
              {specialties.length === 0 && <p className="learning-empty">Professional specialties will appear here when published.</p>}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ProjectArtwork({ index, imageUrl, title }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [imageUrl]);
  return (
    <div className={`project-artwork artwork-${index % 4}`}>
      {imageUrl && !failed
        ? <img src={imageUrl} alt={`${title} project preview`} loading="lazy" decoding="async" width="1200" height="800" onError={() => setFailed(true)} />
        : <div className="artwork-composition" aria-hidden="true">
          <span className="artwork-orbit artwork-orbit-one" />
          <span className="artwork-orbit artwork-orbit-two" />
          <span className="artwork-disc" />
          <span className="artwork-coordinate">R — {String(index + 1).padStart(2, "0")}</span>
          <span className="artwork-cross">+</span>
        </div>}
      {(!imageUrl || failed) && <span className="artwork-corner">PREVIEW UNAVAILABLE</span>}
    </div>
  );
}

function CaseStudySection({ title, children }) {
  if (!children) return null;
  return <section className="case-study-section"><h3>{title}</h3>{children}</section>;
}

function CaseStudyGallery({ images, title, label }) {
  if (!images?.length) return null;
  return (
    <div className="case-study-gallery" role="group" aria-label={`${label} for ${title}`}>
      {images.map((url, index) => (
        <figure key={`${url}-${index}`}>
          <img src={url} alt={`${title} ${label.toLowerCase()} ${index + 1}`} loading="lazy" decoding="async" width="1200" height="750" />
          <figcaption>{label} / {String(index + 1).padStart(2, "0")}</figcaption>
        </figure>
      ))}
    </div>
  );
}

function ProjectDialog({ project, onClose }) {
  const dialogRef = useRef(null);
  const screenshots = [...new Set([project.imageUrl, ...(project.screenshotUrls || [])].filter(Boolean))];

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    const closeButton = dialog?.querySelector("button");
    const getFocusable = () => [...(dialog?.querySelectorAll("a[href], button:not([disabled])") || [])];
    closeButton?.focus();

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = getFocusable();
      if (!focusable.length) {
        event.preventDefault();
        dialog?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, [onClose]);

  return (
    <div className="project-dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="project-dialog" ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="project-dialog-title">
        <button className="project-dialog-close" type="button" onClick={onClose} aria-label="Close project details"><X size={19} /></button>
        <span className="portfolio-kicker"><span className="kicker-rule" /> PROJECT NOTES</span>
        <h2 id="project-dialog-title">{project.title}</h2>
        {project.category && <p className="dialog-category">{project.category}</p>}
        <div className="case-study-content">
          <CaseStudySection title="Project brief">{project.brief && <p>{project.brief}</p>}</CaseStudySection>
          <CaseStudySection title="The problem">{project.problem && <p>{project.problem}</p>}</CaseStudySection>
          <CaseStudySection title="Research">{project.research && <p>{project.research}</p>}</CaseStudySection>
          {project.wireframeUrls?.length > 0 && <CaseStudySection title="Wireframes">
            <CaseStudyGallery images={project.wireframeUrls} title={project.title} label="Wireframe" />
          </CaseStudySection>}
          <CaseStudySection title="Visual design">{project.visualDesign && <p>{project.visualDesign}</p>}</CaseStudySection>
          <CaseStudySection title="Iterations">{project.iterations && <p>{project.iterations}</p>}</CaseStudySection>
          <CaseStudySection title="Final result">{project.finalResult && <p>{project.finalResult}</p>}</CaseStudySection>
          <CaseStudySection title="Technical decisions">{project.technicalDecisions && <p>{project.technicalDecisions}</p>}</CaseStudySection>
          {screenshots.length > 0 && <CaseStudySection title="Screenshots">
            <CaseStudyGallery images={screenshots} title={project.title} label="Screenshot" />
          </CaseStudySection>}
        </div>
        {project.features?.length > 0 && (
          <div className="case-study-section">
            <h3>Highlights</h3>
            <ul>{project.features.map((feature) => <li key={feature}><Check size={14} />{feature}</li>)}</ul>
          </div>
        )}
        {project.tags?.length > 0 && <div className="dialog-tags">{project.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>}
        {(project.repo || project.demo) && <div className="dialog-links">
          {project.repo && <a href={project.repo} target="_blank" rel="noreferrer">GitHub repository <ArrowUpRight size={14} /></a>}
          {project.demo && <a href={project.demo} target="_blank" rel="noreferrer">Live demo <ArrowUpRight size={14} /></a>}
        </div>}
      </section>
    </div>
  );
}

function Work({ index = "03" }) {
  const { projects, loading, error } = usePortfolio();
  const [selectedProject, setSelectedProject] = useState(null);
  const featured = useMemo(() => (projects || []).slice(0, 4), [projects]);

  return (
    <section className="portfolio-section portfolio-work" id="work">
      <div className="portfolio-container">
        <SectionHeading
          index={index}
          eyebrow="SELECTED WORK"
          title={<>Ideas, made<br /><em>tangible.</em></>}
          note="Published projects and their supporting details appear here."
        />
        {featured.length > 0
          ? <div className="portfolio-project-grid">
            {featured.map((project, index) => (
              <article className={`portfolio-project-card reveal${index === 0 ? " project-card-featured" : ""}`} key={project.number || project.title}>
                <button type="button" className="project-card-open" onClick={() => setSelectedProject(project)} aria-label={`Read about ${project.title}`}>
                  <ProjectArtwork index={index} imageUrl={project.imageUrl} title={project.title} />
                  <div className="project-card-details">
                    {(project.category || project.year) && (
                      <div className="project-card-overline">
                        {project.category && <span>{project.category}</span>}
                        {project.year && <span>{project.year}</span>}
                      </div>
                    )}
                    <div className="project-card-title"><h3>{project.title}</h3><ArrowUpRight size={18} /></div>
                    {(project.solution || project.problem || project.brief) && <p>{project.solution || project.problem || project.brief}</p>}
                    <div className="project-card-bottom">
                      <div className="project-tags">{project.tags?.slice(0, 3).map((tag) => <span key={tag}>{tag}</span>)}</div>
                      <span className="project-view-label venom-button">View project</span>
                    </div>
                  </div>
                </button>
                {(project.repo || project.demo) && (
                  <div className="project-card-links">
                    {project.repo && <a href={project.repo} target="_blank" rel="noreferrer">GitHub <ArrowUpRight size={14} /></a>}
                    {project.demo && <a href={project.demo} target="_blank" rel="noreferrer">Live demo <ArrowUpRight size={14} /></a>}
                  </div>
                )}
              </article>
            ))}
          </div>
          : <div className="project-gallery-empty reveal" role="status">
            <span className="project-gallery-empty-index">THE COLLECTION</span>
            <h3>{loading ? "Preparing the exhibition." : error ? "The collection could not be loaded." : "The gallery is being curated."}</h3>
            <p>{loading ? "Published portfolio projects are loading." : error || "Published projects will appear here when available."}</p>
          </div>}
      </div>
      {selectedProject && <ProjectDialog project={selectedProject} onClose={() => setSelectedProject(null)} />}
    </section>
  );
}

function DesignProcess({ index }) {
  const { settings, loading, error } = usePortfolio();
  const processSetting = settings?.design_process;
  const stages = (Array.isArray(processSetting)
    ? processSetting
    : Array.isArray(processSetting?.steps) ? processSetting.steps : [])
    .filter((stage) => stage && typeof stage.title === "string" && typeof stage.description === "string");

  return (
    <section className="portfolio-section portfolio-process" id="process">
      <div className="portfolio-container">
        <SectionHeading
          index={index}
          eyebrow="DESIGN PROCESS"
          title={<>Thoughtful work,<br /><em>step by step.</em></>}
          note={processSetting?.summary || ""}
        />
        {stages.length ? <ol className="process-steps">
          {stages.map((stage, index) => (
            <li className="process-step reveal" key={`${stage.title}-${index}`}>
              <span className="process-step-number">{String(index + 1).padStart(2, "0")}</span>
              <h3>{stage.title}</h3>
              <p>{stage.description}</p>
            </li>
          ))}
        </ol> : <p className="learning-empty" role="status">{error ? "Process steps could not be loaded." : loading ? "Loading process steps…" : "Process steps will appear here when published."}</p>}
      </div>
    </section>
  );
}

function PhotographyGallery({ index }) {
  const { profile, projects, loading, error } = usePortfolio();
  const images = useMemo(() => {
    const entries = [];
    (projects || []).forEach((project) => {
      const urls = [...new Set([project.imageUrl, ...(project.screenshotUrls || [])].filter(Boolean))];
      urls.forEach((src, index) => entries.push({
        src,
        alt: `${project.title} ${index === 0 ? "project preview" : `screenshot ${index}`}`,
        caption: `${project.title} / ${index === 0 ? "Preview" : `Screen ${String(index).padStart(2, "0")}`}`,
      }));
    });
    return [...new Map(entries.map((entry) => [entry.src, entry])).values()];
  }, [projects]);

  return (
    <section className="portfolio-section portfolio-photography" id="photography">
      <div className="portfolio-container">
        <SectionHeading
          index={index}
          eyebrow="PHOTOGRAPHY & IMAGE ARCHIVE"
          title={<>A visual record<br /><em>of the work.</em></>}
          note="Published project imagery and supporting screenshots are shown here."
        />
        {images.length
          ? <div className="photography-grid">
            {images.map((image, index) => (
              <figure className={`photography-tile photography-tile-${index % 3} reveal`} key={image.src}>
                <img src={image.src} alt={image.alt} loading="lazy" decoding="async" width="1200" height="800" />
                <figcaption><span>{String(index + 1).padStart(2, "0")}</span>{image.caption}</figcaption>
              </figure>
            ))}
          </div>
          : <p className="photography-empty" role="status">{error ? "Published images could not be loaded." : loading ? "Loading published images…" : "Published images will appear here when available."}</p>}
      </div>
    </section>
  );
}

function Skills({ index = "04" }) {
  const { skills, loading, error } = usePortfolio();
  const liveSkills = skills?.filter((skill) => skill.name && !isPlaceholder(skill.name));
  const groups = liveSkills?.length
    ? Object.entries(liveSkills.reduce((current, skill) => {
        const category = skill.category || "Tools";
        if (!current[category]) current[category] = [];
        current[category].push(skill.name);
        return current;
      }, {})).map(([label, names]) => ({ label, skills: names }))
    : [];
  return (
    <section className="portfolio-section portfolio-skills" id="skills">
      <div className="portfolio-container">
        <SectionHeading
          index={index}
          eyebrow="TOOLS & PRACTICE"
          title={<>A toolkit in<br /><em>progress.</em></>}
          note="A foundation for building across the stack, with room to keep learning."
        />
        {groups.length > 0
          ? <div className="skill-groups">
            {groups.map((group, index) => (
              <article className="skill-group reveal" key={group.label}>
                <div className="skill-group-index">0{index + 1}</div>
                <h3>{group.label}</h3>
                <ul>{group.skills.map((skill) => <li key={skill}>{skill}</li>)}</ul>
              </article>
            ))}
          </div>
          : <p className="skill-empty-state" role="status">{error ? "Skills could not be loaded." : loading ? "Loading published skills…" : "Skills will appear here when published."}</p>}
      </div>
    </section>
  );
}

function PortfolioRecordsSection({ id, index, eyebrow, title, note, entries, loading, error, emptyMessage }) {
  return (
    <section className="portfolio-section portfolio-learning" id={id}>
      <div className="portfolio-container">
        <SectionHeading index={index} eyebrow={eyebrow} title={title} note={note} />
        <div className="learning-timeline">
          {entries.map((entry, itemIndex) => (
            <article className="learning-entry reveal" key={`${entry.title}-${itemIndex}`}>
              <span className="learning-date">{entry.date || eyebrow}</span>
              <span className="learning-marker" aria-hidden="true" />
              <div>
                <h3>{entry.title}</h3>
                {entry.place && <p className="learning-place">{entry.place}</p>}
                {entry.description && <p className="learning-description">{entry.description}</p>}
                {entry.credentialUrl && <a className="learning-credential" href={entry.credentialUrl} target="_blank" rel="noreferrer">{entry.credentialLabel || "View details"} <ArrowUpRight size={13} /></a>}
              </div>
            </article>
          ))}
          {entries.length === 0 && <p className="learning-empty" role="status">{error ? `${eyebrow} records could not be loaded.` : loading ? `Loading ${eyebrow.toLowerCase()}…` : emptyMessage}</p>}
        </div>
      </div>
    </section>
  );
}

function EducationSection({ index }) {
  const { education, loading, error } = usePortfolio();
  const entries = (education || []).filter((item) => item.degree && !isPlaceholder(item.degree)).map((item) => ({
    date: [item.start_year, item.end_year].filter(Boolean).join(" — ") || "EDUCATION",
    title: item.degree,
    place: [item.institution, item.university, item.department].filter((value) => value && !isPlaceholder(value)).join(" · "),
    description: [item.cgpa && `CGPA ${item.cgpa}`, item.description].filter(Boolean).join(" · "),
  }));
  return <PortfolioRecordsSection id="education" index={index} eyebrow="EDUCATION" title={<>Learning with<br /><em>purpose.</em></>} note="Academic foundations and relevant study." entries={entries} loading={loading} error={error} emptyMessage="Education records will appear here when published." />;
}

function InternshipsSection({ index }) {
  const { experience, loading, error } = usePortfolio();
  const entries = (experience || []).filter((item) => item.role && item.employmentType.toLowerCase().includes("intern")).map((item) => ({
    date: item.period || "INTERNSHIP",
    title: item.role,
    place: item.organization,
    description: item.description,
  }));
  return <PortfolioRecordsSection id="internships" index={index} eyebrow="INTERNSHIPS" title={<>Learning through<br /><em>experience.</em></>} note="Published internship roles and their learning outcomes." entries={entries} loading={loading} error={error} emptyMessage="Internships will appear here when published." />;
}

function CertificationsSection({ index }) {
  const { certifications, loading, error } = usePortfolio();
  const entries = (certifications || []).filter((item) => item.name && !isPlaceholder(item.name)).map((item) => ({
    date: item.issue_date?.slice(0, 10) || "CREDENTIAL",
    title: item.name,
    place: item.issuer || "",
    description: item.credential_id ? `Credential ID: ${item.credential_id}` : "",
    credentialUrl: item.credential_url || item.certificate_url || "",
    credentialLabel: "View credential",
  }));
  return <PortfolioRecordsSection id="certifications" index={index} eyebrow="CERTIFICATIONS" title={<>Knowledge, put<br /><em>into practice.</em></>} note="Verified credentials and completed learning." entries={entries} loading={loading} error={error} emptyMessage="Certifications will appear here when published." />;
}

function AchievementsSection({ index }) {
  const { achievements, publications, loading, error } = usePortfolio();
  const entries = [
    ...(achievements || []).filter((item) => item.label && !isPlaceholder(item.label)).map((item) => ({
      date: item.date || "ACHIEVEMENT", title: item.label, place: item.organization,
      description: item.detail || "", credentialUrl: item.imageUrl || "", credentialLabel: "View achievement",
    })),
    ...(publications || []).filter((item) => item.title && !isPlaceholder(item.title)).map((item) => ({
      date: item.publication_date?.slice(0, 10) || "PUBLICATION",
      title: item.title,
      place: [item.authors, item.publisher].filter(Boolean).join(" · "),
      description: item.description || item.doi || "",
      credentialUrl: item.url || "",
      credentialLabel: "Read publication",
    })),
  ];
  return <PortfolioRecordsSection id="achievements" index={index} eyebrow="ACHIEVEMENTS & PUBLICATIONS" title={<>Progress worth<br /><em>sharing.</em></>} note="Published milestones, awards, and research." entries={entries} loading={loading} error={error} emptyMessage="Achievements and publications will appear here when published." />;
}

function WorkshopsSection({ index }) {
  const { workshops, loading, error } = usePortfolio();
  const entries = (workshops || []).filter((item) => item.title && !isPlaceholder(item.title)).map((item) => ({
    date: item.date || "WORKSHOP / EVENT",
    title: item.title,
    place: item.organization,
    description: item.description,
    credentialUrl: item.imageUrl || "",
    credentialLabel: "View event details",
  }));
  return <PortfolioRecordsSection id="workshops" index={index} eyebrow="WORKSHOPS & EVENTS" title={<>Learning beyond<br /><em>the classroom.</em></>} note="Workshops and events that broadened the practice." entries={entries} loading={loading} error={error} emptyMessage="Workshops and events will appear here when published." />;
}

function CodingProfilesSection({ index }) {
  const { codingProfiles, loading, error } = usePortfolio();
  const entries = (codingProfiles || []).filter((item) => item.platform && item.url).map((item) => ({
    date: "CODING PROFILE",
    title: item.platform,
    place: item.username || "",
    description: item.statistics || "",
    credentialUrl: item.url,
    credentialLabel: "Open profile",
  }));
  return <PortfolioRecordsSection id="coding-profiles" index={index} eyebrow="CODING PROFILES" title={<>Practice in the<br /><em>open.</em></>} note="Find me across coding and developer platforms." entries={entries} loading={loading} error={error} emptyMessage="Coding profiles will appear here when published." />;
}

function LeadershipSection({ index }) {
  const { experience, loading, error } = usePortfolio();
  const entries = (experience || []).filter((item) => /leadership|club|volunteer|activity/i.test(item.employmentType) && item.role).map((item) => ({
    date: item.period || "ACTIVITY",
    title: item.role,
    place: item.organization,
    description: item.description,
  }));
  return <PortfolioRecordsSection id="leadership" index={index} eyebrow="LEADERSHIP & ACTIVITIES" title={<>Showing up,<br /><em>contributing.</em></>} note="Leadership and community contributions." entries={entries} loading={loading} error={error} emptyMessage="Leadership and activities will appear here when published." />;
}

function ResumeSection({ index }) {
  const { profile } = usePortfolio();
  return (
    <section className="portfolio-section portfolio-resume" id="resume">
      <div className="portfolio-container">
        <SectionHeading index={index} eyebrow="RESUME" title={<>The work, in<br /><em>one place.</em></>} note="A concise overview of my education, skills, and experience." />
        {profile.resumeUrl
          ? <a className="portfolio-button portfolio-button-light venom-button resume-download" href={profile.resumeUrl} target="_blank" rel="noreferrer">{profile.resumeFileName || "Download resume"} <ArrowUpRight size={16} /></a>
          : <p className="learning-empty" role="status">A resume will be available here when published.</p>}
      </div>
    </section>
  );
}

function Contact({ index = "06" }) {
  const { profile, socialLinks, codingProfiles } = usePortfolio();
  const [status, setStatus] = useState({ type: "", message: "" });
  const [sending, setSending] = useState(false);
  const email = profile.email && !isPlaceholder(profile.email) ? profile.email : "";
  const socials = [...(socialLinks || []), ...(codingProfiles || [])]
    .filter((item) => item.platform && item.url && item.visible !== false)
    .map((item) => ({
      label: item.platform,
      key: getSocialPlatformKey(item.platform),
      href: getSocialLinkHref(item.platform, item.url),
    }))
    .filter((item) => item.href && !isPlaceholder(item.href));
  const socialIcons = {
    whatsapp: MessageCircle,
    email: Mail,
    linkedin: Linkedin,
    github: Github,
    phone: Phone,
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity() || sending) return;
    const values = new FormData(form);
    setSending(true);
    setStatus({ type: "", message: "" });
    try {
      const { error } = await submitContactMessage({
        name: String(values.get("name")),
        email: String(values.get("email")),
        subject: "Portfolio contact",
        message: String(values.get("message")),
      });
      if (error) {
        if (email) {
          const subject = encodeURIComponent("Portfolio contact");
          const body = encodeURIComponent(`From: ${values.get("name")} (${values.get("email")})\n\n${values.get("message")}`);
          window.location.href = `mailto:${email}?subject=${subject}&body=${body}`;
          setStatus({ type: "success", message: "Your email app has been opened with your message. It has not been sent yet." });
        } else {
          setStatus({ type: "error", message: "The message could not be sent. Please try again later." });
        }
        return;
      }
      setStatus({ type: "success", message: "Thank you — your message has been received." });
      form.reset();
    } catch (error) {
      console.error("Contact form submission failed:", error);
      setStatus({ type: "error", message: "The message could not be sent. Please try again later." });
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="portfolio-section portfolio-contact" id="contact">
      <div className="portfolio-container">
        <SectionHeading
          index={index}
          eyebrow="START A CONVERSATION"
          title={<>Have an idea<br /><em>worth building?</em></>}
          note="A considered hello can be the beginning of something good."
        />
        <div className="contact-editorial">
          <div className="contact-intro reveal">
            <p>Interested in working together, exchanging ideas, or making something useful? I’d be glad to hear from you.</p>
            {email
              ? <a className="contact-email" href={`mailto:${email}`}>{email}<ArrowUpRight size={16} /></a>
              : <span className="contact-email-unavailable">Add an email address in your portfolio profile.</span>}
            <div className="contact-socials">
              {socials.map(({ label, key, href }) => {
                const Icon = socialIcons[key] || ArrowUpRight;
                const opensInNewTab = !href.startsWith("mailto:") && !href.startsWith("tel:");
                return (
                  <a
                    className={`contact-social-link social-${key}`}
                    key={`${label}-${href}`}
                    href={href}
                    aria-label={key === "whatsapp" ? "Open WhatsApp chat" : `Open ${label}`}
                    target={opensInNewTab ? "_blank" : undefined}
                    rel={opensInNewTab ? "noopener noreferrer" : undefined}
                  >
                    <Icon size={20} aria-hidden="true" />
                    <span>{label}</span>
                  </a>
                );
              })}
            </div>
            {profile.resumeUrl && <a className="contact-email" href={profile.resumeUrl} target="_blank" rel="noreferrer">{profile.resumeFileName || "View resume"}<ArrowUpRight size={16} /></a>}
          </div>
          <form className="portfolio-contact-form reveal" onSubmit={handleSubmit}>
            <div className="contact-form-row">
              <label>Your name<input name="name" type="text" autoComplete="name" placeholder="Name" maxLength={100} required /></label>
              <label>Your email<input name="email" type="email" autoComplete="email" placeholder="Email address" maxLength={254} required /></label>
            </div>
            <label>Your message<textarea name="message" rows="4" placeholder="Tell me a little about it..." maxLength={5000} required /></label>
            <div className="contact-submit-row">
              <button className="portfolio-button portfolio-button-light venom-button" type="submit" disabled={sending}>
                {sending ? "Sending…" : "Send message"} <Send size={14} />
              </button>
              <span>Usually replies within a few days.</span>
            </div>
            {status.message && <p className={`contact-status ${status.type}`} role="status">{status.message}</p>}
          </form>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  const { profile, settings } = usePortfolio();
  const displayName = getProfileDisplayName(profile);
  const firstSection = getVisiblePortfolioSections(settings)[0];
  const [time, setTime] = useState("");

  useEffect(() => {
    const updateTime = () => setTime(new Intl.DateTimeFormat(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date()));
    updateTime();
    const interval = window.setInterval(updateTime, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <footer className="portfolio-footer">
      <div className="portfolio-container portfolio-footer-inner">
        {firstSection
          ? <a className="portfolio-brand" href={`#${firstSection.targetId}`}>{displayName}<span className="brand-period">.</span></a>
          : <span className="portfolio-brand">{displayName}<span className="brand-period">.</span></span>}
        <span>© {new Date().getFullYear()} {displayName}. Made with intention.</span>
        <span className="footer-local-time">LOCAL TIME <i>{time || "--:--"}</i></span>
        {firstSection && <a className="footer-back-top" href={`#${firstSection.targetId}`}>Back to top <ArrowUpRight size={14} /></a>}
      </div>
    </footer>
  );
}

export default function App() {
  const { profile, loading, error, settings } = usePortfolio();
  const loaderBrandText = getProfileDisplayName(profile).replace(/\.$/, "").trim() || "PORTFOLIO";
  const hasConfiguredProfileName = loaderBrandText !== "PORTFOLIO";
  const visibleSections = getVisiblePortfolioSections(settings);
  const sectionNumber = (key) => String(visibleSections.findIndex((section) => section.key === key) + 1).padStart(2, "0");
  const nextAfterHome = visibleSections[0]?.key === "home" ? visibleSections[1] : undefined;
  const shellRef = useRef(null);
  const loaderRef = useRef(null);
  useEffect(() => {
    const name = getProfileDisplayName(profile);
    const headline = String(profile?.headline || "").trim();
    const title = name === "PORTFOLIO" ? "Portfolio" : [name, headline].filter(Boolean).join(" — ");
    const description = String(profile?.short_introduction || "").trim()
      || "A portfolio showcasing projects, skills, and experience.";

    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", description);
    document.querySelector('meta[property="og:title"]')?.setAttribute("content", title);
    document.querySelector('meta[property="og:description"]')?.setAttribute("content", description);
    document.querySelector('meta[name="twitter:title"]')?.setAttribute("content", title);
    document.querySelector('meta[name="twitter:description"]')?.setAttribute("content", description);
  }, [profile]);
  const [applicationReady, setApplicationReady] = useState(false);
  const [fontsReady, setFontsReady] = useState(false);
  const [backgroundReady, setBackgroundReady] = useState(false);
  const [cityStages, setCityStages] = useState({
    renderer: false,
    scene: false,
    frame: false,
    animation: false,
    fallback: false,
  });
  const [cityRequested, setCityRequested] = useState(false);
  const [loaderPhase, setLoaderPhase] = useState("loading");
  const [portfolioRevealing, setPortfolioRevealing] = useState(false);
  const markBackgroundReady = useCallback(() => setBackgroundReady(true), []);
  const markCityStages = useCallback((stages) => {
    setCityStages((current) => ({ ...current, ...stages }));
  }, []);
  const markCityReady = useCallback(() => markCityStages({ frame: true }), [markCityStages]);
  const markCityFallback = useCallback(() => markCityStages({
    renderer: true,
    scene: true,
    frame: true,
    animation: true,
    fallback: true,
  }), [markCityStages]);
  const startupReady = applicationReady
    && fontsReady
    && !loading
    && backgroundReady
    && cityStages.renderer
    && cityStages.scene
    && cityStages.frame
    && cityStages.animation;
  const loaderVisible = loaderPhase !== "done";
  const loadingProgress = startupReady
    ? 100
    : [
      [applicationReady, 8],
      [fontsReady, 12],
      [!loading, 10],
      [backgroundReady, 12],
      [cityStages.renderer, 14],
      [cityStages.scene, 22],
      [cityStages.frame, 16],
      [cityStages.animation, 6],
    ].reduce((progress, [ready, weight]) => progress + (ready ? weight : 0), 0);
  const loaderStatus = loaderPhase === "ready" || loaderPhase === "done"
    ? hasConfiguredProfileName
      ? `WELCOME TO ${loaderBrandText} PORTFOLIO`
      : "WELCOME TO THE PORTFOLIO"
    : !applicationReady
      ? "INITIALIZING EXPERIENCE"
      : loading
        ? "LOADING PORTFOLIO CONTENT"
        : !fontsReady || !backgroundReady
          ? "LOADING ASSETS"
          : !cityStages.renderer
            ? "INITIALIZING 3D ENVIRONMENT"
            : !cityStages.scene
              ? "BUILDING SMART CITY"
              : !cityStages.frame
                ? "RENDERING SMART CITY"
                : "PREPARING EXPERIENCE";

  useEffect(() => {
    let frameHandle;
    let idleHandle;
    let fallbackTimeout;
    let paintObserver;
    const requestCity = () => setCityRequested(true);
    const scheduleCity = () => {
      if ("requestIdleCallback" in window) {
        idleHandle = window.requestIdleCallback(requestCity, { timeout: 500 });
      } else {
        fallbackTimeout = window.setTimeout(requestCity, 0);
      }
    };

    const hasFirstContentfulPaint = performance.getEntriesByName("first-contentful-paint").length > 0;
    const canObservePaint = window.PerformanceObserver?.supportedEntryTypes?.includes("paint");
    if (hasFirstContentfulPaint) {
      scheduleCity();
    } else if (canObservePaint) {
      paintObserver = new PerformanceObserver((entries) => {
        if (entries.getEntries().some((entry) => entry.name === "first-contentful-paint")) {
          paintObserver.disconnect();
          scheduleCity();
        }
      });
      paintObserver.observe({ type: "paint", buffered: true });
    } else {
      frameHandle = window.requestAnimationFrame(() => {
        frameHandle = window.requestAnimationFrame(scheduleCity);
      });
    }

    return () => {
      window.cancelAnimationFrame(frameHandle);
      if (idleHandle !== undefined && "cancelIdleCallback" in window) {
        window.cancelIdleCallback(idleHandle);
      }
      if (fallbackTimeout !== undefined) window.clearTimeout(fallbackTimeout);
      paintObserver?.disconnect();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const frame = window.requestAnimationFrame(() => {
      if (active) setApplicationReady(true);
    });

    if (!document.fonts) {
      setFontsReady(true);
    } else {
      let settled = false;
      const finishFontReadiness = (usedFallback = false) => {
        if (!active || settled) return;
        settled = true;
        window.clearTimeout(fontTimeout);
        if (usedFallback) {
          console.warn("Portfolio fonts did not finish loading; using system fallbacks.");
        }
        setFontsReady(true);
        ScrollTrigger.refresh();
      };
      const fontTimeout = window.setTimeout(() => finishFontReadiness(true), 6000);
      Promise.all([
        document.fonts.load('600 16px "Space Grotesk"'),
        document.fonts.load('400 16px Inter'),
      ])
        .then(() => document.fonts.ready)
        .then(() => finishFontReadiness())
        .catch((error) => {
          if (active) console.warn("Portfolio web fonts could not be loaded; using system fallbacks.", error);
          finishFontReadiness(true);
        });

      return () => {
        active = false;
        window.cancelAnimationFrame(frame);
        window.clearTimeout(fontTimeout);
      };
    }

    return () => {
      active = false;
      window.cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    if (backgroundReady) return undefined;
    const timeout = window.setTimeout(() => {
      console.warn("Hero artwork did not finish loading; continuing without it.");
      setBackgroundReady(true);
    }, 8000);
    return () => window.clearTimeout(timeout);
  }, [backgroundReady]);

  useEffect(() => {
    if (!isPortfolioSectionEnabled(settings, "home")) setBackgroundReady(true);
  }, [settings]);

  useEffect(() => {
    if (!cityRequested || startupReady) return undefined;
    const timeout = window.setTimeout(() => {
      console.warn("Smart City initialization timed out; continuing with the CSS fallback.");
      markCityFallback();
    }, 15000);
    return () => window.clearTimeout(timeout);
  }, [cityRequested, startupReady, markCityFallback]);

  useEffect(() => {
    if (!startupReady || loaderPhase !== "loading") return undefined;
    const frame = window.requestAnimationFrame(() => {
      document.dispatchEvent(new Event("portfolio:initialize-hero"));
      ScrollTrigger.refresh();
      ScrollTrigger.update();
      setLoaderPhase("ready");
    });
    return () => window.cancelAnimationFrame(frame);
  }, [startupReady, loaderPhase]);

  useEffect(() => {
    if (loaderPhase !== "ready") return undefined;
    const loader = loaderRef.current;
    const shell = shellRef.current;
    if (!loader || !shell) {
      setLoaderPhase("done");
      return undefined;
    }

    const revealTargets = Array.from(shell.children).filter((child) => child !== loader);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gsap.set(revealTargets, { autoAlpha: 0 });
    setPortfolioRevealing(true);
    const timeline = gsap.timeline({
      onComplete: () => setLoaderPhase("done"),
    });
    timeline.to(loader, {
      autoAlpha: 0,
      duration: reducedMotion ? 0.01 : 0.56,
      ease: "power2.out",
    }, reducedMotion ? 0 : 0.32);
    return () => timeline.kill();
  }, [loaderPhase]);

  useEffect(() => {
    if (loaderPhase === "done" && !portfolioRevealing) return undefined;
    document.documentElement.classList.add("portfolio-starting");
    return () => document.documentElement.classList.remove("portfolio-starting");
  }, [loaderPhase, portfolioRevealing]);

  useEffect(() => {
    if (loading) return undefined;
    const refreshFrame = window.requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => window.cancelAnimationFrame(refreshFrame);
  }, [loading]);

  useEffect(() => {
    if (!shellRef.current || loaderPhase !== "done") return undefined;
    const root = shellRef.current;
    const revealTargets = Array.from(root.children).filter((child) => child !== loaderRef.current);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      gsap.set(revealTargets, { autoAlpha: 1, clearProps: "opacity,visibility" });
      setPortfolioRevealing(false);
      return undefined;
    }

    const context = gsap.context(() => {
      const startupReveal = gsap.timeline({
        defaults: { ease: "power2.out" },
        onComplete: () => setPortfolioRevealing(false),
      });
      startupReveal.to(revealTargets, {
        autoAlpha: 1,
        duration: 0.48,
        stagger: 0.035,
        clearProps: "opacity,visibility",
      });
      const revealElements = gsap.utils.toArray(".reveal", root);
      gsap.set(revealElements, { autoAlpha: 0, y: 24 });
      ScrollTrigger.batch(revealElements, {
        start: "top 88%",
        once: true,
        interval: 0.12,
        batchMax: 5,
        onEnter: (elements) => gsap.to(elements, {
          autoAlpha: 1,
          y: 0,
          duration: 0.72,
          stagger: 0.08,
          ease: "power3.out",
          clearProps: "transform,opacity,visibility",
        }),
      });

      ScrollTrigger.create({
        trigger: root,
        start: "top top",
        end: "bottom bottom",
        onUpdate: (trigger) => {
          root.style.setProperty("--page-progress", `${trigger.progress * 100}%`);
        },
      });
    }, root);

    const magneticElements = root.querySelectorAll(".portfolio-button, .portfolio-nav-contact");
    const magneticListeners = [];
    magneticElements.forEach((element) => {
      const onPointerMove = (event) => {
        if (event.pointerType !== "mouse") return;
        const bounds = element.getBoundingClientRect();
        const x = (event.clientX - bounds.left - bounds.width / 2) * 0.08;
        const y = (event.clientY - bounds.top - bounds.height / 2) * 0.08;
        gsap.to(element, {
          "--mag-x": `${x}px`,
          "--mag-y": `${y}px`,
          duration: 0.35,
          ease: "power2.out",
          overwrite: true,
        });
      };
      const onPointerLeave = () => gsap.to(element, {
        "--mag-x": "0px",
        "--mag-y": "0px",
        duration: 0.5,
        ease: "elastic.out(1, 0.45)",
        overwrite: true,
      });
      element.addEventListener("pointermove", onPointerMove);
      element.addEventListener("pointerleave", onPointerLeave);
      magneticListeners.push(() => {
        element.removeEventListener("pointermove", onPointerMove);
        element.removeEventListener("pointerleave", onPointerLeave);
        gsap.killTweensOf(element);
      });
    });
    ScrollTrigger.refresh();

    return () => {
      magneticListeners.forEach((removeListener) => removeListener());
      context.revert();
    };
  }, [loaderPhase]);

  useEffect(() => {
    if (!shellRef.current || loaderPhase !== "done") return undefined;
    const root = shellRef.current;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const knownElements = new Set(root.querySelectorAll(".reveal"));
    const knownHeroes = new Set();
    const knownProcessTimelines = new Set();
    const dynamicTriggers = new Map();
    const heroAnimations = new Map();
    const processAnimations = new Map();
    let refreshFrame = 0;

    const setupHero = (hero) => {
      const animation = {};
      if (!reducedMotion) {
        const visual = hero.querySelector(".portfolio-hero-visual");
        if (visual) {
          animation.parallax = gsap.to(visual, {
            yPercent: -7,
            ease: "none",
            scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: 0.6 },
          });
        }
      }
      heroAnimations.set(hero, animation);
    };

    root.querySelectorAll(".portfolio-hero").forEach((hero) => {
      knownHeroes.add(hero);
      setupHero(hero, false);
    });

    const syncDynamicSections = () => {
      refreshFrame = 0;
      let changed = false;
      const currentElements = new Set(root.querySelectorAll(".reveal"));
      const removedElements = [...knownElements].filter((element) => !currentElements.has(element));
      if (removedElements.length) {
        const staleTriggers = ScrollTrigger.getAll().filter((trigger) => removedElements.some((element) =>
          trigger.trigger && (element === trigger.trigger || element.contains(trigger.trigger))));
        staleTriggers.forEach((trigger) => {
          trigger.kill();
          dynamicTriggers.delete(trigger.trigger);
        });
        removedElements.forEach((element) => knownElements.delete(element));
        changed = true;
      }

      const currentHeroes = new Set(root.querySelectorAll(".portfolio-hero"));
      for (const [hero, animation] of heroAnimations) {
        if (currentHeroes.has(hero)) continue;
        animation.parallax?.scrollTrigger?.kill();
        animation.parallax?.kill();
        heroAnimations.delete(hero);
        knownHeroes.delete(hero);
        changed = true;
      }
      currentHeroes.forEach((hero) => {
        if (knownHeroes.has(hero)) return;
        knownHeroes.add(hero);
        setupHero(hero);
        changed = true;
      });

      const processTimeline = root.querySelector(".process-steps");
      for (const [timeline, animation] of processAnimations) {
        if (timeline.isConnected) continue;
        animation.scrollTrigger?.kill();
        animation.kill();
        processAnimations.delete(timeline);
        knownProcessTimelines.delete(timeline);
        changed = true;
      }
      if (processTimeline && !knownProcessTimelines.has(processTimeline)) {
        knownProcessTimelines.add(processTimeline);
        if (!reducedMotion) {
          gsap.set(processTimeline, { "--timeline-progress": 0 });
          const animation = gsap.to(processTimeline, {
            "--timeline-progress": 1,
            duration: 0.9,
            ease: "power2.out",
            scrollTrigger: { trigger: processTimeline, start: "top 78%", once: true },
          });
          processAnimations.set(processTimeline, animation);
        }
        changed = true;
      }

      currentElements.forEach((element) => {
        if (knownElements.has(element)) return;
        knownElements.add(element);
        changed = true;
        if (reducedMotion || element.getBoundingClientRect().top < window.innerHeight * 0.88) return;
        gsap.set(element, { autoAlpha: 0, y: 24 });
        const trigger = ScrollTrigger.create({
          trigger: element,
          start: "top 88%",
          once: true,
          onEnter: () => gsap.to(element, {
            autoAlpha: 1,
            y: 0,
            duration: 0.72,
            ease: "power3.out",
            clearProps: "transform,opacity,visibility",
          }),
        });
        dynamicTriggers.set(element, trigger);
      });

      if (changed) ScrollTrigger.refresh();
    };

    const observer = new MutationObserver(() => {
      if (refreshFrame) return;
      refreshFrame = window.requestAnimationFrame(syncDynamicSections);
    });
    observer.observe(root, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(refreshFrame);
      dynamicTriggers.forEach((trigger) => trigger.kill());
      dynamicTriggers.clear();
      heroAnimations.forEach(({ parallax }) => {
        parallax?.scrollTrigger?.kill();
        parallax?.kill();
      });
      heroAnimations.clear();
      processAnimations.forEach((animation) => {
        animation.scrollTrigger?.kill();
        animation.kill();
      });
      processAnimations.clear();
    };
  }, [loaderPhase]);

  return (
    <div
      className={`portfolio-app${!portfolioRevealing && loaderPhase !== "done" ? " is-startup-loading" : ""}`}
      ref={shellRef}
    >
      <HeroSceneErrorBoundary onFailure={markCityFallback}>
        {cityRequested
          ? <Suspense fallback={<HeroSceneFallback />}>
            <HeroScene
              isActive={loaderPhase === "ready" || loaderPhase === "done"}
              onReady={markCityReady}
              onStageChange={markCityStages}
            />
          </Suspense>
          : <HeroSceneFallback />}
      </HeroSceneErrorBoundary>
      {loaderVisible && <div
        className={`portfolio-loader${loaderPhase === "ready" ? " is-ready" : ""}`}
        ref={loaderRef}
        role="status"
        aria-live="polite"
      >
        <div className="portfolio-loader-particles" aria-hidden="true">
          <i /><i /><i /><i /><i /><i /><i /><i />
        </div>
        <div className="portfolio-loader-content">
          <strong className="portfolio-loader-brand">{loaderBrandText}<span>.</span></strong>
          <p className="portfolio-loader-intro">INITIALIZING DIGITAL EXPERIENCE</p>
          <svg className="portfolio-loader-skyline" viewBox="0 0 420 150" aria-hidden="true">
            <defs>
              <linearGradient id="loader-road-light" x1="0" x2="1">
                <stop offset="0" stopColor="#dc143c" />
                <stop offset="1" stopColor="#287bff" />
              </linearGradient>
            </defs>
            <path className="portfolio-loader-skyline-outline" d="M10 132h30V86h24v46h18V54h34v78h20V96h26v36h20V36h40v96h20V72h26v60h21V46h33v86h22V88h32v44h27" />
            <path className="portfolio-loader-skyline-road" d="M10 144c72-17 108-22 178-13s127 14 222-15" />
            <path className="portfolio-loader-skyline-light" d="M50 110h12m39-38h12m70 29h14m33-52h15m60 42h13m33-30h13m29 54h14" />
          </svg>
          <div className="portfolio-loader-status">
            <span className="portfolio-loader-status-dot" aria-hidden="true" />
            <span>{loaderStatus}</span>
            <strong>{loadingProgress}%</strong>
          </div>
          <div
            className="portfolio-loader-track"
            role="progressbar"
            aria-label="Portfolio startup progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={loadingProgress}
          >
            <span style={{ transform: `scaleX(${loadingProgress / 100})` }} />
          </div>
          <p className="portfolio-loader-footer">SMART CITY <i> / </i> INDIA <span>EST. 2026</span></p>
        </div>
      </div>}
      <div className="portfolio-progress" aria-hidden="true" />
      {(loading || error) && <div className="portfolio-content-status" role="status">{loading ? "Updating portfolio details…" : error}</div>}
      <NavBar />
      <main>
        {isPortfolioSectionEnabled(settings, "home") && <Hero onBackgroundReady={markBackgroundReady} sectionCount={visibleSections.length} nextSection={nextAfterHome} />}
        {isPortfolioSectionEnabled(settings, "about") && <About index={sectionNumber("about")} />}
        {isPortfolioSectionEnabled(settings, "education") && <EducationSection index={sectionNumber("education")} />}
        {isPortfolioSectionEnabled(settings, "technical_skills") && <Skills index={sectionNumber("technical_skills")} />}
        {isPortfolioSectionEnabled(settings, "projects") && <>
          <Work index={sectionNumber("projects")} />
          <DesignProcess index={`${sectionNumber("projects")} / A`} />
          <PhotographyGallery index={`${sectionNumber("projects")} / B`} />
        </>}
        {isPortfolioSectionEnabled(settings, "internships") && <InternshipsSection index={sectionNumber("internships")} />}
        {isPortfolioSectionEnabled(settings, "certifications") && <CertificationsSection index={sectionNumber("certifications")} />}
        {isPortfolioSectionEnabled(settings, "achievements") && <AchievementsSection index={sectionNumber("achievements")} />}
        {isPortfolioSectionEnabled(settings, "workshops_events") && <WorkshopsSection index={sectionNumber("workshops_events")} />}
        {isPortfolioSectionEnabled(settings, "coding_profiles") && <CodingProfilesSection index={sectionNumber("coding_profiles")} />}
        {isPortfolioSectionEnabled(settings, "leadership_activities") && <LeadershipSection index={sectionNumber("leadership_activities")} />}
        {isPortfolioSectionEnabled(settings, "resume") && <ResumeSection index={sectionNumber("resume")} />}
        {isPortfolioSectionEnabled(settings, "contact") && <Contact index={sectionNumber("contact")} />}
      </main>
      {visibleSections.length > 0 && <Footer />}
    </div>
  );
}
