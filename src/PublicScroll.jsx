import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export default function PublicScroll() {
  const { pathname } = useLocation();
  const initialEntryRef = useRef(true);
  const previousScrollRestorationRef = useRef(null);

  useEffect(() => {
    const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
    if (isAdminRoute) {
      if (previousScrollRestorationRef.current) {
        window.history.scrollRestoration = previousScrollRestorationRef.current;
      }
      return undefined;
    }

    if (!previousScrollRestorationRef.current) {
      previousScrollRestorationRef.current = window.history.scrollRestoration;
    }
    window.history.scrollRestoration = "manual";
    const isInitialEntry = initialEntryRef.current;
    if (isInitialEntry) {
      if (window.location.hash) {
        window.history.replaceState(
          window.history.state,
          "",
          `${window.location.pathname}${window.location.search}`,
        );
      }
      window.scrollTo(0, 0);
    }

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lenis = prefersReducedMotion ? null : new Lenis({
      autoRaf: false,
      anchors: true,
      duration: 1.05,
      smoothWheel: true,
      syncTouch: false,
      wheelMultiplier: 0.9,
    });
    const updateScrollTrigger = () => ScrollTrigger.update();
    const tick = (time) => {
      if (lenis) lenis.raf(time * 1000);
    };
    const keepManualRestoration = () => {
      window.history.scrollRestoration = "manual";
    };
    lenis?.on("scroll", updateScrollTrigger);
    if (lenis) gsap.ticker.add(tick);
    ScrollTrigger.addEventListener("refresh", keepManualRestoration);

    const refreshFrame = window.requestAnimationFrame(() => {
      ScrollTrigger.refresh();
      ScrollTrigger.update();
    });
    const initializeHeroPosition = () => {
      if (!initialEntryRef.current) return;
      initialEntryRef.current = false;
      window.scrollTo(0, 0);
      lenis?.scrollTo(0, { immediate: true });
      ScrollTrigger.refresh();
      ScrollTrigger.update();
    };
    const onPageShow = () => {
      if (initialEntryRef.current) window.scrollTo(0, 0);
    };
    document.addEventListener("portfolio:initialize-hero", initializeHeroPosition);
    if (isInitialEntry) window.addEventListener("pageshow", onPageShow, { once: true });

    return () => {
      window.cancelAnimationFrame(refreshFrame);
      document.removeEventListener("portfolio:initialize-hero", initializeHeroPosition);
      window.removeEventListener("pageshow", onPageShow);
      ScrollTrigger.removeEventListener("refresh", keepManualRestoration);
      lenis?.off("scroll", updateScrollTrigger);
      if (lenis) {
        gsap.ticker.remove(tick);
        lenis.destroy();
      }
    };
  }, [pathname]);

  return null;
}
