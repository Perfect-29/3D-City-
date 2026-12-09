import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowDown, ArrowDownRight, ArrowUpRight, Check, Github, Linkedin, Menu, Send, X,
} from "lucide-react";
import { usePortfolio } from "./context/PortfolioContext.jsx";
import { submitContactMessage } from "./services/contactService.js";

const HeroScene = lazy(() => import("./HeroScene.jsx"));
gsap.registerPlugin(ScrollTrigger);

const navigation = [
  { label: "About", id: "about" },
  { label: "Work", id: "work" },
  { label: "Process", id: "process" },
  { label: "Photography", id: "photography" },
  { label: "Skills", id: "skills" },
  { label: "Contact", id: "contact" },
];

function isPlaceholder(value) {
  return typeof value === "string" && /^\[.*\]$/.test(value.trim());
}

function NavBar() {
  const { profile } = usePortfolio();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState("home");

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 24);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });

    const sections = ["home", ...navigation.map(({ id }) => id)]
      .map((id) => document.getElementById(id))
      .filter(Boolean);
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
  }, []);

  const closeMenu = () => setMenuOpen(false);
  return (
    <header className={`portfolio-nav${scrolled ? " is-scrolled" : ""}`}>
      <a className="portfolio-brand" href="#home" aria-label={`${profile.name}, home`} onClick={closeMenu}>
        {profile.name}<span className="brand-period">.</span>
      </a>
      <nav className={`portfolio-nav-links${menuOpen ? " is-open" : ""}`} aria-label="Main navigation">
        {navigation.map(({ label, id }) => (
          <a key={id} href={`#${id}`} className={active === id ? "is-active" : ""} onClick={closeMenu}>
            {label}
          </a>
        ))}
        <a className="portfolio-nav-contact" href="#contact" onClick={closeMenu}>Get in touch <ArrowUpRight size={14} /></a>
      </nav>
      <div className="portfolio-availability"><span /> Available for opportunities</div>
      <button
        className="portfolio-menu-toggle"
        type="button"
        aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((open) => !open)}
      >
        {menuOpen ? <X size={19} /> : <Menu size={19} />}
      </button>
    </header>
  );
}

