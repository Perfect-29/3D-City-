import { useEffect, useState } from "react";

const colors = [
  [220, 20, 60],
  [191, 195, 204],
  [243, 243, 243],
];

export default function InteractionEffects() {
  const [cursorVisible, setCursorVisible] = useState(false);
  const [cursorPressed, setCursorPressed] = useState(false);

  useEffect(() => {
    const canvas = document.querySelector(".interaction-trails");
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return undefined;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const particles = [];
    const ripples = [];
    let frame = 0;
    let cursorFrame = 0;
    let width = 0;
    let height = 0;
    let cursorX = window.innerWidth / 2;
    let cursorY = window.innerHeight / 2;
    let targetCursorX = cursorX;
    let targetCursorY = cursorY;
    let lastParticleAt = 0;
    let lastTouchAt = 0;
    let lastTouchX = 0;
    let lastTouchY = 0;

    const setPointerPosition = (x, y) => {
      document.documentElement.style.setProperty("--pointer-x", `${x}px`);
      document.documentElement.style.setProperty("--pointer-y", `${y}px`);
    };

    const followCursor = () => {
      cursorFrame = 0;
      const factor = reducedMotion ? 1 : 0.28;
      cursorX += (targetCursorX - cursorX) * factor;
      cursorY += (targetCursorY - cursorY) * factor;
      document.documentElement.style.setProperty("--cursor-x", `${cursorX}px`);
      document.documentElement.style.setProperty("--cursor-y", `${cursorY}px`);
      if (Math.abs(targetCursorX - cursorX) > 0.3 || Math.abs(targetCursorY - cursorY) > 0.3) {
        cursorFrame = window.requestAnimationFrame(followCursor);
      }
    };

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };

    const animate = () => {
      frame = 0;
      context.clearRect(0, 0, width, height);

      for (let index = particles.length - 1; index >= 0; index -= 1) {
        const particle = particles[index];
        particle.life -= 0.035;
        particle.radius += 0.12;
        if (particle.life <= 0) {
          particles.splice(index, 1);
          continue;
        }

        const alpha = particle.life * 0.32;
        const [red, green, blue] = colors[particle.color];
        const glow = context.createRadialGradient(
          particle.x,
          particle.y,
          0,
          particle.x,
          particle.y,
          particle.radius * 4,
        );
        glow.addColorStop(0, `rgba(${red}, ${green}, ${blue}, ${alpha})`);
        glow.addColorStop(1, `rgba(${red}, ${green}, ${blue}, 0)`);
        context.fillStyle = glow;
        context.beginPath();
        context.arc(particle.x, particle.y, particle.radius * 4, 0, Math.PI * 2);
        context.fill();
      }

      for (let index = ripples.length - 1; index >= 0; index -= 1) {
        const ripple = ripples[index];
        ripple.radius += 2.2;
        const alpha = (1 - ripple.radius / ripple.maxRadius) * 0.38;
        if (alpha <= 0) {
          ripples.splice(index, 1);
          continue;
        }
        const [red, green, blue] = colors[ripple.color];
        context.beginPath();
        context.arc(ripple.x, ripple.y, ripple.radius, 0, Math.PI * 2);
        context.strokeStyle = `rgba(${red}, ${green}, ${blue}, ${alpha})`;
        context.lineWidth = 1.4;
        context.shadowBlur = 12;
        context.shadowColor = `rgba(${red}, ${green}, ${blue}, ${alpha})`;
        context.stroke();
        context.shadowBlur = 0;
      }

      if (particles.length || ripples.length) frame = window.requestAnimationFrame(animate);
    };

    const scheduleFrame = () => {
      if (!reducedMotion && !frame) frame = window.requestAnimationFrame(animate);
    };

    const addParticle = (x, y, now) => {
      if (reducedMotion || now - lastParticleAt < 28) return;
      lastParticleAt = now;
      particles.push({
        x,
        y,
        radius: 1.2,
        life: 1,
        color: Math.floor(Math.random() * colors.length),
      });
      if (particles.length > 36) particles.shift();
      scheduleFrame();
    };

    const addRipple = (x, y) => {
      if (reducedMotion) return;
      ripples.push({
        x,
        y,
        radius: 4,
        maxRadius: 88,
        color: Math.floor(Math.random() * colors.length),
      });
      if (ripples.length > 6) ripples.shift();
      scheduleFrame();
    };

    const onPointerMove = (event) => {
      if (event.pointerType !== "mouse") return;
      setPointerPosition(event.clientX, event.clientY);
      targetCursorX = event.clientX;
      targetCursorY = event.clientY;
      if (!cursorFrame) cursorFrame = window.requestAnimationFrame(followCursor);
      setCursorVisible(true);
      const target = event.target instanceof Element ? event.target : null;
      const interactive = target?.closest("a, button, input, textarea, select, [role='button']");
      document.documentElement.style.setProperty("--cursor-size", interactive ? "32px" : "24px");
      addParticle(event.clientX, event.clientY, performance.now());
    };

    const onPointerLeave = () => setCursorVisible(false);
    const onPointerDown = (event) => {
      if (event.pointerType !== "mouse") return;
      setCursorPressed(true);
      addRipple(event.clientX, event.clientY);
    };
    const onPointerUp = (event) => {
      if (event.pointerType === "mouse") setCursorPressed(false);
    };

    const onTouchStart = (event) => {
      const touch = event.changedTouches[0];
      if (!touch) return;
      lastTouchX = touch.clientX;
      lastTouchY = touch.clientY;
      setPointerPosition(lastTouchX, lastTouchY);
      addRipple(lastTouchX, lastTouchY);
    };

    const onTouchMove = (event) => {
      const touch = event.changedTouches[0];
      if (!touch) return;
      lastTouchX = touch.clientX;
      lastTouchY = touch.clientY;
      setPointerPosition(lastTouchX, lastTouchY);
      const now = performance.now();
      if (now - lastTouchAt >= 42) {
        lastTouchAt = now;
        addParticle(lastTouchX, lastTouchY, now);
      }
    };

    const onTouchEnd = (event) => {
      const touch = event.changedTouches[0];
      if (!touch) {
        addRipple(lastTouchX, lastTouchY);
        return;
      }
      setPointerPosition(touch.clientX, touch.clientY);
      addRipple(touch.clientX, touch.clientY);
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });

    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      if (frame) window.cancelAnimationFrame(frame);
      if (cursorFrame) window.cancelAnimationFrame(cursorFrame);
    };
  }, []);

  return (
    <>
      <div className="pointer-glow" aria-hidden="true" />
      <canvas className="interaction-trails" aria-hidden="true" />
      <div
        className={`custom-cursor${cursorVisible ? " is-visible" : ""}${cursorPressed ? " is-pressed" : ""}`}
        aria-hidden="true"
      >
        <span />
      </div>
    </>
  );
}
