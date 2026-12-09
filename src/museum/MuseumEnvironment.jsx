import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { usePortfolio } from "../context/PortfolioContext.jsx";
import GalleryRoom from "./GalleryRoom.jsx";

gsap.registerPlugin(ScrollTrigger);

const rooms = [
  { id: "home", label: "ROOM 01", name: "Entrance Atrium", z: 8 },
  { id: "work", label: "ROOM 02", name: "Selected Works", z: -12 },
  { id: "about", label: "ROOM 03", name: "About Pavilion", z: -32 },
  { id: "skills", label: "ROOM 04", name: "Skills Hall", z: -52 },
  { id: "learning", label: "ROOM 05", name: "Chronology", z: -72 },
  { id: "contact", label: "ROOM 06", name: "Contact Sanctuary", z: -92 },
];

function makeFallbackTexture(title) {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 620;
  const context = canvas.getContext("2d");
  const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, "#141413");
  gradient.addColorStop(0.55, "#242422");
  gradient.addColorStop(1, "#080808");
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = "rgba(182,164,122,.34)";
  context.lineWidth = 3;
  context.strokeRect(46, 46, canvas.width - 92, canvas.height - 92);
  context.fillStyle = "#eae8e1";
  context.font = "600 38px Manrope, sans-serif";
  context.textAlign = "center";
  context.fillText(title || "ROKITH S", canvas.width / 2, canvas.height / 2);
  context.fillStyle = "#a8a8a8";
  context.font = "500 18px DM Mono, monospace";
  context.fillText("EXHIBITION / DIGITAL COLLECTION", canvas.width / 2, canvas.height / 2 + 46);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function makeMarbleTexture(isCompact) {
  const canvas = document.createElement("canvas");
  canvas.width = isCompact ? 256 : 512;
  canvas.height = canvas.width;
  const context = canvas.getContext("2d");
  context.fillStyle = "#111110";
  context.fillRect(0, 0, canvas.width, canvas.height);

  for (let index = 0; index < 5; index += 1) {
    const offset = (index / 5) * canvas.width;
    context.beginPath();
    context.moveTo(offset - canvas.width * 0.2, 0);
    context.bezierCurveTo(
      offset + canvas.width * 0.22,
      canvas.height * 0.24,
      offset - canvas.width * 0.16,
      canvas.height * 0.68,
      offset + canvas.width * 0.18,
      canvas.height,
    );
    context.strokeStyle = index % 2 === 0 ? "rgba(182,164,122,.09)" : "rgba(234,232,225,.035)";
    context.lineWidth = index % 2 === 0 ? 1.2 : 2;
    context.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 18);
  texture.anisotropy = 4;
  return texture;
}