function HeroBackground({ url, fit = "cover", position = "50% 50%", radius = 0, onReady }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
    if (!url) onReady?.();
  }, [onReady, url]);
  if (!url || failed) return null;
  return (
    <img
      className="portfolio-hero-background"
      src={url}
      alt=""
      aria-hidden="true"
      style={{ objectFit: fit, objectPosition: position, borderRadius: `${radius}px` }}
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

function Hero({ onBackgroundReady }) {
  const { profile } = usePortfolio();
  return (
    <section className="portfolio-hero" id="home">
      <HeroBackground
        url={profile.backgroundUrl}
        fit={profile.backgroundFit}
        position={profile.backgroundPosition}
        radius={profile.backgroundRadius}
        onReady={onBackgroundReady}
      />
      <div className="portfolio-hero-inner">
        <div className="portfolio-hero-copy">
          <p className="portfolio-kicker hero-reveal"><span className="kicker-rule" /> Independent developer <span className="kicker-divider">/</span> {profile.location}</p>
          <h1 className="hero-reveal">
            Building digital<br />
            experiences with<br />
            <em>code, intelligence,</em><br />
            and intent.
          </h1>
          <p className="portfolio-hero-description hero-reveal">
            Full Stack Developer and Artificial Intelligence &amp; Data Science student creating modern web applications and intelligent digital solutions.
          </p>
          <div className="portfolio-hero-actions hero-reveal">
            <a className="portfolio-button portfolio-button-light" href="#work">View selected work <ArrowDownRight size={16} /></a>
            <a className="portfolio-text-link" href="#contact">Let’s connect <ArrowUpRight size={15} /></a>
          </div>
        </div>
        <div
          className="portfolio-hero-visual"
          role="img"
          aria-label="A cinematic, animated futuristic smart city skyline at night."
        >
          <div className="hero-visual-index"><span>FIG. 01</span><span>CITY / 001</span></div>
          <div className="hero-visual-caption"><span>FUTURE CITY / INDIA</span><span>EST. {new Date().getFullYear()}</span></div>
        </div>
        <a className="portfolio-scroll-cue" href="#work"><span className="scroll-cue-line" /> Scroll to explore <ArrowDown size={13} /></a>
        <span className="portfolio-hero-count">01 <i>/</i> 06</span>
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

function About() {
  const { profile } = usePortfolio();
  const introduction = !isPlaceholder(profile.about) && profile.about
    ? profile.about
    : "I’m drawn to the space where thoughtful engineering meets useful ideas. My focus moves between full stack development, artificial intelligence, and data-led products—always with a curiosity for how things can work better.";
  const [portraitFailed, setPortraitFailed] = useState(false);

  useEffect(() => setPortraitFailed(false), [profile.photoUrl]);

  return (
    <section className="portfolio-section portfolio-about" id="about">
      <div className="portfolio-container">
        <SectionHeading
          index="02"
          eyebrow="A LITTLE ABOUT ME"
          title={<>A thoughtful approach<br /><em>to building.</em></>}
          note="Full stack development, artificial intelligence, and data-driven products."
        />
        <div className="about-editorial">
          <div className="about-lead reveal">
            <span className="about-quote-mark">“</span>
            <p>{introduction}</p>
            <span className="about-signoff">ROKITH S <i>—</i> DEVELOPER &amp; STUDENT</span>
          </div>
          <div className="about-profile-column">
            <div className="about-portrait-frame">
              {profile.photoUrl && !portraitFailed
                ? <img src={profile.photoUrl} alt={`${profile.name} portrait`} loading="lazy" decoding="async" width="800" height="1024" onError={() => setPortraitFailed(true)} />
                : <div className="about-portrait-placeholder" aria-hidden="true"><span>{profile.initials || "RS"}</span><small>PERSONAL ARCHIVE</small></div>}
              <span className="about-portrait-index">PLATE / 01</span>
            </div>
            <div className="about-focus">
              {[
                ["01", "Full Stack Development", "From considered interfaces to the systems behind them."],
                ["02", "Artificial Intelligence", "Exploring intelligent tools with a practical point of view."],
                ["03", "Data Science", "Finding signal, shaping insight, and making information useful."],
                ["04", "Creative Problem Solving", "Curiosity first; clarity and craft in every iteration."],
              ].map(([number, title, description]) => (
                <article className="about-focus-row reveal" key={number}>
                  <span className="focus-number">{number}</span>
                  <div><h3>{title}</h3><p>{description}</p></div>
                  <ArrowUpRight size={15} aria-hidden="true" />
                </article>
              ))}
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

function Work() {
  const { projects, loading, error } = usePortfolio();
  const [selectedProject, setSelectedProject] = useState(null);
  const featured = useMemo(() => (projects || []).slice(0, 4), [projects]);

  return (
    <section className="portfolio-section portfolio-work" id="work">
      <div className="portfolio-container">
        <SectionHeading
          index="03"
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
                      <span className="project-view-label">View project</span>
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

function DesignProcess() {
  const stages = [
    ["01", "Understand", "Clarify the brief, audience, constraints, and intended outcome."],
    ["02", "Research", "Explore context and identify the needs that should guide the work."],
    ["03", "Structure", "Map the experience and test its shape with wireframes."],
    ["04", "Design & iterate", "Develop a visual direction, build it, then refine what does not work."],
    ["05", "Deliver", "Validate the details, accessibility, and responsive behavior before release."],
  ];

  return (
    <section className="portfolio-section portfolio-process" id="process">
      <div className="portfolio-container">
        <SectionHeading
          index="03 / 01"
          eyebrow="DESIGN PROCESS"
          title={<>Thoughtful work,<br /><em>step by step.</em></>}
          note="A flexible practice for turning a clear brief into a considered digital experience."
        />
        <ol className="process-steps">
          {stages.map(([number, title, description]) => (
            <li className="process-step reveal" key={number}>
              <span className="process-step-number">{number}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function PhotographyGallery() {
  const { profile, projects } = usePortfolio();
  const images = useMemo(() => {
    const entries = [];
    if (profile.photoUrl) entries.push({ src: profile.photoUrl, alt: `${profile.name} portrait`, caption: "Portrait" });
    if (profile.backgroundUrl) entries.push({ src: profile.backgroundUrl, alt: "Published hero image", caption: "Hero image" });
    (projects || []).forEach((project) => {
      const urls = [...new Set([project.imageUrl, ...(project.screenshotUrls || [])].filter(Boolean))];
      urls.forEach((src, index) => entries.push({
        src,
        alt: `${project.title} ${index === 0 ? "project preview" : `screenshot ${index}`}`,
        caption: `${project.title} / ${index === 0 ? "Preview" : `Screen ${String(index).padStart(2, "0")}`}`,
      }));
    });
    return [...new Map(entries.map((entry) => [entry.src, entry])).values()];
  }, [profile.backgroundUrl, profile.name, profile.photoUrl, projects]);

  return (
    <section className="portfolio-section portfolio-photography" id="photography">
      <div className="portfolio-container">
        <SectionHeading
          index="03 / 02"
          eyebrow="PHOTOGRAPHY & IMAGE ARCHIVE"
          title={<>A visual record<br /><em>of the work.</em></>}
          note="Only published profile and project imagery is shown here."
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
          : <p className="photography-empty" role="status">Published images will appear here when available.</p>}
      </div>
    </section>
  );
}

function Skills() {
  const { skills } = usePortfolio();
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
          index="04"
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
          : <p className="skill-empty-state">Skills will appear here when published.</p>}
      </div>
    </section>
  );
}

function Learning() {
  const { profile, education, experience, certifications } = usePortfolio();
  const educationEntries = (education || [])
    .filter((item) => item.degree && !isPlaceholder(item.degree))
    .map((item) => ({
      date: [item.start_year, item.end_year].filter(Boolean).join(" — ") || "EDUCATION",
      title: item.degree,
      place: [item.institution, item.university].filter((value) => value && !isPlaceholder(value)).join(" · ") || "Education",
      description: [item.department, item.description].filter((value) => value && !isPlaceholder(value)).join(" · "),
    }));
  if (!educationEntries.length && profile.academicRole && !isPlaceholder(profile.academicRole)) {
    educationEntries.push({
      date: isPlaceholder(profile.academicYear) ? "PRESENT" : profile.academicYear || "EDUCATION",
      title: profile.academicRole,
      place: isPlaceholder(profile.college) ? "Undergraduate studies" : profile.college || "Education",
      description: "",
    });
  }
  const entries = [
    ...educationEntries,
    ...(experience || [])
      .filter((item) => item.role && !isPlaceholder(item.role) && item.description && !isPlaceholder(item.description))
      .map((item) => ({
        date: item.period || "EXPERIENCE",
        title: item.role,
        place: item.organization,
        description: item.description,
      })),
    ...(certifications || [])
      .filter((item) => item.name && !isPlaceholder(item.name))
      .map((item) => ({
        date: item.issue_date ? item.issue_date.slice(0, 4) : "CREDENTIAL",
        title: item.name,
        place: item.issuer && !isPlaceholder(item.issuer) ? item.issuer : "Certification",
        description: item.credential_id && !isPlaceholder(item.credential_id) ? `Credential ID: ${item.credential_id}` : "",
        credentialUrl: item.credential_url || item.certificate_url || "",
      })),
  ];

  return (
    <section className="portfolio-section portfolio-learning" id="learning">
      <div className="portfolio-container">
        <SectionHeading
          index="05"
          eyebrow="EDUCATION & EXPERIENCE"
          title={<>Built on a habit<br /><em>of learning.</em></>}
          note="An ongoing practice of asking better questions, learning by doing, and refining the work."
        />
        <div className="learning-timeline">
          {entries.map((entry, index) => (
            <article className="learning-entry reveal" key={`${entry.title}-${index}`}>
              <span className="learning-date">{entry.date || "LEARNING"}</span>
              <span className="learning-marker" aria-hidden="true" />
              <div>
                <h3>{entry.title}</h3>
                {entry.place && <p className="learning-place">{entry.place}</p>}
                {entry.description && <p className="learning-description">{entry.description}</p>}
                {entry.credentialUrl && <a className="learning-credential" href={entry.credentialUrl} target="_blank" rel="noreferrer">View credential <ArrowUpRight size={13} /></a>}
              </div>
            </article>
          ))}
            {entries.length === 0 && <p className="learning-empty" role="status">Education, experience, and certifications will appear here when published.</p>}
        </div>
      </div>
    </section>
  );
}

function Contact() {
  const { profile, socialLinks } = usePortfolio();
  const [status, setStatus] = useState({ type: "", message: "" });
  const [sending, setSending] = useState(false);
  const email = profile.email && !isPlaceholder(profile.email) ? profile.email : "";
  const socials = [
    { label: "GitHub", href: profile.github || socialLinks?.github, icon: Github },
    { label: "LinkedIn", href: profile.linkedin || socialLinks?.linkedin, icon: Linkedin },
    { label: "Instagram", href: profile.instagram || socialLinks?.instagram },
  ];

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
          index="06"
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
              {socials.map(({ label, href }) => (
                href && !isPlaceholder(href)
                  ? <a key={label} href={href} target="_blank" rel="noreferrer">{label}<ArrowUpRight size={13} /></a>
                  : <span className="contact-social-unconfigured" key={label} title="Add a social profile URL in your portfolio settings">{label}</span>
              ))}
            </div>
          </div>
          <form className="portfolio-contact-form reveal" onSubmit={handleSubmit}>
            <div className="contact-form-row">
              <label>Your name<input name="name" type="text" autoComplete="name" placeholder="Name" maxLength={100} required /></label>
              <label>Your email<input name="email" type="email" autoComplete="email" placeholder="Email address" maxLength={254} required /></label>
            </div>
            <label>Your message<textarea name="message" rows="4" placeholder="Tell me a little about it..." maxLength={5000} required /></label>
            <div className="contact-submit-row">
              <button className="portfolio-button portfolio-button-light" type="submit" disabled={sending}>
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
  const { profile } = usePortfolio();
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
        <a className="portfolio-brand" href="#home">{profile.name}<span className="brand-period">.</span></a>
        <span>© {new Date().getFullYear()} {profile.name}. Made with intention.</span>
        <span className="footer-local-time">LOCAL TIME <i>{time || "--:--"}</i></span>
        <a className="footer-back-top" href="#home">Back to top <ArrowUpRight size={14} /></a>
      </div>
    </footer>
  );
}

export default function App() {
  const { loading, error } = usePortfolio();
  const shellRef = useRef(null);
  const loaderRef = useRef(null);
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
      [backgroundReady, 12],
      [cityStages.renderer, 14],
      [cityStages.scene, 28],
      [cityStages.frame, 16],
      [cityStages.animation, 10],
    ].reduce((progress, [ready, weight]) => progress + (ready ? weight : 0), 0);
  const loaderStatus = loaderPhase === "ready" || loaderPhase === "done"
    ? "WELCOME TO ROKITH S PORTFOLIO"
    : !applicationReady
      ? "INITIALIZING EXPERIENCE"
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
    if (!cityRequested || startupReady) return undefined;
    const timeout = window.setTimeout(() => {
      console.warn("Smart City initialization timed out; continuing with the CSS fallback.");
      markCityFallback();
    }, 15000);
    return () => window.clearTimeout(timeout);
  }, [cityRequested, startupReady, markCityFallback]);

  useEffect(() => {
    if (startupReady && loaderPhase === "loading") setLoaderPhase("ready");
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
    timeline.to(revealTargets, {
      autoAlpha: 1,
      duration: reducedMotion ? 0.01 : 0.65,
      stagger: reducedMotion ? 0 : 0.035,
      ease: "power2.out",
      clearProps: "opacity,visibility",
    }, reducedMotion ? 0 : 0.12);
    return () => timeline.kill();
  }, [loaderPhase]);

  useEffect(() => {
    if (portfolioRevealing || loaderPhase === "done") return undefined;
    document.documentElement.classList.add("portfolio-starting");
    return () => document.documentElement.classList.remove("portfolio-starting");
  }, [loaderPhase, portfolioRevealing]);

  useEffect(() => {
    if (loading) return undefined;
    const refreshFrame = window.requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => window.cancelAnimationFrame(refreshFrame);
  }, [loading]);

  useEffect(() => {
    if (!shellRef.current) return undefined;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;

    const root = shellRef.current;
    const context = gsap.context(() => {
      gsap.timeline({ defaults: { ease: "power3.out" } })
        .fromTo(".hero-reveal", { autoAlpha: 0, y: 18 }, {
          autoAlpha: 1,
          y: 0,
          duration: 0.7,
          stagger: 0.12,
          clearProps: "transform,opacity,visibility",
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

      const processTimeline = root.querySelector(".process-steps");
      if (processTimeline) {
        gsap.set(processTimeline, { "--timeline-progress": 0 });
        gsap.to(processTimeline, {
          "--timeline-progress": 1,
          duration: 0.9,
          ease: "power2.out",
          scrollTrigger: {
            trigger: processTimeline,
            start: "top 78%",
            once: true,
          },
        });
      }

      ScrollTrigger.create({
        trigger: root,
        start: "top top",
        end: "bottom bottom",
        onUpdate: (trigger) => {
          root.style.setProperty("--page-progress", `${trigger.progress * 100}%`);
        },
      });
      gsap.to(".portfolio-hero-visual", {
        yPercent: -7,
        ease: "none",
        scrollTrigger: { trigger: ".portfolio-hero", start: "top top", end: "bottom top", scrub: 0.6 },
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

    return () => {
      magneticListeners.forEach((removeListener) => removeListener());
      context.revert();
    };
  }, []);

  return (
    <div
      className={`portfolio-app${!portfolioRevealing && loaderPhase !== "done" ? " is-startup-loading" : ""}`}
      ref={shellRef}
    >
      <HeroSceneErrorBoundary onFailure={markCityFallback}>
        {cityRequested
          ? <Suspense fallback={<HeroSceneFallback />}>
            <HeroScene onReady={markCityReady} onStageChange={markCityStages} />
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
          <strong className="portfolio-loader-brand">ROKITH <span>S.</span></strong>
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
        <Hero onBackgroundReady={markBackgroundReady} />
        <About />
        <Work />
        <DesignProcess />
        <PhotographyGallery />
        <Skills />
        <Learning />
        <Contact />
      </main>
      <Footer />
    </div>
  );
}
