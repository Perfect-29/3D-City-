import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

gsap.registerPlugin(ScrollTrigger);

function createSculpture(scene, type, position, scale, phase, materials) {
  const group = new THREE.Group();
  let geometry;

  if (type === "sphere") geometry = new THREE.SphereGeometry(1.5, 36, 26);
  else if (type === "cube") geometry = new THREE.BoxGeometry(1.9, 1.9, 1.9);
  else if (type === "knot") geometry = new THREE.TorusKnotGeometry(1.05, 0.2, 72, 9, 2, 3);
  else if (type === "icosahedron") geometry = new THREE.IcosahedronGeometry(1.4, 1);
  else {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.5, -0.5, 0),
      new THREE.Vector3(-0.9, 1.2, 0.45),
      new THREE.Vector3(0.35, 1.1, -0.25),
      new THREE.Vector3(1.4, -0.55, 0.3),
      new THREE.Vector3(0.35, -1.1, -0.35),
      new THREE.Vector3(-0.85, -0.7, 0.4),
    ], true, "catmullrom", 0.55);
    geometry = new THREE.TubeGeometry(curve, 88, 0.09, 10, true);
  }

  const body = new THREE.Mesh(geometry, materials.glass);
  group.add(body);

  if (type === "sphere") {
    const wire = new THREE.Mesh(new THREE.SphereGeometry(1.51, 22, 16), materials.silverWire);
    group.add(wire);
  } else {
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), materials.redEdges);
    edges.scale.setScalar(1.006);
    group.add(edges);
  }

  if (type === "sphere" || type === "knot") {
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(1.82, 0.014, 6, 112), materials.redMetal);
    orbit.rotation.set(0.83, -0.42, 0.28);
    group.add(orbit);
  }

  group.position.set(position[0], position[1], position[2]);
  group.scale.setScalar(scale);
  group.userData = { baseY: position[1], baseScale: scale, phase, type };
  scene.add(group);
  return group;
}

function createChromeSculpture(scene, position, scale, materials) {
  const group = new THREE.Group();
  const form = new THREE.Group();

  const primary = new THREE.Mesh(
    new THREE.TorusKnotGeometry(1.05, 0.17, 176, 20, 2, 3),
    materials.chrome,
  );
  primary.rotation.set(0.35, -0.48, 0.12);
  form.add(primary);

  const secondary = new THREE.Mesh(
    new THREE.TorusKnotGeometry(0.96, 0.13, 160, 18, 2, 5),
    materials.chrome,
  );
  secondary.rotation.set(1.08, 0.82, 0.5);
  secondary.scale.setScalar(0.84);
  form.add(secondary);

  const orbit = new THREE.Mesh(
    new THREE.TorusGeometry(1.35, 0.055, 12, 128),
    materials.chrome,
  );
  orbit.rotation.set(0.9, 0.28, -0.32);
  form.add(orbit);
  group.add(form);

  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.74, 0.98, 0.14, 48),
    materials.chrome,
  );
  pedestal.position.y = -1.55;
  group.add(pedestal);

  const pedestalAccent = new THREE.Mesh(
    new THREE.TorusGeometry(0.84, 0.014, 8, 96),
    materials.redMetal,
  );
  pedestalAccent.rotation.x = Math.PI / 2;
  pedestalAccent.position.y = -1.47;
  group.add(pedestalAccent);

  group.position.set(position[0], position[1], position[2]);
  group.scale.setScalar(scale);
  group.userData = { baseY: position[1], baseScale: scale, phase: 0, type: "chrome", form };
  scene.add(group);
  return group;
}

function createParticles(scene, count) {
  const positions = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) {
    positions[index * 3] = (Math.random() - 0.5) * 18;
    positions[index * 3 + 1] = (Math.random() - 0.5) * 10;
    positions[index * 3 + 2] = 4 - Math.random() * 76;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0xbfc3cc,
    size: 0.028,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const particles = new THREE.Points(geometry, material);
  scene.add(particles);
  return particles;
}