function makeLabelTexture(title) {
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 150;
  const context = canvas.getContext("2d");
  context.fillStyle = "rgba(8,8,8,.94)";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = "rgba(182,164,122,.34)";
  context.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
  context.fillStyle = "#eae8e1";
  context.font = "600 34px Manrope, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(title.slice(0, 38), canvas.width / 2, canvas.height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export default function MuseumEnvironment() {
  const canvasRef = useRef(null);
  const { profile, projects } = usePortfolio();
  const [currentRoom, setCurrentRoom] = useState(rooms[0]);
  const [webglAvailable, setWebglAvailable] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const isMobile = window.matchMedia("(max-width: 700px)").matches;
    const isTablet = window.matchMedia("(min-width: 701px) and (max-width: 980px)").matches;
    const isCompact = isMobile || isTablet;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: !isCompact,
        powerPreference: isCompact ? "low-power" : "high-performance",
      });
    } catch (error) {
      console.warn("The 3D museum environment is unavailable.", error);
      setWebglAvailable(false);
      return undefined;
    }

    const scene = new THREE.Scene();
    scene.background = null;
    scene.fog = new THREE.FogExp2(0x080808, isMobile ? 0.012 : 0.008);

    const camera = new THREE.PerspectiveCamera(isMobile ? 58 : 62, 1, 0.1, 180);
    camera.position.set(0, 1.55, rooms[0].z);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1 : isTablet ? 1.25 : 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isCompact;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const museum = new THREE.Group();
    scene.add(museum);
    const disposeTextures = [];

    const wallMaterial = new THREE.MeshStandardMaterial({
      color: 0x1a1a19,
      roughness: 0.76,
      metalness: 0.2,
      emissive: 0x080808,
      emissiveIntensity: 0.3,
    });
    const marbleTexture = makeMarbleTexture(isCompact);
    disposeTextures.push(marbleTexture);
    const floorMaterial = new THREE.MeshStandardMaterial({
      map: marbleTexture,
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.18,
      emissive: 0x070707,
      emissiveIntensity: 0.14,
    });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 116), floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -2.15, -52);
    floor.receiveShadow = true;
    museum.add(floor);

    for (const z of [-2, -22, -42, -62, -82]) {
      [-5.65, 5.65].forEach((x) => {
        const dividerWing = new THREE.Mesh(new THREE.BoxGeometry(5.1, 7.5, 0.28), wallMaterial);
        dividerWing.position.set(x, 1.6, z);
        dividerWing.castShadow = !isMobile;
        dividerWing.receiveShadow = true;
        museum.add(dividerWing);
      });
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.72, 0.32), wallMaterial);
      lintel.position.set(0, 5.0, z);
      lintel.castShadow = !isMobile;
      museum.add(lintel);
    }

    const portalMaterial = new THREE.MeshBasicMaterial({
      color: 0xb6a47a,
      transparent: true,
      opacity: 0.42,
    });
    const portalGeometry = new THREE.BoxGeometry(0.13, 7.2, 0.22);
    const portalHeaderGeometry = new THREE.BoxGeometry(6.4, 0.13, 0.22);
    for (const z of [-2, -22, -42, -62, -82, -102]) {
      [-3.25, 3.25].forEach((x) => {
        const upright = new THREE.Mesh(portalGeometry, portalMaterial);
        upright.position.set(x, 1.45, z);
        museum.add(upright);
      });
      const header = new THREE.Mesh(portalHeaderGeometry, portalMaterial);
      header.position.set(0, 5.0, z);
      museum.add(header);
    }

    [-8.35, 8.35].forEach((x) => {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 7.5, 112), wallMaterial);
      sideWall.position.set(x, 1.6, -46);
      sideWall.receiveShadow = true;
      museum.add(sideWall);
    });

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(17, 112),
      new THREE.MeshStandardMaterial({ color: 0x111110, roughness: 0.72, metalness: 0.16, emissive: 0x080808, emissiveIntensity: 0.24, side: THREE.DoubleSide }),
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 5.35, -46);
    museum.add(ceiling);

    const beamGeometry = new THREE.BoxGeometry(0.17, 0.12, 112);
    const beamMaterial = new THREE.MeshBasicMaterial({ color: 0xa8a8a8, transparent: true, opacity: 0.38 });
    [-6.2, 0, 6.2].forEach((x) => {
      const beam = new THREE.Mesh(beamGeometry, beamMaterial);
      beam.position.set(x, 5.19, -46);
      museum.add(beam);
    });

    const floorLineMaterial = new THREE.MeshBasicMaterial({ color: 0xb6a47a, transparent: true, opacity: 0.2 });
    for (let z = 6; z >= -104; z -= 4) {
      const floorLine = new THREE.Mesh(new THREE.BoxGeometry(17, 0.025, 0.055), floorLineMaterial);
      floorLine.position.set(0, -2.135, z);
      museum.add(floorLine);
    }

    const footRailMaterial = new THREE.MeshBasicMaterial({ color: 0xa8a8a8, transparent: true, opacity: 0.28 });
    [-8.18, 8.18].forEach((x) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.08, 112), footRailMaterial);
      rail.position.set(x, -1.88, -46);
      museum.add(rail);
    });

    const ambient = new THREE.HemisphereLight(0xeae8e1, 0x141414, 1.25);
    scene.add(ambient);
    const keyLight = new THREE.SpotLight(0xeae8e1, isMobile ? 58 : isTablet ? 82 : 110, 52, Math.PI / 4, 0.58, 1.25);
    keyLight.position.set(-3.5, 6.8, 5.5);
    keyLight.target.position.set(0, -0.5, -12);
    keyLight.castShadow = !isCompact;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.set(512, 512);
    }
    scene.add(keyLight, keyLight.target);

    const champagneLight = new THREE.PointLight(0xb6a47a, isMobile ? 8 : isTablet ? 10 : 14, 28, 1.7);
    champagneLight.position.set(-5.4, 3.1, -32);
    scene.add(champagneLight);
    const silverLight = new THREE.PointLight(0xa8a8a8, isMobile ? 6 : isTablet ? 8 : 10, 28, 1.7);
    silverLight.position.set(5.4, 2.8, -72);
    scene.add(silverLight);

    const textureLoader = new THREE.TextureLoader();
    const frames = [];
    const addFrame = ({ position, rotation = 0, imageUrl, title, project = null, width = 5.2, height = 3.45, showLabel = true, labelInside = false }) => {
      const group = new THREE.Group();
      group.position.set(...position);
      group.rotation.y = rotation;

      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.28, height + 0.28, 0.18),
        new THREE.MeshBasicMaterial({ color: 0xa8a8a8 }),
      );
      frame.castShadow = !isMobile;
      frame.receiveShadow = true;
      group.add(frame);

      let imageTexture = makeFallbackTexture(title);
      disposeTextures.push(imageTexture);
      if (imageUrl) {
        textureLoader.load(
          imageUrl,
          (texture) => {
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.anisotropy = 4;
            disposeTextures.push(texture);
            plane.material.map = texture;
            plane.material.needsUpdate = true;
          },
          undefined,
          () => {
            plane.material.map = imageTexture;
            plane.material.needsUpdate = true;
          },
        );
      }

      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(width, height),
        new THREE.MeshBasicMaterial({
          map: imageTexture,
          color: 0xf0f0eb,
        }),
      );
      plane.position.z = 0.101;
      group.add(plane);

      if (showLabel) {
        const labelTexture = makeLabelTexture(title);
        disposeTextures.push(labelTexture);
        const label = new THREE.Mesh(
          new THREE.PlaneGeometry(Math.min(width, 3.8), 0.64),
          new THREE.MeshBasicMaterial({ map: labelTexture, transparent: true }),
        );
        label.position.set(0, labelInside ? -height / 2 + 0.34 : -height / 2 - 0.58, 0.14);
        group.add(label);
      }

      frame.userData.frameGroup = group;
      plane.userData.project = project;
      plane.userData.frameGroup = group;
      frames.push(plane);
      museum.add(group);
      if (!reducedMotion) {
        group.scale.setScalar(0.88);
        gsap.to(group.scale, { x: 1, y: 1, z: 1, duration: 1.2, ease: "power3.out" });
      }
      return group;
    };

    const visibleProjects = (projects?.length ? projects : []).slice(0, isMobile ? 3 : 6);
    if (!isMobile) {
      addFrame({
        position: [3.5, 2.5, -1.5],
        rotation: -0.12,
        imageUrl: profile.backgroundUrl,
        title: "ROKITH S / HERO STUDY",
        width: 4,
        height: 2.8,
        showLabel: false,
      });

      visibleProjects.forEach((project, index) => {
        const side = index % 2 === 0 ? -1 : 1;
        addFrame({
          position: [side * 6.0, 1.1, -18 - (index % 3) * 6.2],
          rotation: side === -1 ? Math.PI / 2 : -Math.PI / 2,
          imageUrl: project.imageUrl,
          title: project.title,
          project,
          width: 5.2,
          height: 3.45,
        });
      });

      if (visibleProjects[0]) {
        addFrame({
          position: [2.4, 2.1, -20],
          imageUrl: visibleProjects[0].imageUrl,
          title: visibleProjects[0].title,
          project: visibleProjects[0],
          width: 3.6,
          height: 2.5,
        });
      }

      [
        { room: rooms[2], title: "ABOUT / CURATOR STATEMENT" },
        { room: rooms[3], title: "DISCIPLINES / MEDIUMS" },
        { room: rooms[4], title: "CHRONOLOGY" },
        { room: rooms[5], title: "INITIATE DIALOGUE" },
      ].forEach(({ room, title }) => {
        addFrame({
          position: [2.5, 3, room.z - 7],
          title,
          width: 3.4,
          height: 2.4,
          showLabel: false,
        });
      });
    }

    const particleCount = isMobile ? 180 : isTablet ? 360 : 700;
    const particlePositions = new Float32Array(particleCount * 3);
    for (let index = 0; index < particleCount; index += 1) {
      particlePositions[index * 3] = (Math.random() - 0.5) * 21;
      particlePositions[index * 3 + 1] = (Math.random() - 0.5) * 8 + 1;
      particlePositions[index * 3 + 2] = 12 - Math.random() * 108;
    }
    const particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
    const particleMaterial = new THREE.PointsMaterial({
      color: 0xeae8e1,
      size: isMobile ? 0.026 : 0.035,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const particles = new THREE.Points(particleGeometry, particleMaterial);
    museum.add(particles);

    const target = new THREE.Vector3(0, 0.9, -4);
    let desiredCameraZ = rooms[0].z;
    let roomAnchors = [];
    let pointerX = 0;
    let pointerY = 0;
    let targetPointerX = 0;
    let targetPointerY = 0;
    let disposed = false;
    let animationActive = false;
    let hovered = null;

    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      const width = Math.max(bounds.width, 1);
      const height = Math.max(bounds.height, 1);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      renderer.render(scene, camera);
    };

    const setHover = (next) => {
      if (hovered === next) return;
      if (hovered?.userData.frameGroup) {
        if (reducedMotion) hovered.userData.frameGroup.scale.setScalar(1);
        else gsap.to(hovered.userData.frameGroup.scale, { x: 1, y: 1, z: 1, duration: 0.35, ease: "power2.out" });
      }
      hovered = next;
      if (hovered?.userData.frameGroup) {
        if (reducedMotion) hovered.userData.frameGroup.scale.setScalar(1.035);
        else gsap.to(hovered.userData.frameGroup.scale, { x: 1.035, y: 1.035, z: 1.035, duration: 0.35, ease: "power2.out" });
      }
      canvas.style.cursor = hovered ? "pointer" : "";
    };

    const onPointerMove = (event) => {
      if (event.pointerType && event.pointerType !== "mouse") return;
      const bounds = canvas.getBoundingClientRect();
      targetPointerX = ((event.clientX - bounds.left) / bounds.width - 0.5) * 1.2;
      targetPointerY = ((event.clientY - bounds.top) / bounds.height - 0.5) * 0.8;
      mouse.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
      mouse.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const hit = raycaster.intersectObjects(frames, false)[0];
      setHover(hit?.object || null);
    };

    const onClick = () => {
      if (!hovered?.userData.project) return;
      window.dispatchEvent(new CustomEvent("museum-project-select", {
        detail: { project: hovered.userData.project },
      }));
    };

    const onPointerLeave = () => setHover(null);

    const animate = (_time, deltaTime = 16) => {
      if (disposed) return;
      const delta = Math.min(deltaTime / 1000, 0.05);
      pointerX += (targetPointerX - pointerX) * 0.035;
      pointerY += (targetPointerY - pointerY) * 0.035;
      if (!reducedMotion) {
        camera.position.x += (pointerX * 0.65 - camera.position.x) * 0.035;
        camera.position.y += (1.55 - pointerY - camera.position.y) * 0.035;
        particles.rotation.y += delta * 0.008;
      }
      camera.position.z += (desiredCameraZ - camera.position.z) * (reducedMotion ? 1 : 0.045);
      canvas.dataset.cameraDepth = camera.position.z.toFixed(2);
      canvas.dataset.targetDepth = desiredCameraZ.toFixed(2);
      keyLight.position.set(camera.position.x - 3.5, 6.8, camera.position.z + 2.5);
      keyLight.target.position.set(camera.position.x, -0.5, camera.position.z - 10);
      champagneLight.position.z = camera.position.z - 12;
      silverLight.position.z = camera.position.z - 18;
      target.set(camera.position.x * 0.25, 0.9 - pointerY * 0.15, camera.position.z - 12);
      camera.lookAt(target);
      renderer.render(scene, camera);
    };

    const context = gsap.context(() => {
      const updateRoomAnchors = () => {
        roomAnchors = rooms.map((room) => {
          const element = document.getElementById(room.id);
          if (!element) return { ...room, scrollY: 0 };
          const rect = element.getBoundingClientRect();
          return {
            ...room,
            scrollY: Math.max(0, rect.top + window.scrollY + rect.height * 0.42 - window.innerHeight * 0.5),
          };
        });
      };

      ScrollTrigger.create({
        trigger: document.documentElement,
        start: 0,
        end: () => ScrollTrigger.maxScroll(window),
        onRefresh: updateRoomAnchors,
        onUpdate: (trigger) => {
          if (roomAnchors.length !== rooms.length) updateRoomAnchors();
          const scrollY = trigger.scroll();
          let index = 0;
          while (index < roomAnchors.length - 2 && scrollY > roomAnchors[index + 1].scrollY) index += 1;
          const from = roomAnchors[index];
          const to = roomAnchors[Math.min(index + 1, roomAnchors.length - 1)];
          const distance = Math.max(to.scrollY - from.scrollY, 1);
          const progress = THREE.MathUtils.clamp((scrollY - from.scrollY) / distance, 0, 1);
          desiredCameraZ = THREE.MathUtils.lerp(from.z, to.z, progress);
          const activeRoom = progress >= 0.5 ? to : from;
          setCurrentRoom((current) => current.label === activeRoom.label ? current : activeRoom);
          champagneLight.intensity = (isMobile ? 8 : isTablet ? 10 : 14) * (activeRoom.id === "about" || activeRoom.id === "skills" ? 1 : 0.55);
          silverLight.intensity = (isMobile ? 6 : isTablet ? 8 : 10) * (activeRoom.id === "contact" || activeRoom.id === "learning" ? 1 : 0.45);
          if (reducedMotion) {
            camera.position.z = desiredCameraZ;
            animate(0, 0);
          }
        },
      });
    }, canvas);

    resize();
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true, capture: true });
    window.addEventListener("pointerleave", onPointerLeave, { passive: true });
    window.addEventListener("click", onClick, { capture: true });
    ScrollTrigger.refresh();
    if (!reducedMotion) {
      renderer.setAnimationLoop((time) => animate(time, 16));
      animationActive = true;
    }

    return () => {
      disposed = true;
      if (animationActive) renderer.setAnimationLoop(null);
      context.revert();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove, true);
      window.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("click", onClick, true);
      disposeTextures.forEach((texture) => texture.dispose());
      scene.traverse((object) => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) {
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      renderer.dispose();
    };
  }, [profile.backgroundUrl, projects]);

  return (
    <div className={`museum-stage${webglAvailable ? "" : " is-fallback"}`}>
      <canvas ref={canvasRef} className="museum-canvas" aria-hidden="true" />
      <GalleryRoom room={currentRoom} webglAvailable={webglAvailable} />
    </div>
  );
}