export default function FloatingGlassEnvironment() {
  const canvasRef = useRef(null);
  const [webglAvailable, setWebglAvailable] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const isMobile = window.matchMedia("(max-width: 700px)").matches;
    let reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: !isMobile,
        powerPreference: "low-power",
      });
    } catch (error) {
      console.warn("The floating glass environment is unavailable in this browser.", error);
      setWebglAvailable(false);
      return undefined;
    }

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x050505, 0.008);
    const camera = new THREE.PerspectiveCamera(43, 1, 0.1, 100);
    camera.position.set(0, 0, 12);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1 : 1.25));
    renderer.setClearColor(0x050505, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnvironment = new RoomEnvironment();
    const environmentMap = pmremGenerator.fromScene(roomEnvironment, 0.04).texture;
    roomEnvironment.dispose();
    pmremGenerator.dispose();
    scene.environment = environmentMap;

    const heroPosition = isMobile
      ? [Math.min(1.95, (window.innerWidth / window.innerHeight) * 3.3), -2.8, 1.5]
      : window.innerWidth <= 900 ? [1.5, 0.6, 1.5] : [3.3, 0, 1.5];
    const heroScale = isMobile ? 0.48 : window.innerWidth <= 900 ? 0.76 : 1.12;
    const materials = {
      glass: new THREE.MeshPhysicalMaterial({
        color: 0xc5d0dc,
        metalness: 0.035,
        roughness: 0.16,
        transmission: 0.68,
        thickness: 1.2,
        ior: 1.48,
        clearcoat: 1,
        clearcoatRoughness: 0.045,
        emissive: 0x171b23,
        emissiveIntensity: 0.35,
        attenuationColor: 0x9aa9bd,
        attenuationDistance: 2.4,
        side: THREE.DoubleSide,
      }),
      silverWire: new THREE.MeshBasicMaterial({
        color: 0xd5d9e0,
        wireframe: true,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      }),
      redEdges: new THREE.LineBasicMaterial({
        color: 0xdc143c,
        transparent: true,
        opacity: 0.72,
      }),
      redMetal: new THREE.MeshBasicMaterial({
        color: 0x9c1832,
        transparent: true,
        opacity: 0.8,
        toneMapped: false,
      }),
      chrome: new THREE.MeshStandardMaterial({
        color: 0xf0f2f5,
        metalness: 1,
        roughness: 0.16,
        envMapIntensity: 1.65,
        side: THREE.DoubleSide,
      }),
    };

    scene.add(new THREE.HemisphereLight(0xdce3ec, 0x141419, 1.25));
    const keyLight = new THREE.PointLight(0xe4e8f0, 35, 48, 1.8);
    keyLight.position.set(-5, 4, 7);
    scene.add(keyLight);
    const silverLight = new THREE.PointLight(0xbfc3cc, 24, 42, 1.8);
    silverLight.position.set(5, -1, -24);
    scene.add(silverLight);
    const crimsonLight = new THREE.PointLight(0xdc143c, 20, 38, 1.7);
    crimsonLight.position.set(2, 2, -15);
    scene.add(crimsonLight);
    const lowerCrimsonLight = new THREE.PointLight(0xdc143c, 16, 36, 1.8);
    lowerCrimsonLight.position.set(-5, -2, -48);
    scene.add(lowerCrimsonLight);
    const chromeRimLight = new THREE.PointLight(0xdc143c, 28, 22, 1.6);
    chromeRimLight.position.set(heroPosition[0] + 1, 1.8, 3.7);
    scene.add(chromeRimLight);

    const side = isMobile ? 2 : 0.6;
    const objectScale = isMobile ? 0.38 : 0.62;
    const objectElevation = isMobile ? 1.2 : 2.3;
    const sculptures = [
      createChromeSculpture(scene, heroPosition, heroScale, materials),
      createSculpture(scene, "cube", [side, objectElevation, -7.5], objectScale * 1.08, 0.9, materials),
      createSculpture(scene, "knot", [side, objectElevation + 0.45, -16.5], objectScale * 0.95, 1.7, materials),
      createSculpture(scene, "icosahedron", [side, objectElevation + 0.7, -25.5], objectScale * 1.02, 2.3, materials),
      createSculpture(scene, "ribbon", [side + (isMobile ? 0 : 0.7), objectElevation + 0.05, -34.5], objectScale * 1.08, 3.1, materials),
      createSculpture(scene, "sphere", [side, objectElevation + 0.5, -43.5], objectScale * 0.9, 4.2, materials),
      createSculpture(scene, "cube", [side, objectElevation - 0.05, -52.5], objectScale * 0.92, 5.1, materials),
      createSculpture(scene, "knot", [side, objectElevation + 0.45, -61.5], objectScale * 0.85, 5.8, materials),
    ];
    const particles = createParticles(scene, isMobile ? 120 : 280);

    let scrollProgress = 0;
    let pointerX = 0;
    let pointerY = 0;
    let targetPointerX = 0;
    let targetPointerY = 0;
    let disposed = false;
    let animationActive = false;

    const renderFrame = () => {
      if (!disposed) renderer.render(scene, camera);
    };

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      const width = Math.max(bounds.width, 1);
      const height = Math.max(bounds.height, 1);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      renderFrame();
    };

    const setAnimationState = () => {
      if (reducedMotion || document.visibilityState === "hidden") {
        if (animationActive) renderer.setAnimationLoop(null);
        animationActive = false;
        const targetZ = 12 - scrollProgress * 63;
        camera.position.z = targetZ;
        camera.lookAt(0, 0, targetZ - 8.5);
        const focusZ = targetZ - 8.5;
        sculptures.forEach((sculpture) => {
          const distance = Math.abs(focusZ - sculpture.position.z);
          const visibility = 1 - THREE.MathUtils.smoothstep(distance, 4.5, 7.5);
          sculpture.scale.setScalar(sculpture.userData.baseScale * visibility);
        });
        renderFrame();
        return;
      }
      if (!animationActive) {
        renderer.setAnimationLoop(animate);
        animationActive = true;
      }
    };

    const animate = (time, deltaTime = 16) => {
      if (disposed) return;
      const delta = Math.min(deltaTime / 1000, 0.05);
      const ease = 1 - Math.exp(-delta * 3.2);
      pointerX += (targetPointerX - pointerX) * ease;
      pointerY += (targetPointerY - pointerY) * ease;
      camera.position.x += (pointerX * 0.32 - camera.position.x) * ease;
      camera.position.y += (pointerY * 0.2 - camera.position.y) * ease;
      camera.position.z += (12 - scrollProgress * 63 - camera.position.z) * ease;
      camera.lookAt(camera.position.x * 0.2, camera.position.y * 0.15, camera.position.z - 8.5);

      const seconds = time / 1000;
      sculptures.forEach((sculpture) => {
        const { baseY, phase, type } = sculpture.userData;
        sculpture.position.y = baseY + Math.sin(seconds * 0.42 + phase) * 0.18;
        if (type === "chrome") {
          sculpture.userData.form.rotation.y += delta * 0.09;
          sculpture.userData.form.rotation.x = Math.sin(seconds * 0.24) * 0.12;
        } else {
          sculpture.rotation.y += delta * (type === "knot" ? 0.12 : 0.055);
          sculpture.rotation.x += delta * 0.025;
        }
        const distance = Math.abs(camera.position.z - 8.5 - sculpture.position.z);
        const visibility = 1 - THREE.MathUtils.smoothstep(distance, 4.5, 7.5);
        sculpture.scale.setScalar(sculpture.userData.baseScale * visibility);
      });
      particles.rotation.y = Math.sin(seconds * 0.12) * 0.035;
      renderFrame();
    };

    const onScroll = (progress) => {
      scrollProgress = progress;
      if (reducedMotion || document.visibilityState === "hidden") setAnimationState();
    };
    const syncScrollProgress = () => {
      const maxScroll = ScrollTrigger.maxScroll(window);
      onScroll(maxScroll > 0 ? THREE.MathUtils.clamp(window.scrollY / maxScroll, 0, 1) : 0);
    };
    const scrollTrigger = ScrollTrigger.create({
      trigger: document.documentElement,
      start: "top top",
      end: () => ScrollTrigger.maxScroll(window),
      onUpdate: (trigger) => onScroll(trigger.progress),
      onRefresh: (trigger) => onScroll(trigger.progress),
    });

    const onPointerMove = (event) => {
      if (event.pointerType !== "mouse") return;
      targetPointerX = (event.clientX / window.innerWidth - 0.5) * 0.7;
      targetPointerY = (0.5 - event.clientY / window.innerHeight) * 0.5;
    };
    const onPointerLeave = () => {
      targetPointerX = 0;
      targetPointerY = 0;
    };
    const onVisibilityChange = () => setAnimationState();
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotionPreferenceChange = (event) => {
      reducedMotion = event.matches;
      setAnimationState();
    };

    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave, { passive: true });
    window.addEventListener("scroll", syncScrollProgress, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);
    motionPreference.addEventListener?.("change", onMotionPreferenceChange);
    resize();
    ScrollTrigger.refresh();
    syncScrollProgress();
    setAnimationState();

    return () => {
      disposed = true;
      renderer.setAnimationLoop(null);
      animationActive = false;
      scrollTrigger.kill();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("scroll", syncScrollProgress);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      motionPreference.removeEventListener?.("change", onMotionPreferenceChange);

      const geometries = new Set();
      const materialSet = new Set();
      scene.traverse((object) => {
        if (object.geometry) geometries.add(object.geometry);
        if (object.material) {
          const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
          objectMaterials.forEach((material) => materialSet.add(material));
        }
      });
      geometries.forEach((geometry) => geometry.dispose());
      materialSet.forEach((material) => material.dispose());
      environmentMap.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div className={`glass-environment${webglAvailable ? "" : " is-fallback"}`} aria-hidden="true">
      <canvas ref={canvasRef} className="glass-environment-canvas" />
      <div className="glass-environment-fallback-shapes">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}
