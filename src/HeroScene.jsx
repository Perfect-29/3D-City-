import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

const CITY_COLORS = [0x00bfff, 0xdc143c, 0xa855f7, 0x00e5ff, 0x00d6a3, 0xffb84d, 0xf5f5f5];
const CITY_LIGHT_COLORS = CITY_COLORS.map((color) => new THREE.Color(color));
gsap.registerPlugin(ScrollTrigger);

function createProfiledTowerGeometry(isStepped) {
  const profile = isStepped
    ? [
      [0, 0.5, 0.49, 0],
      [0.08, 0.5, 0.49, 0],
      [0.68, 0.49, 0.48, 0.015],
      [0.7, 0.42, 0.41, 0.015],
      [0.93, 0.42, 0.41, 0.015],
      [0.95, 0.34, 0.34, 0],
      [1, 0.34, 0.34, 0],
    ]
    : [
      [0, 0.48, 0.49, 0],
      [0.12, 0.5, 0.48, 0],
      [0.46, 0.49, 0.47, 0.035],
      [0.78, 0.4, 0.4, 0.09],
      [1, 0.3, 0.32, 0.055],
    ];
  const sides = 12;
  const positions = [];
  const indices = [];
  const pointAt = (level, side) => {
    const [height, radiusX, radiusZ, offsetX] = profile[level];
    const angle = (side / sides) * Math.PI * 2;
    return [
      Math.cos(angle) * radiusX + offsetX,
      height - 0.5,
      Math.sin(angle) * radiusZ,
    ];
  };

  for (let level = 0; level < profile.length - 1; level += 1) {
    for (let side = 0; side < sides; side += 1) {
      const vertices = [
        pointAt(level, side),
        pointAt(level, (side + 1) % sides),
        pointAt(level + 1, side),
        pointAt(level + 1, (side + 1) % sides),
      ];
      const offset = positions.length / 3;
      vertices.forEach((vertex) => positions.push(...vertex));
      indices.push(offset, offset + 1, offset + 2, offset + 1, offset + 3, offset + 2);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createSeededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function addCityLightAttributes(geometry, capacity) {
  const attributes = {
    phase: new Float32Array(capacity),
    speed: new Float32Array(capacity),
    duty: new Float32Array(capacity),
    brightness: new Float32Array(capacity),
    permanent: new Float32Array(capacity),
    colorA: new Float32Array(capacity * 3),
    colorB: new Float32Array(capacity * 3),
  };
  geometry.setAttribute("aCityPhase", new THREE.InstancedBufferAttribute(attributes.phase, 1));
  geometry.setAttribute("aCitySpeed", new THREE.InstancedBufferAttribute(attributes.speed, 1));
  geometry.setAttribute("aCityDuty", new THREE.InstancedBufferAttribute(attributes.duty, 1));
  geometry.setAttribute("aCityBrightness", new THREE.InstancedBufferAttribute(attributes.brightness, 1));
  geometry.setAttribute("aCityPermanent", new THREE.InstancedBufferAttribute(attributes.permanent, 1));
  geometry.setAttribute("aCityColorA", new THREE.InstancedBufferAttribute(attributes.colorA, 3));
  geometry.setAttribute("aCityColorB", new THREE.InstancedBufferAttribute(attributes.colorB, 3));
  return attributes;
}

function setCityLightAttributes(attributes, index, random, colorIndex = -1, brightness = 0.45, range = 0.85, permanentChance = 0.16) {
  const firstColorIndex = colorIndex < 0 ? Math.floor(random() * CITY_COLORS.length) : colorIndex;
  const secondColorIndex = colorIndex < 0
    ? (firstColorIndex + 1 + Math.floor(random() * (CITY_COLORS.length - 1))) % CITY_COLORS.length
    : firstColorIndex;
  CITY_LIGHT_COLORS[firstColorIndex].toArray(attributes.colorA, index * 3);
  CITY_LIGHT_COLORS[secondColorIndex].toArray(attributes.colorB, index * 3);
  attributes.phase[index] = random() * Math.PI * 2;
  attributes.speed[index] = 0.16 + random() * 0.62;
  attributes.duty[index] = 0.3 + random() * 0.48;
  attributes.brightness[index] = brightness + random() * range;
  attributes.permanent[index] = random() < permanentChance ? 1 : 0;
}

function createAnimatedCityLightMaterial() {
  let compiledShader;
  const material = new THREE.MeshStandardMaterial({
    color: 0x263344,
    emissive: 0x000000,
    emissiveIntensity: 0,
    metalness: 0.12,
    roughness: 0.3,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCityTime = { value: 0 };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uCityTime;
        attribute float aCityPhase;
        attribute float aCitySpeed;
        attribute float aCityDuty;
        attribute float aCityBrightness;
        attribute float aCityPermanent;
        attribute vec3 aCityColorA;
        attribute vec3 aCityColorB;
        varying vec3 vCityLightColor;
        varying float vCityLightIntensity;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float cityLightWave = sin(uCityTime * aCitySpeed + aCityPhase) * 0.5 + 0.5;
        float cityLightOn = smoothstep(aCityDuty - 0.13, aCityDuty + 0.13, cityLightWave);
        float cityLightState = mix(cityLightOn, 0.72, aCityPermanent);
        float cityColorShift = (sin(uCityTime * 0.04 + aCityPhase * 0.3) * 0.5 + 0.5) * 0.65;
        vCityLightColor = mix(aCityColorA, aCityColorB, cityColorShift);
        vCityLightIntensity = mix(0.025, aCityBrightness, cityLightState);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vCityLightColor;
        varying float vCityLightIntensity;`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += vCityLightColor * vCityLightIntensity;`,
      );
    compiledShader = shader;
  };
  material.customProgramCacheKey = () => "animated-city-lights-v1";
  material.userData.updateCityTime = (time) => {
    if (compiledShader) compiledShader.uniforms.uCityTime.value = time;
  };
  return material;
}

function createVehicleGeometry(width, height, length, radius) {
  const halfWidth = width / 2;
  const halfHeight = height / 2;
  const corner = Math.min(radius, halfWidth, halfHeight);
  const shape = new THREE.Shape();
  shape.moveTo(-halfWidth + corner, -halfHeight);
  shape.lineTo(halfWidth - corner, -halfHeight);
  shape.quadraticCurveTo(halfWidth, -halfHeight, halfWidth, -halfHeight + corner);
  shape.lineTo(halfWidth, halfHeight - corner);
  shape.quadraticCurveTo(halfWidth, halfHeight, halfWidth - corner, halfHeight);
  shape.lineTo(-halfWidth + corner, halfHeight);
  shape.quadraticCurveTo(-halfWidth, halfHeight, -halfWidth, halfHeight - corner);
  shape.lineTo(-halfWidth, -halfHeight + corner);
  shape.quadraticCurveTo(-halfWidth, -halfHeight, -halfWidth + corner, -halfHeight);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: corner * 0.22,
    bevelThickness: corner * 0.22,
    curveSegments: 5,
  });
  geometry.translate(0, 0, -length / 2);
  return geometry;
}

function createNightEnvironment() {
  const size = 128;
  const faces = Array.from({ length: 6 }, (_, index) => {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) return canvas;
    const gradient = context.createLinearGradient(0, 0, 0, size);
    if (index === 2) {
      gradient.addColorStop(0, "#050914");
      gradient.addColorStop(0.72, "#0b1426");
      gradient.addColorStop(1, "#171a22");
    } else if (index === 3) {
      gradient.addColorStop(0, "#090e18");
      gradient.addColorStop(1, "#050914");
    } else {
      gradient.addColorStop(0, "#050914");
      gradient.addColorStop(0.58, "#0b1426");
      gradient.addColorStop(1, "#171a22");
    }
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
    if (index === 0 || index === 4) {
      const accentColor = index === 0 ? "40,123,255" : "220,20,60";
      const glow = context.createRadialGradient(36, 34, 3, 36, 34, 52);
      glow.addColorStop(0, `rgba(${accentColor},.58)`);
      glow.addColorStop(0.16, `rgba(${accentColor},.2)`);
      glow.addColorStop(1, `rgba(${accentColor},0)`);
      context.fillStyle = glow;
      context.fillRect(0, 0, size, size);
    }
    return canvas;
  });
  const environment = new THREE.CubeTexture(faces);
  environment.colorSpace = THREE.SRGBColorSpace;
  environment.mapping = THREE.CubeReflectionMapping;
  environment.needsUpdate = true;
  return environment;
}

function createMountainLine(scene, z) {
  const shape = new THREE.Shape();
  const steps = 80;
  shape.moveTo(-360, -2);
  for (let index = 0; index <= steps; index += 1) {
    const x = -360 + (index / steps) * 720;
    const peak = 5 + Math.abs(Math.sin(index * 1.91)) * 14 + Math.abs(Math.sin(index * 0.37)) * 9;
    shape.lineTo(x, peak);
  }
  shape.lineTo(360, -2);
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape);
  const material = new THREE.MeshBasicMaterial({
    color: 0x111d2e,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
  });
  const mountains = new THREE.Mesh(geometry, material);
  mountains.position.set(0, -1.7, z);
  mountains.receiveShadow = true;
  scene.add(mountains);
}

function appendRoadRibbon(curve, halfWidth, segmentCount, vertices, indices) {
  const firstVertex = vertices.length / 3;
  for (let index = 0; index <= segmentCount; index += 1) {
    const point = curve.getPointAt(index / segmentCount);
    const tangent = curve.getTangentAt(index / segmentCount);
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize().multiplyScalar(halfWidth);
    vertices.push(
      point.x - side.x, point.y, point.z - side.z,
      point.x + side.x, point.y, point.z + side.z,
    );
    if (index < segmentCount) {
      const start = firstVertex + index * 2;
      indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
    }
  }
}

function createRoad(scene, isMobile) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-5, 5, 48),
    new THREE.Vector3(-3, 5.2, -35),
    new THREE.Vector3(4, 5.6, -120),
    new THREE.Vector3(15, 6, -220),
    new THREE.Vector3(18, 5.7, -325),
    new THREE.Vector3(7, 5.5, -430),
    new THREE.Vector3(-12, 6, -545),
    new THREE.Vector3(-18, 6.4, -660),
    new THREE.Vector3(-4, 7, -780),
    new THREE.Vector3(14, 7.5, -910),
    new THREE.Vector3(5, 9, -1040),
    new THREE.Vector3(-12, 9.5, -1150),
    new THREE.Vector3(-18, 8.5, -1270),
    new THREE.Vector3(-7, 7.6, -1390),
    new THREE.Vector3(11, 7, -1510),
    new THREE.Vector3(19, 7.2, -1630),
    new THREE.Vector3(7, 7.8, -1750),
    new THREE.Vector3(-10, 8.5, -1870),
    new THREE.Vector3(-17, 9, -1990),
    new THREE.Vector3(-3, 9, -2110),
    new THREE.Vector3(14, 8, -2240),
    new THREE.Vector3(18, 7.5, -2320),
  ], false, "catmullrom", 0.35);
  const segmentCount = 220;
  const halfWidth = 5;
  const vertices = [];
  const indices = [];
  appendRoadRibbon(curve, halfWidth, segmentCount, vertices, indices);

  const offsetCurve = (offset, elevation) => new THREE.CatmullRomCurve3(
    Array.from({ length: 161 }, (_, index) => {
      const t = index / 160;
      const point = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t);
      point.add(new THREE.Vector3(-tangent.z, 0, tangent.x).normalize().multiplyScalar(offset));
      if (Number.isFinite(elevation)) point.y = elevation;
      return point;
    }),
    false,
    "centripetal",
  );
  const serviceRoads = [-1, 1].map((side) => offsetCurve(side * 195, -2.1));
  serviceRoads.forEach((serviceRoad) => appendRoadRibbon(serviceRoad, 3.2, 220, vertices, indices));

  const intersectionZs = [];
  const intersectionCount = isMobile ? 9 : 13;
  for (let index = 0; index < intersectionCount; index += 1) {
    const point = curve.getPointAt((index + 1) / (intersectionCount + 1));
    const tangent = curve.getTangentAt((index + 1) / (intersectionCount + 1));
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    intersectionZs.push(point.z);
    for (const direction of [-1, 1]) {
      const branchPoints = [
        point.clone().addScaledVector(side, direction * 4.8),
        point.clone().addScaledVector(side, direction * 36).addScaledVector(tangent, -5),
        point.clone().addScaledVector(side, direction * 105).addScaledVector(tangent, 5),
        point.clone().addScaledVector(side, direction * 195),
      ];
      branchPoints[1].y = point.y - 1.2;
      branchPoints[2].y = -2.1;
      branchPoints[3].y = -2.1;
      const branch = new THREE.CatmullRomCurve3(branchPoints, false, "centripetal");
      appendRoadRibbon(branch, 3.1, 12, vertices, indices);
    }
  }

  const roadGeometry = new THREE.BufferGeometry();
  roadGeometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  roadGeometry.setIndex(indices);
  roadGeometry.computeVertexNormals();
  const roadMaterial = new THREE.MeshStandardMaterial({
    color: 0x46525b,
    metalness: 0.06,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  const roadway = new THREE.Mesh(roadGeometry, roadMaterial);
  roadway.receiveShadow = true;
  scene.add(roadway);

  const edgeGeometry = new THREE.TubeGeometry(offsetCurve(-4.65), 240, 0.09, 5, false);
  const oppositeEdgeGeometry = new THREE.TubeGeometry(offsetCurve(4.65), 240, 0.09, 5, false);
  const blueEdgeMaterial = new THREE.MeshBasicMaterial({ color: 0x287bff });
  const redEdgeMaterial = new THREE.MeshBasicMaterial({ color: 0xdc143c });
  const leftEdge = new THREE.Mesh(edgeGeometry, blueEdgeMaterial);
  const rightEdge = new THREE.Mesh(oppositeEdgeGeometry, redEdgeMaterial);
  scene.add(leftEdge, rightEdge);

  const railMaterial = new THREE.MeshStandardMaterial({ color: 0x586371, metalness: 0.42, roughness: 0.38 });
  const guardrailCurves = [-5.05, 5.05].map((offset) => new THREE.CatmullRomCurve3(
    Array.from({ length: 101 }, (_, index) => {
      const point = curve.getPointAt(index / 100);
      const tangent = curve.getTangentAt(index / 100);
      point.add(new THREE.Vector3(-tangent.z, 0, tangent.x).normalize().multiplyScalar(offset));
      point.y += 0.82;
      return point;
    }),
  ));
  const guardrails = guardrailCurves.map((guardrail) => (
    new THREE.Mesh(new THREE.TubeGeometry(guardrail, 240, 0.11, 6, false), railMaterial)
  ));
  const supportGeometry = new THREE.CylinderGeometry(0.52, 0.78, 1, 8);
  const supportMaterial = new THREE.MeshStandardMaterial({ color: 0x202a38, metalness: 0.3, roughness: 0.58 });
  const supportCount = isMobile ? 24 : 48;
  const supports = new THREE.InstancedMesh(supportGeometry, supportMaterial, supportCount * 2);
  supports.castShadow = true;
  const supportDummy = new THREE.Object3D();
  for (let index = 0; index < supports.count; index += 1) {
    const routeIndex = Math.floor(index / 2);
    const point = curve.getPointAt((routeIndex + 1) / (supportCount + 1));
    const tangent = curve.getTangentAt((routeIndex + 1) / (supportCount + 1));
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    const sideOffset = index % 2 === 0 ? -6.5 : 6.5;
    point.addScaledVector(side, sideOffset);
    const height = point.y + 2.35;
    supportDummy.position.set(point.x, -2.35 + height / 2, point.z);
    supportDummy.scale.set(1, height, 1);
    supportDummy.updateMatrix();
    supports.setMatrixAt(index, supportDummy.matrix);
  }
  const bridgeCount = isMobile ? 5 : 9;
  const bridges = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.65, 1),
    new THREE.MeshStandardMaterial({
      color: 0x252c37,
      metalness: 0.2,
      roughness: 0.6,
    }),
    bridgeCount,
  );
  const bridgeDummy = new THREE.Object3D();
  bridges.castShadow = true;
  bridges.receiveShadow = true;
  for (let index = 0; index < bridgeCount; index += 1) {
    const t = (index + 1) / (bridgeCount + 1);
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    bridgeDummy.position.set(point.x, point.y + (index % 2 ? 5.5 : 7), point.z);
    bridgeDummy.scale.set(22, 0.48, 3.8);
    bridgeDummy.rotation.y = Math.atan2(-tangent.x, -tangent.z);
    bridgeDummy.updateMatrix();
    bridges.setMatrixAt(index, bridgeDummy.matrix);
    bridges.setColorAt(index, new THREE.Color(index % 2 ? 0xa6b1b1 : 0xd4d5ce));
  }
  const laneMarkers = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.7, 0.045, 0.13),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    isMobile ? 88 : 176,
  );
  const markerDummy = new THREE.Object3D();
  const markerBaseColors = [];
  const markerPhases = new Float32Array(laneMarkers.count);
  const markerPalette = [CITY_LIGHT_COLORS[0], CITY_LIGHT_COLORS[3], CITY_LIGHT_COLORS[6]];
  for (let index = 0; index < laneMarkers.count; index += 1) {
    const t = (index + 1) / (laneMarkers.count + 1);
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    markerDummy.position.set(point.x, point.y + 0.055, point.z);
    markerDummy.rotation.set(0, Math.atan2(tangent.x, tangent.z), 0);
    markerDummy.updateMatrix();
    laneMarkers.setMatrixAt(index, markerDummy.matrix);
    markerBaseColors.push(markerPalette[index % markerPalette.length]);
    laneMarkers.setColorAt(index, markerPalette[index % markerPalette.length]);
    markerPhases[index] = (index * 2.399963) % (Math.PI * 2);
  }
  laneMarkers.instanceColor.needsUpdate = true;
  const carCount = isMobile ? 28 : 72;
  const carGeometry = createVehicleGeometry(0.86, 0.4, 1.72, 0.15);
  const cabinGeometry = createVehicleGeometry(0.66, 0.29, 0.88, 0.12);
  const wheelGeometry = new THREE.CylinderGeometry(0.16, 0.16, 0.13, 10);
  const cars = new THREE.InstancedMesh(
    carGeometry,
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.45, roughness: 0.28, clearcoat: 0.85 }),
    carCount,
  );
  const carCabins = new THREE.InstancedMesh(
    cabinGeometry,
    new THREE.MeshPhysicalMaterial({ color: 0x52748a, metalness: 0.35, roughness: 0.2, clearcoat: 1 }),
    carCount,
  );
  const carWheels = new THREE.InstancedMesh(
    wheelGeometry,
    new THREE.MeshStandardMaterial({ color: 0x29343b, roughness: 0.86 }),
    carCount * 4,
  );
  const trafficLightGeometry = new THREE.SphereGeometry(0.075, 8, 6);
  const headlights = new THREE.InstancedMesh(
    trafficLightGeometry,
    new THREE.MeshBasicMaterial({ color: 0xbfc3cc, toneMapped: false }),
    carCount * 2,
  );
  const tailLights = new THREE.InstancedMesh(
    trafficLightGeometry,
    new THREE.MeshBasicMaterial({ color: 0xdc143c, toneMapped: false }),
    carCount * 2,
  );
  const dummy = new THREE.Object3D();
  cars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  carCabins.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  carWheels.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  headlights.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  tailLights.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  cars.frustumCulled = false;
  carCabins.frustumCulled = false;
  carWheels.frustumCulled = false;
  headlights.frustumCulled = false;
  tailLights.frustumCulled = false;
  const carColors = [0xe2e1d9, 0x526d7f, 0x7d8a8e, 0xb25b58, 0x596c5e];
  for (let index = 0; index < cars.count; index += 1) {
    cars.setColorAt(index, new THREE.Color(carColors[index % carColors.length]));
    const point = curve.getPointAt(index / cars.count);
    const tangent = curve.getTangentAt(index / cars.count);
    const heading = Math.atan2(tangent.x, tangent.z);
    dummy.position.set(point.x, point.y + 0.32, point.z);
    dummy.rotation.y = heading;
    dummy.updateMatrix();
    cars.setMatrixAt(index, dummy.matrix);
    dummy.position.y += 0.28;
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    carCabins.setMatrixAt(index, dummy.matrix);
    for (let wheel = 0; wheel < 4; wheel += 1) {
      const wheelIndex = index * 4 + wheel;
      const heading = Math.atan2(tangent.x, tangent.z);
      const across = wheel < 2 ? -0.48 : 0.48;
      const length = wheel % 2 ? -0.55 : 0.55;
      dummy.position.set(
        point.x + Math.cos(heading) * across + tangent.x * length,
        point.y + 0.16,
        point.z - Math.sin(heading) * across + tangent.z * length,
      );
      dummy.rotation.set(0, heading, Math.PI / 2);
      dummy.updateMatrix();
      carWheels.setMatrixAt(wheelIndex, dummy.matrix);
    }
    for (let side = 0; side < 2; side += 1) {
      const across = side ? 0.23 : -0.23;
      const sideX = Math.cos(heading);
      const sideZ = -Math.sin(heading);
      dummy.position.set(point.x + sideX * across + tangent.x * 0.82, point.y + 0.34, point.z + sideZ * across + tangent.z * 0.82);
      dummy.updateMatrix();
      headlights.setMatrixAt(index * 2 + side, dummy.matrix);
      dummy.position.set(point.x + sideX * across - tangent.x * 0.82, point.y + 0.34, point.z + sideZ * across - tangent.z * 0.82);
      dummy.updateMatrix();
      tailLights.setMatrixAt(index * 2 + side, dummy.matrix);
    }
  }
  const plazaCenter = curve.getPointAt(1);
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(25, 25, 0.32, 48),
    new THREE.MeshStandardMaterial({ color: 0x263344, metalness: 0.28, roughness: 0.56 }),
  );
  plaza.position.set(plazaCenter.x, plazaCenter.y - 0.18, plazaCenter.z);
  plaza.receiveShadow = true;
  const plazaRing = new THREE.Mesh(
    new THREE.TorusGeometry(20.5, 0.26, 7, 64),
    new THREE.MeshBasicMaterial({ color: 0xdc143c, toneMapped: false }),
  );
  plazaRing.rotation.x = Math.PI / 2;
  plazaRing.position.set(plazaCenter.x, plazaCenter.y + 0.02, plazaCenter.z);
  scene.add(plaza, plazaRing);
  cars.instanceMatrix.needsUpdate = true;
  carCabins.instanceMatrix.needsUpdate = true;
  carWheels.instanceMatrix.needsUpdate = true;
  headlights.instanceMatrix.needsUpdate = true;
  tailLights.instanceMatrix.needsUpdate = true;
  scene.add(...guardrails, supports, bridges, laneMarkers, cars, carCabins, carWheels, headlights, tailLights);
  return { curve, intersectionZs, cars, carCabins, carWheels, headlights, tailLights, laneMarkers, markerBaseColors, markerPhases, dummy };
}

function createBillboards(scene, roadCurve, isMobile) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 192;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.fillStyle = "#0b1426";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = "rgba(191,195,204,.42)";
  context.lineWidth = 3;
  context.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  context.fillStyle = "#287bff";
  context.fillRect(30, 32, 54, 4);
  context.fillStyle = "#f5f5f5";
  context.font = "600 29px sans-serif";
  context.fillText("CITY GRID", 30, 95);
  context.fillStyle = "#bfc3cc";
  context.font = "500 15px monospace";
  context.fillText("CONNECTED / SMART TRANSIT", 30, 132);
  context.fillStyle = "#dc143c";
  context.fillRect(30, 151, 110, 5);
  context.fillStyle = "rgba(40,123,255,.55)";
  context.fillRect(148, 151, 285, 5);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const geometry = new THREE.PlaneGeometry(5.2, 1.95);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const count = isMobile ? 8 : 16;
  const billboards = new THREE.InstancedMesh(geometry, material, count);
  const dummy = new THREE.Object3D();

  for (let index = 0; index < count; index += 1) {
    const t = (index + 1) / (count + 1);
    const point = roadCurve.getPointAt(t);
    const tangent = roadCurve.getTangentAt(t);
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    point.addScaledVector(side, index % 2 ? -14 : 14);
    dummy.position.set(point.x, point.y + 10 + (index % 3) * 2, point.z);
    dummy.rotation.y = Math.atan2(tangent.x, tangent.z) + Math.PI;
    dummy.updateMatrix();
    billboards.setMatrixAt(index, dummy.matrix);
  }
  scene.add(billboards);
}

function createDistrictLandmarks(scene) {
  const towerGeometry = createProfiledTowerGeometry(false);
  const crownGeometry = new THREE.ConeGeometry(0.42, 1, 12);
  const towerMaterial = new THREE.MeshStandardMaterial({
    color: 0x273342,
    metalness: 0.48,
    roughness: 0.24,
  });
  const spineMaterial = new THREE.MeshStandardMaterial({
    color: 0x287bff,
    metalness: 0.46,
    roughness: 0.24,
    emissive: 0x102e72,
    emissiveIntensity: 0.42,
  });
  const crownMaterial = new THREE.MeshStandardMaterial({ color: 0xbfc3cc, metalness: 0.55, roughness: 0.28 });
  const silhouettes = [
    { x: -34, z: -105, height: 54 },
    { x: 36, z: -270, height: 72 },
    { x: -39, z: -435, height: 90 },
    { x: 38, z: -600, height: 67 },
    { x: -35, z: -765, height: 76 },
    { x: 42, z: -930, height: 112 },
    { x: -38, z: -1095, height: 82 },
    { x: 40, z: -1260, height: 98 },
    { x: -34, z: -1425, height: 64 },
    { x: 36, z: -1590, height: 118 },
    { x: -39, z: -1755, height: 78 },
    { x: 38, z: -1920, height: 106 },
    { x: -35, z: -2085, height: 88 },
  ];

  silhouettes.forEach(({ x, z, height }, index) => {
    const lod = new THREE.LOD();
    const detailed = new THREE.Group();
    const tower = new THREE.Mesh(towerGeometry, towerMaterial);
    tower.scale.set(10, height, 9);
    tower.castShadow = true;
    tower.receiveShadow = true;
    const spine = new THREE.Mesh(towerGeometry, spineMaterial);
    spine.position.set(index % 2 ? -3.4 : 3.4, 0, 4.3);
    spine.scale.set(0.1, height * 0.92, 0.1);
    spine.castShadow = true;
    const crown = new THREE.Mesh(crownGeometry, crownMaterial);
    crown.position.y = height / 2 + 5;
    crown.scale.set(1, 10, 1);
    crown.castShadow = true;
    detailed.add(tower, spine, crown);

    const distant = new THREE.Mesh(towerGeometry, towerMaterial);
    distant.scale.set(10, height, 9);
    distant.castShadow = true;
    lod.addLevel(detailed, 0);
    lod.addLevel(distant, 230);
    lod.position.set(x, -2.2 + height / 2, z);
    scene.add(lod);
  });
}

function createWaterfront(scene) {
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(82, 190),
    new THREE.MeshPhysicalMaterial({
      color: 0x0b1d34,
      metalness: 0.68,
      roughness: 0.14,
      clearcoat: 1,
      clearcoatRoughness: 0.22,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(94, -2.18, -660);
  water.receiveShadow = true;
  scene.add(water);

  const reflections = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.025, 0.16),
    new THREE.MeshBasicMaterial({ color: 0x287bff, transparent: true, opacity: 0.46 }),
    30,
  );
  const dummy = new THREE.Object3D();
  for (let index = 0; index < reflections.count; index += 1) {
    dummy.position.set(65 + Math.random() * 58, -2.12, -570 - Math.random() * 180);
    dummy.scale.set(2 + Math.random() * 11, 1, 1);
    dummy.rotation.y = (Math.random() - 0.5) * 0.25;
    dummy.updateMatrix();
    reflections.setMatrixAt(index, dummy.matrix);
    reflections.setColorAt(index, new THREE.Color(index % 5 === 0 ? 0xdc143c : 0x287bff));
  }
  scene.add(reflections);
}

function createCity(scene, isMobile, intersectionZs) {
  const ownedGeometries = [];
  const ownedMaterials = [];
  let resourcesDisposed = false;
  const trackGeometry = (geometry) => {
    ownedGeometries.push(geometry);
    return geometry;
  };
  const trackMaterial = (material) => {
    ownedMaterials.push(material);
    return material;
  };
  const disposeResources = () => {
    if (resourcesDisposed) return;
    resourcesDisposed = true;
    ownedGeometries.forEach((geometry) => geometry.dispose());
    ownedMaterials.forEach((material) => material.dispose());
  };
  const setup = createCityGenerator(scene, isMobile, intersectionZs, { trackGeometry, trackMaterial, disposeResources });
  return {
    next() {
      try {
        return setup.next();
      } catch (error) {
        disposeResources();
        throw error;
      }
    },
    return() {
      const result = setup.return();
      disposeResources();
      return result;
    },
  };
}

function* createCityGenerator(scene, isMobile, intersectionZs, resources) {
  const { trackGeometry, trackMaterial, disposeResources } = resources;
  let finalized = false;
  const buildingGeometries = [
    trackGeometry(new THREE.BoxGeometry(1, 1, 1)),
    trackGeometry(createProfiledTowerGeometry(false)),
    trackGeometry(new THREE.CylinderGeometry(0.5, 0.48, 1, 20, 1)),
    trackGeometry(createProfiledTowerGeometry(true)),
  ];
  const buildingMaterial = trackMaterial(new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.56,
    roughness: 0.24,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    emissive: 0x0b1426,
    emissiveIntensity: 0.12,
    envMapIntensity: 1.15,
  }));
  const buildingCapacity = 620;
  const buildings = buildingGeometries.map((geometry) => (
    new THREE.InstancedMesh(geometry, buildingMaterial, buildingCapacity)
  ));
  yield;
  const cityLightMaterial = trackMaterial(createAnimatedCityLightMaterial());
  const windowGeometry = trackGeometry(new THREE.PlaneGeometry(1, 1));
  const windowCapacity = isMobile ? 118000 : 178000;
  const windowLightAttributes = addCityLightAttributes(windowGeometry, windowCapacity);
  const windows = new THREE.InstancedMesh(windowGeometry, cityLightMaterial, windowCapacity);
  windows.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  yield;
  const edgeGeometry = trackGeometry(new THREE.BoxGeometry(1, 1, 1));
  const edgeCapacity = isMobile ? 900 : 1500;
  const edgeLightAttributes = addCityLightAttributes(edgeGeometry, edgeCapacity);
  const edgeLights = new THREE.InstancedMesh(edgeGeometry, cityLightMaterial, edgeCapacity);
  const beaconGeometry = trackGeometry(new THREE.SphereGeometry(0.3, 8, 6));
  const beaconCapacity = isMobile ? 32 : 64;
  const beaconLightAttributes = addCityLightAttributes(beaconGeometry, beaconCapacity);
  const roofBeacons = new THREE.InstancedMesh(beaconGeometry, cityLightMaterial, beaconCapacity);
  yield;
  const rotatingRoofLights = [];
  const facadeBandGeometry = trackGeometry(new THREE.BoxGeometry(1, 0.09, 1));
  const facadeBandMaterial = trackMaterial(new THREE.MeshStandardMaterial({ color: 0x303d50, metalness: 0.52, roughness: 0.34 }));
  const facadeBands = new THREE.InstancedMesh(
    facadeBandGeometry,
    facadeBandMaterial,
    isMobile ? 8000 : 16000,
  );
  const roofGeometry = trackGeometry(new THREE.BoxGeometry(1, 1, 1));
  const rooftopMaterial = trackMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.16, roughness: 0.58 }));
  const rooftops = new THREE.InstancedMesh(
    roofGeometry,
    rooftopMaterial,
    isMobile ? 360 : 620,
  );
  const balconyGeometry = trackGeometry(new THREE.BoxGeometry(1, 0.12, 1));
  const balconyMaterial = trackMaterial(new THREE.MeshStandardMaterial({ color: 0x8791a0, metalness: 0.42, roughness: 0.36 }));
  const balconies = new THREE.InstancedMesh(
    balconyGeometry,
    balconyMaterial,
    isMobile ? 3200 : 6800,
  );
  const buildingDummy = new THREE.Object3D();
  const windowDummy = new THREE.Object3D();
  const bandDummy = new THREE.Object3D();
  const roofDummy = new THREE.Object3D();
  const balconyDummy = new THREE.Object3D();
  const edgeDummy = new THREE.Object3D();
  const beaconDummy = new THREE.Object3D();
  const random = createSeededRandom(71023);
  const windowRandom = createSeededRandom(81241);
  const accentRandom = createSeededRandom(49483);
  const rotatingMastGeometry = trackGeometry(new THREE.CylinderGeometry(0.035, 0.055, 1.15, 6));
  const rotatingBeamGeometry = trackGeometry(new THREE.BoxGeometry(1.45, 0.045, 0.075));
  const rotatingTipGeometry = trackGeometry(new THREE.SphereGeometry(0.09, 8, 6));
  const rotatingMastMaterial = trackMaterial(new THREE.MeshStandardMaterial({ color: 0x7d8ca0, metalness: 0.55, roughness: 0.32 }));
  const rotatingBeamMaterial = trackMaterial(new THREE.MeshBasicMaterial({ color: 0x00bfff, toneMapped: false }));
  const rotatingTipMaterial = trackMaterial(new THREE.MeshBasicMaterial({ color: 0xdc143c, toneMapped: false }));
  const districtHeightRanges = [
    [20, 38], [28, 48], [48, 80], [42, 75], [36, 68], [62, 115],
    [26, 54], [50, 92], [18, 38], [72, 132], [32, 70], [26, 60], [22, 52],
  ];
  const districtPalettes = [
    [0x27364b, 0x35465d, 0x536479],
    [0x30445e, 0x526479, 0x778698],
    [0x193b5a, 0x245276, 0x38647c],
    [0x292f57, 0x3c4771, 0x536181],
    [0x283c50, 0x3c5365, 0x596878],
    [0x34445b, 0x53647b, 0x777e8d],
    [0x263e52, 0x3b566a, 0x647384],
    [0x1e4051, 0x2d6070, 0x4c7782],
    [0x243b3b, 0x36554f, 0x526b5c],
    [0x394659, 0x586579, 0x738091],
    [0x3a334e, 0x514365, 0x6a5878],
    [0x2c3e55, 0x415a71, 0x667587],
    [0x3b3546, 0x514052, 0x665260],
  ];
  let buildingCounts = buildings.map(() => 0);
  let buildingIndex = 0;
  let windowIndex = 0;
  let edgeIndex = 0;
  let beaconIndex = 0;
  let bandIndex = 0;
  let roofIndex = 0;
  let balconyIndex = 0;
  const setEdgeLight = (x, y, z, width, height, depth) => {
    if (edgeIndex >= edgeLights.count) return;
    edgeDummy.position.set(x, y, z);
    edgeDummy.scale.set(width, height, depth);
    edgeDummy.updateMatrix();
    edgeLights.setMatrixAt(edgeIndex, edgeDummy.matrix);
    setCityLightAttributes(edgeLightAttributes, edgeIndex, accentRandom, -1, 0.42, 0.62, 0.08);
    edgeIndex += 1;
  };
  const addRoofBeacon = (x, y, z, colorIndex) => {
    if (beaconIndex >= roofBeacons.count) return;
    beaconDummy.position.set(x, y, z);
    beaconDummy.scale.set(1, 1, 1);
    beaconDummy.updateMatrix();
    roofBeacons.setMatrixAt(beaconIndex, beaconDummy.matrix);
    setCityLightAttributes(beaconLightAttributes, beaconIndex, accentRandom, colorIndex, 0.62, 0.48, 0.04);
    beaconIndex += 1;
  };
  const addRotatingRoofLight = (x, y, z) => {
    const rotor = new THREE.Group();
    const mast = new THREE.Mesh(rotatingMastGeometry, rotatingMastMaterial);
    mast.position.y = 0.58;
    const beam = new THREE.Mesh(rotatingBeamGeometry, rotatingBeamMaterial);
    beam.position.y = 1.18;
    const tip = new THREE.Mesh(rotatingTipGeometry, rotatingTipMaterial);
    tip.position.set(0.67, 1.18, 0);
    rotor.add(mast, beam, tip);
    rotor.position.set(x, y, z);
    scene.add(rotor);
    rotatingRoofLights.push({
      rotor,
      phase: accentRandom() * Math.PI * 2,
      speed: 0.08 + accentRandom() * 0.08,
    });
  };

  const rows = isMobile ? 57 : 65;
  const rowSpacing = isMobile ? 42 : 36;
  const intersectionRows = new Set(intersectionZs.map((z) => THREE.MathUtils.clamp(
    Math.round((-24 - z) / rowSpacing),
    0,
    rows - 1,
  )));
  const lanes = [29, 57, 88, 123, 162];
  let rowIndex = 0;
  const buildNextBatch = () => {
    if (finalized) return true;
    const endRow = Math.min(rowIndex + 1, rows);
    for (; rowIndex < endRow; rowIndex += 1) {
      const row = rowIndex;
    const district = Math.min(12, Math.floor((row / rows) * districtHeightRanges.length));
    const z = -24 - row * rowSpacing + (random() - 0.5) * 8;
    if (intersectionRows.has(row)) continue;
    for (let sideIndex = 0; sideIndex < 2; sideIndex += 1) {
      const side = sideIndex === 0 ? -1 : 1;
      for (let lane = 0; lane < lanes.length && buildingIndex < buildingCapacity; lane += 1) {
      const typeSample = random();
      const type = typeSample < 0.18 ? 0 : typeSample < 0.5 ? 1 : typeSample < 0.68 ? 2 : 3;
      const centerX = side * (lanes[lane] + (random() - 0.5) * 7);
      const commercial = type === 0;
      const width = ((lane === 0 ? 11 : 13) + random() * (lane === 0 ? 5 : 10)) * (commercial ? 1.24 : 1);
      const depth = (13 + random() * 13) * (commercial ? 1.2 : 1);
      const districtHeights = districtHeightRanges[district];
      let height = districtHeights[0] + random() * districtHeights[1];
      if (commercial) height = Math.min(height, 25 + random() * 30);
      if (random() < 0.11) height += 18 + random() * 30;
      height = Math.min(height, 142);
      const buildingZ = z + (random() - 0.5) * 6;
      const ground = -2.2;
      buildingDummy.position.set(centerX, ground + height / 2, buildingZ);
      buildingDummy.scale.set(width, height, depth);
      buildingDummy.updateMatrix();
      const mesh = buildings[type];
      const typeIndex = buildingCounts[type];
      mesh.setMatrixAt(typeIndex, buildingDummy.matrix);
      const districtColors = districtPalettes[district];
      mesh.setColorAt(typeIndex, new THREE.Color(districtColors[Math.floor(random() * districtColors.length)]));
      buildingCounts[type] += 1;

      const floors = Math.max(4, Math.floor(height / 4.1));
      const columns = Math.max(3, Math.floor(width / 2.8));
      const floorHeight = height / floors;
      for (let floor = 0; floor < floors; floor += 1) {
        const vertical = floor / floors;
        const taper = type === 1 && vertical > 0.72 ? 0.82 : type === 3 && vertical > 0.68 ? 0.84 : 1;
        const windowY = ground + floorHeight * (floor + 0.56);
        const windowHeight = Math.min(1.05, floorHeight * 0.47);
        if (type === 2) {
          const facets = 8;
          for (let facet = 0; facet < facets; facet += 1) {
            const angle = ((facet + 0.5) / facets) * Math.PI * 2;
            const radius = Math.min(width, depth) * 0.425 * taper;
            windowDummy.position.set(
              centerX + Math.cos(angle) * radius,
              windowY,
              buildingZ + Math.sin(angle) * radius,
            );
            windowDummy.rotation.set(0, -angle, 0);
            windowDummy.scale.set(0.64, windowHeight, 1);
            windowDummy.updateMatrix();
            if (windowIndex < windows.count) {
              windows.setMatrixAt(windowIndex, windowDummy.matrix);
              random();
              setCityLightAttributes(windowLightAttributes, windowIndex, windowRandom, -1, 0.38, 0.82, 0.18);
              windowIndex += 1;
            }
          }
        } else {
          for (let wall = 0; wall < 4; wall += 1) {
            const rotation = [0, Math.PI, Math.PI / 2, -Math.PI / 2][wall];
            for (let column = 0; column < columns; column += 1) {
              if (random() < 0.12 || windowIndex >= windows.count) continue;
              const along = ((column + 0.5) / columns - 0.5) * width * 0.82 * taper;
              const x = wall < 2 ? centerX + along : centerX + (wall === 2 ? 1 : -1) * width * 0.46 * taper;
              const zPosition = wall < 2
                ? buildingZ + (wall === 0 ? 1 : -1) * depth * 0.46 * taper
                : buildingZ + along * (depth / width);
              windowDummy.position.set(x, windowY, zPosition);
              windowDummy.rotation.set(0, rotation, 0);
              windowDummy.scale.set(Math.min(1.2, width / columns * 0.48), windowHeight, 1);
              windowDummy.updateMatrix();
              random();
              windows.setMatrixAt(windowIndex, windowDummy.matrix);
              setCityLightAttributes(windowLightAttributes, windowIndex, windowRandom, -1, 0.38, 0.82, 0.18);
              windowIndex += 1;
            }
          }
        }

        if (floor > 0 && floor % 4 === 0 && bandIndex < facadeBands.count) {
          bandDummy.position.set(centerX, ground + floorHeight * floor, buildingZ);
          bandDummy.scale.set(width + 0.25, 1, depth + 0.25);
          bandDummy.updateMatrix();
          facadeBands.setMatrixAt(bandIndex, bandDummy.matrix);
          facadeBands.setColorAt(bandIndex, new THREE.Color(floor % 8 ? 0x33465f : 0x566273));
          bandIndex += 1;
        }

        if (type === 0 && random() < 0.17 && floor > 1 && floor < floors - 1 && balconyIndex + 1 < balconies.count) {
          for (const front of [-1, 1]) {
            balconyDummy.position.set(centerX, windowY - floorHeight * 0.18, buildingZ + front * (depth * 0.51));
            balconyDummy.scale.set(width * 0.75, 1, 0.72);
            balconyDummy.updateMatrix();
            balconies.setMatrixAt(balconyIndex, balconyDummy.matrix);
            balconyIndex += 1;
          }
        }
      }

      if (roofIndex < rooftops.count && random() < 0.72) {
        const roofHeight = 1.4 + random() * 3.2;
        roofDummy.position.set(
          centerX + (random() - 0.5) * width * 0.2,
          ground + height + roofHeight / 2,
          buildingZ + (random() - 0.5) * depth * 0.2,
        );
        roofDummy.scale.set(width * (0.25 + random() * 0.25), roofHeight, depth * (0.2 + random() * 0.25));
        roofDummy.updateMatrix();
        rooftops.setMatrixAt(roofIndex, roofDummy.matrix);
        rooftops.setColorAt(roofIndex, new THREE.Color(random() < 0.6 ? 0x354254 : 0x596573));
        roofIndex += 1;
        }

      if (accentRandom() < 0.1) {
        const halfWidth = width * 0.48;
        const halfDepth = depth * 0.48;
        const centerY = ground + height / 2;
        for (const xSide of [-1, 1]) {
          for (const zSide of [-1, 1]) {
            setEdgeLight(centerX + xSide * halfWidth, centerY, buildingZ + zSide * halfDepth, 0.09, height * 0.86, 0.09);
          }
        }
        const roofY = ground + height + 0.18;
        setEdgeLight(centerX, roofY, buildingZ - halfDepth, width * 0.88, 0.065, 0.075);
        setEdgeLight(centerX, roofY, buildingZ + halfDepth, width * 0.88, 0.065, 0.075);
        setEdgeLight(centerX - halfWidth, roofY, buildingZ, 0.075, 0.065, depth * 0.88);
        setEdgeLight(centerX + halfWidth, roofY, buildingZ, 0.075, 0.065, depth * 0.88);
      }
      if (accentRandom() < 0.11) {
        addRoofBeacon(centerX, ground + height + 1.8, buildingZ, accentRandom() < 0.82 ? 1 : 0);
      }
      if (rotatingRoofLights.length < (isMobile ? 2 : 6) && accentRandom() < 0.025) {
        addRotatingRoofLight(centerX, ground + height, buildingZ);
      }
      buildingIndex += 1;
      }
    }
  }

  if (rowIndex < rows) return false;
  buildings.forEach((mesh, index) => {
    mesh.count = buildingCounts[index];
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  windows.count = windowIndex;
  windows.instanceMatrix.needsUpdate = true;
  for (const name of ["aCityPhase", "aCitySpeed", "aCityDuty", "aCityBrightness", "aCityPermanent", "aCityColorA", "aCityColorB"]) {
    windowGeometry.getAttribute(name).needsUpdate = true;
  }
  edgeLights.count = edgeIndex;
  edgeLights.instanceMatrix.needsUpdate = true;
  for (const name of ["aCityPhase", "aCitySpeed", "aCityDuty", "aCityBrightness", "aCityPermanent", "aCityColorA", "aCityColorB"]) {
    edgeGeometry.getAttribute(name).needsUpdate = true;
  }
  roofBeacons.count = beaconIndex;
  roofBeacons.instanceMatrix.needsUpdate = true;
  for (const name of ["aCityPhase", "aCitySpeed", "aCityDuty", "aCityBrightness", "aCityPermanent", "aCityColorA", "aCityColorB"]) {
    beaconGeometry.getAttribute(name).needsUpdate = true;
  }
  facadeBands.count = bandIndex;
  facadeBands.instanceMatrix.needsUpdate = true;
  if (facadeBands.instanceColor) facadeBands.instanceColor.needsUpdate = true;
  rooftops.count = roofIndex;
  rooftops.instanceMatrix.needsUpdate = true;
  if (rooftops.instanceColor) rooftops.instanceColor.needsUpdate = true;
  balconies.count = balconyIndex;
  balconies.instanceMatrix.needsUpdate = true;
  scene.add(...buildings, windows, edgeLights, roofBeacons, facadeBands, rooftops, balconies);
  finalized = true;
  return true;
  };
  const dispose = disposeResources;
  return {
    windows,
    buildNextBatch,
    dispose,
    updateLights(time) {
      cityLightMaterial.userData.updateCityTime(time);
      rotatingRoofLights.forEach(({ rotor, phase, speed }) => {
        rotor.rotation.y = time * speed + phase;
      });
    },
  };
}

function createParks(scene, roadCurve, isMobile) {
  const parkCount = isMobile ? 9 : 13;
  const parkGeometry = new THREE.BoxGeometry(15, 0.12, 24);
  const parkMaterial = new THREE.MeshStandardMaterial({ color: 0x213a31, roughness: 0.96 });
  const parks = new THREE.InstancedMesh(parkGeometry, parkMaterial, parkCount);
  const dummy = new THREE.Object3D();
  const trunkCount = isMobile ? 18 : 32;
  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.16, 0.24, 2.4, 5),
    new THREE.MeshStandardMaterial({ color: 0x403b35, roughness: 0.9 }),
    trunkCount,
  );
  const canopy = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 12, 9),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }),
    trunkCount,
  );
  const roadSide = new THREE.Vector3();
  const parkFractions = Array.from({ length: parkCount }, (_, index) => (index + 1) / (parkCount + 1));
  let treeInstance = 0;

  parkFractions.forEach((fraction, index) => {
    const point = roadCurve.getPointAt(fraction);
    const tangent = roadCurve.getTangentAt(fraction);
    roadSide.set(-tangent.z, 0, tangent.x).normalize();
    const side = point.x >= 0 ? -1 : 1;
    point.addScaledVector(roadSide, 14 * side);
    dummy.position.set(point.x, -2.23, point.z);
    dummy.rotation.y = Math.atan2(tangent.x, tangent.z);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    parks.setMatrixAt(index, dummy.matrix);

    [-5, 0, 5].slice(0, isMobile ? 2 : 3).forEach((along) => {
      if (treeInstance >= trunkCount) return;
      const treeX = point.x + tangent.x * along;
      const treeZ = point.z + tangent.z * along;
      const scale = 0.82 + ((index + treeInstance) % 3) * 0.12;
      dummy.position.set(treeX, -1.0, treeZ);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(treeInstance, dummy.matrix);
      dummy.position.y = 1.25;
      dummy.scale.set(1.75 * scale, 2.05 * scale, 1.75 * scale);
      dummy.updateMatrix();
      canopy.setMatrixAt(treeInstance, dummy.matrix);
      canopy.setColorAt(treeInstance, new THREE.Color([0x173b34, 0x214735, 0x2d553d][treeInstance % 3]));
      treeInstance += 1;
    });
  });
  trunks.count = treeInstance;
  canopy.count = treeInstance;
  parks.instanceMatrix.needsUpdate = true;
  trunks.instanceMatrix.needsUpdate = true;
  canopy.instanceMatrix.needsUpdate = true;
  if (canopy.instanceColor) canopy.instanceColor.needsUpdate = true;
  parks.receiveShadow = true;
  trunks.castShadow = !isMobile;
  canopy.castShadow = !isMobile;
  scene.add(parks, trunks, canopy);
}

function createDrones(scene, isMobile) {
  const drones = [];
  const droneCount = isMobile ? 1 : 3;
  for (let index = 0; index < droneCount; index += 1) {
    const drone = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.16, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x74849b, metalness: 0.5, roughness: 0.3 }),
    );
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 8, 6),
      new THREE.MeshBasicMaterial({ color: index % 2 ? 0x287bff : 0xdc143c }),
    );
    beacon.position.y = 0.15;
    drone.add(body, beacon);
    drone.userData = {
      phase: index * 2.1,
      route: 0.18 + index * (0.62 / Math.max(droneCount - 1, 1)),
      orbit: 17 + index * 8,
      baseY: 12 + index * 2.8,
    };
    scene.add(drone);
    drones.push(drone);
  }
  return drones;
}

function createClouds(scene, isMobile, roadCurve) {
  const clouds = [];
  const geometry = new THREE.SphereGeometry(1, 16, 12);
  const material = new THREE.MeshStandardMaterial({
    color: 0x43536a,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    roughness: 0.98,
    emissive: 0x182439,
    emissiveIntensity: 0.28,
  });
  const count = isMobile ? 5 : 11;
  for (let index = 0; index < count; index += 1) {
    const cloud = new THREE.Group();
    const routePoint = roadCurve.getPointAt(0.04 + (index / (count - 1)) * 0.92);
    const routeTangent = roadCurve.getTangentAt(0.04 + (index / (count - 1)) * 0.92);
    const side = new THREE.Vector3(-routeTangent.z, 0, routeTangent.x).normalize();
    routePoint.addScaledVector(side, (index % 2 ? -1 : 1) * (36 + Math.random() * 24));
    routePoint.z += (Math.random() - 0.5) * 72;
    cloud.position.set(routePoint.x, 42 + Math.random() * 18, routePoint.z);
    for (let puffIndex = 0; puffIndex < 5; puffIndex += 1) {
      const puff = new THREE.Mesh(geometry, material);
      puff.position.set(
        (puffIndex - 2) * 5 + (Math.random() - 0.5) * 2,
        Math.sin(puffIndex * 1.8) * 0.7,
        (Math.random() - 0.5) * 3,
      );
      puff.scale.set(8 + Math.random() * 5, 2.8 + Math.random() * 1.6, 4.5 + Math.random() * 3);
      cloud.add(puff);
    }
    cloud.userData.speed = 0.08 + Math.random() * 0.12;
    scene.add(cloud);
    clouds.push(cloud);
  }
  return clouds;
}

function createParticles(scene, isMobile) {
  const count = isMobile ? 160 : 420;
  const positions = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) {
    positions[index * 3] = (Math.random() - 0.5) * 440;
    positions[index * 3 + 1] = Math.random() * 72 - 4;
    positions[index * 3 + 2] = 45 - Math.random() * 2350;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0x79aaff,
    size: isMobile ? 0.08 : 0.1,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const particles = new THREE.Points(geometry, material);
  scene.add(particles);
  return particles;
}

export default function HeroScene({ onReady, onStageChange, isActive = true }) {
  const canvasRef = useRef(null);
  const onReadyRef = useRef(onReady);
  const onStageChangeRef = useRef(onStageChange);
  const tickerControlRef = useRef(null);
  const isActiveRef = useRef(isActive);
  onReadyRef.current = onReady;
  onStageChangeRef.current = onStageChange;
  isActiveRef.current = isActive;
  const [webglAvailable, setWebglAvailable] = useState(true);
  const [sceneReady, setSceneReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const cityLayer = canvas?.parentElement;
    const root = canvas?.closest(".portfolio-app");
    if (!canvas || !cityLayer || !root) return undefined;

    const isMobile = window.matchMedia("(max-width: 700px)").matches;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: !isMobile,
        powerPreference: "low-power",
      });
    } catch (error) {
      console.warn("The hero city scene is unavailable in this browser.", error);
      setWebglAvailable(false);
      onStageChangeRef.current?.({
        renderer: true,
        scene: true,
        animation: true,
        fallback: true,
      });
      onReadyRef.current?.();
      return undefined;
    }

    renderer.shadowMap.enabled = !isMobile;
    renderer.shadowMap.type = THREE.VSMShadowMap;
    setWebglAvailable(true);
    onStageChangeRef.current?.({ renderer: true });
    const scene = new THREE.Scene();
    const environment = createNightEnvironment();
    scene.environment = environment;
    scene.environmentIntensity = 1.08;
    scene.fog = new THREE.FogExp2(0x0b1426, isMobile ? 0.00017 : 0.00013);
    const camera = new THREE.PerspectiveCamera(isMobile ? 56 : 48, 1, 0.1, 4200);
    camera.up.set(0, 1, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1 : 1.4));
    renderer.setClearColor(0x050914, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const ambient = new THREE.HemisphereLight(0x287bff, 0x050914, 0.82);
    const sun = new THREE.DirectionalLight(0xa9c8ff, 1.35);
    const skyFill = new THREE.DirectionalLight(0x287bff, 0.62);
    const crimsonFill = new THREE.DirectionalLight(0xdc143c, 0.3);
    sun.position.set(-150, 260, 180);
    sun.target.position.set(0, 0, -1150);
    skyFill.position.set(210, 125, -1150);
    crimsonFill.position.set(145, 55, -270);
    crimsonFill.target.position.set(0, 0, -1150);
    sun.castShadow = !isMobile;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -230;
    sun.shadow.camera.right = 230;
    sun.shadow.camera.top = 160;
    sun.shadow.camera.bottom = -160;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 3000;
    sun.shadow.bias = -0.00015;
    sun.shadow.radius = 3;
    sun.shadow.blurSamples = 8;
    sun.shadow.camera.updateProjectionMatrix();
    scene.add(ambient, sun, sun.target, skyFill, crimsonFill, crimsonFill.target);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(600, 2680),
      new THREE.MeshStandardMaterial({
        color: 0x0b1426,
        metalness: 0.02,
        roughness: 0.96,
        emissive: 0x050914,
        emissiveIntensity: 0.08,
      }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -2.35, -1080);
    ground.receiveShadow = !isMobile;
    scene.add(ground);

    createMountainLine(scene, -2500);
    const road = createRoad(scene, isMobile);
    const citySetup = createCity(scene, isMobile, road.intersectionZs);
    let city = null;
    let drones = [];
    let clouds = [];
    let particles = null;
    const reusableColor = new THREE.Color();
    const cameraGoalPosition = new THREE.Vector3();
    const cameraGoalTarget = new THREE.Vector3();
    const currentCameraTarget = new THREE.Vector3();
    const tangentLookTarget = new THREE.Vector3();
    let cameraPath;
    let targetPath;
    let cameraBankGoal = 0;
    let currentCameraBank = 0;
    let journeyHasStarted = false;
    let journeyProgress = 0;
    let journeyStops = [];
    let disposed = false;
    let cityBuilt = false;
    let shadersReady = false;
    let firstFrameRendered = false;
    let pageVisible = document.visibilityState !== "hidden";
    let tickerActive = false;
    let resizeObserver;
    let idleHandle = 0;
    let citySetupFrame = 0;
    let cityBuildFrame = 0;
    let decorationFrame = 0;
    let decorationIndex = 0;
    const decorationTasks = [
      () => createParks(scene, road.curve, isMobile),
      () => createBillboards(scene, road.curve, isMobile),
      () => createDistrictLandmarks(scene),
      () => createWaterfront(scene),
      () => { drones = createDrones(scene, isMobile); },
      () => { clouds = createClouds(scene, isMobile, road.curve); },
      () => { particles = createParticles(scene, isMobile); },
    ];
    const scheduleDecorations = () => {
      if (disposed || idleHandle || decorationFrame || decorationIndex >= decorationTasks.length) return;
      const addNextDecoration = () => {
        idleHandle = 0;
        decorationFrame = 0;
        if (disposed) return;
        decorationTasks[decorationIndex]();
        decorationIndex += 1;
        renderFrame();
        if (decorationIndex < decorationTasks.length) {
          decorationFrame = window.requestAnimationFrame(() => {
            decorationFrame = 0;
            scheduleDecorations();
          });
        }
      };
      if ("requestIdleCallback" in window) {
        idleHandle = window.requestIdleCallback(addNextDecoration, { timeout: 220 });
      } else {
        decorationFrame = window.requestAnimationFrame(addNextDecoration);
      }
    };

    const refreshJourneyStops = () => {
      const maxScroll = Math.max(ScrollTrigger.maxScroll(window), 1);
      const routes = [
        { id: "home", position: [0, 34, 32], target: [0, 26, -130], progress: 0 },
        { id: "about", position: [-8, 24, -145], target: [2, 22, -285] },
        { id: "education", position: [13, 28, -310], target: [5, 24, -455] },
        { id: "skills", position: [10, 25, -470], target: [-2, 24, -615] },
        { id: "work", position: [-7, 31, -635], target: [-17, 26, -770] },
        { id: "process", position: [-17, 25, -770], target: [-16, 24, -875] },
        { id: "photography", position: [-9, 29, -870], target: [2, 25, -1015] },
        { id: "internships", position: [9, 27, -1015], target: [16, 26, -1160] },
        { id: "certifications", position: [-15, 36, -1170], target: [-12, 29, -1315] },
        { id: "achievements", position: [-10, 27, -1325], target: [3, 25, -1460] },
        { id: "workshops", position: [12, 35, -1475], target: [18, 28, -1615] },
        { id: "coding-profiles", position: [15, 27, -1635], target: [4, 25, -1775] },
        { id: "leadership", position: [5, 33, -1790], target: [-12, 27, -1925] },
        { id: "resume", position: [-12, 34, -1940], target: [-5, 29, -2070] },
        { id: "contact", position: [-4, 66, -2080], target: [14, 29, -2225] },
      ].filter((stop) => stop.progress !== undefined || root.querySelector(`#${stop.id}`));
      let previousProgress = -0.0001;
      journeyStops = routes.map((stop) => {
        if (stop.progress !== undefined) return stop;
        const section = root.querySelector(`#${stop.id}`);
        const documentTop = section ? section.getBoundingClientRect().top + window.scrollY : 0;
        const progress = THREE.MathUtils.clamp(Math.max(documentTop / maxScroll, previousProgress + 0.0001), 0, 1);
        previousProgress = progress;
        return { ...stop, progress };
      });
      if (journeyStops.length < 1) {
        journeyStops = [
          { id: "home", position: [0, 34, 32], target: [0, 26, -130], progress: 0 },
        ];
      }
      const horizontalScale = isMobile ? 0.78 : 1;
      const heightScale = isMobile ? 0.88 : 1;
      const cameraPoints = journeyStops.map((stop) => new THREE.Vector3(
        stop.position[0] * horizontalScale,
        stop.position[1] * heightScale,
        stop.position[2],
      ));
      const targetPoints = journeyStops.map((stop) => new THREE.Vector3(
        stop.target[0] * horizontalScale,
        stop.target[1] * heightScale,
        stop.target[2],
      ));
      cameraPath = new THREE.CatmullRomCurve3(cameraPoints, false, "centripetal");
      targetPath = new THREE.CatmullRomCurve3(targetPoints, false, "centripetal");
    };

    const setCameraGoal = (progress) => {
      let segment = journeyStops.length - 2;
      for (let index = 1; index < journeyStops.length; index += 1) {
        if (progress <= journeyStops[index].progress) {
          segment = index - 1;
          break;
        }
      }
      const start = journeyStops[segment];
      const end = journeyStops[segment + 1];
      const span = Math.max(end.progress - start.progress, 0.0001);
      const localProgress = THREE.MathUtils.clamp((progress - start.progress) / span, 0, 1);
      const pathProgress = (segment + localProgress) / (journeyStops.length - 1);
      cameraPath.getPoint(pathProgress, cameraGoalPosition);
      targetPath.getPoint(pathProgress, cameraGoalTarget);
      const tangent = cameraPath.getTangent(pathProgress);
      const orientationBlend = 0.18 * (1 - THREE.MathUtils.smoothstep(pathProgress, 0.88, 1));
      tangentLookTarget.copy(cameraGoalPosition).addScaledVector(tangent, 110);
      cameraGoalTarget.lerp(tangentLookTarget, orientationBlend);
      const tangentBefore = cameraPath.getTangent(Math.max(pathProgress - 0.02, 0));
      const tangentAfter = cameraPath.getTangent(Math.min(pathProgress + 0.02, 1));
      const turn = tangentBefore.x * tangentAfter.z - tangentBefore.z * tangentAfter.x;
      const bankBlend = THREE.MathUtils.smoothstep(progress, 0, 0.01);
      cameraBankGoal = THREE.MathUtils.clamp(turn * 1.4, -0.035, 0.035) * bankBlend;
      if (reducedMotion) {
        camera.position.copy(cameraGoalPosition);
        currentCameraTarget.copy(cameraGoalTarget);
        currentCameraBank = cameraBankGoal;
        camera.up.set(0, 1, 0);
        camera.lookAt(currentCameraTarget);
        if (currentCameraBank !== 0) camera.rotateZ(currentCameraBank);
      }
    };

    const renderFrame = () => {
      if (disposed || !cityBuilt || !shadersReady) return;
      renderer.render(scene, camera);
      if (cityBuilt && !firstFrameRendered) {
        firstFrameRendered = true;
        setSceneReady(true);
        onReadyRef.current?.();
      }
    };

    const buildCityFrame = () => {
      cityBuildFrame = 0;
      if (disposed || !city) return;
      cityBuilt = city.buildNextBatch();
      if (!cityBuilt) {
        cityBuildFrame = window.requestAnimationFrame(buildCityFrame);
        return;
      }
      onStageChangeRef.current?.({ scene: true });
      setTickerActive(isActiveRef.current);
      onStageChangeRef.current?.({ animation: true });
      renderer.compileAsync(scene, camera)
        .then(() => {
          if (disposed) return;
          shadersReady = true;
          renderFrame();
          scheduleDecorations();
        })
        .catch((error) => {
          if (disposed) return;
          console.warn("Smart City shader preparation failed; rendering without precompilation.", error);
          shadersReady = true;
          renderFrame();
          scheduleDecorations();
        });
    };
    const advanceCitySetup = () => {
      citySetupFrame = 0;
      if (disposed) return;
      const step = citySetup.next();
      if (step.done) {
        city = step.value;
        cityBuildFrame = window.requestAnimationFrame(buildCityFrame);
      } else {
        citySetupFrame = window.requestAnimationFrame(advanceCitySetup);
      }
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

    const updateJourney = (trigger) => {
      journeyProgress = isActiveRef.current ? trigger.progress : 0;
      setCameraGoal(journeyProgress);
      if (reducedMotion) renderFrame();
    };

    const animate = (_time, deltaTime = 16.67) => {
      if (disposed || !pageVisible) return;
      const elapsed = performance.now() / 1000;
      const deltaSeconds = Math.min(deltaTime / 1000, 0.05);
      const cameraEase = 1 - Math.exp(-deltaSeconds * 5.2);
      const targetEase = 1 - Math.exp(-deltaSeconds * 6.2);
      setCameraGoal(journeyProgress);
      if (journeyProgress > 0) journeyHasStarted = true;
      if (!journeyHasStarted) {
        camera.position.copy(cameraGoalPosition);
        currentCameraTarget.copy(cameraGoalTarget);
        currentCameraBank = 0;
      } else {
        camera.position.lerp(cameraGoalPosition, cameraEase);
        currentCameraTarget.lerp(cameraGoalTarget, targetEase);
        currentCameraBank += (cameraBankGoal - currentCameraBank) * cameraEase;
      }
      camera.up.set(0, 1, 0);
      camera.lookAt(currentCameraTarget);
      if (currentCameraBank !== 0) camera.rotateZ(currentCameraBank);
      city.updateLights(elapsed);

      for (let index = 0; index < road.cars.count; index += 1) {
        const travel = (elapsed * 0.012 + index / road.cars.count) % 1;
        const progress = index % 2 ? 1 - travel : travel;
        const point = road.curve.getPointAt(progress);
        const tangent = road.curve.getTangentAt(progress);
        const heading = Math.atan2(tangent.x, tangent.z) + (index % 2 ? Math.PI : 0);
        const forwardX = Math.sin(heading);
        const forwardZ = Math.cos(heading);
        road.dummy.position.set(point.x, point.y + 0.32, point.z);
        road.dummy.rotation.set(0, heading, 0);
        road.dummy.scale.set(1, 1, 1);
        road.dummy.updateMatrix();
        road.cars.setMatrixAt(index, road.dummy.matrix);
        road.dummy.position.y += 0.28;
        road.dummy.updateMatrix();
        road.carCabins.setMatrixAt(index, road.dummy.matrix);
        for (let wheel = 0; wheel < 4; wheel += 1) {
          const across = wheel < 2 ? -0.48 : 0.48;
          const length = wheel % 2 ? -0.55 : 0.55;
          const sideX = Math.cos(heading);
          const sideZ = -Math.sin(heading);
          road.dummy.position.set(
            point.x + sideX * across + tangent.x * length,
            point.y + 0.16,
            point.z + sideZ * across + tangent.z * length,
          );
          road.dummy.rotation.set(0, heading, Math.PI / 2);
          road.dummy.updateMatrix();
          road.carWheels.setMatrixAt(index * 4 + wheel, road.dummy.matrix);
        }
        for (let side = 0; side < 2; side += 1) {
          const across = side ? 0.23 : -0.23;
          const sideX = Math.cos(heading);
          const sideZ = -Math.sin(heading);
          road.dummy.position.set(point.x + sideX * across + forwardX * 0.82, point.y + 0.34, point.z + sideZ * across + forwardZ * 0.82);
          road.dummy.updateMatrix();
          road.headlights.setMatrixAt(index * 2 + side, road.dummy.matrix);
          road.dummy.position.set(point.x + sideX * across - forwardX * 0.82, point.y + 0.34, point.z + sideZ * across - forwardZ * 0.82);
          road.dummy.updateMatrix();
          road.tailLights.setMatrixAt(index * 2 + side, road.dummy.matrix);
        }
      }
      road.cars.instanceMatrix.needsUpdate = true;
      road.carCabins.instanceMatrix.needsUpdate = true;
      road.carWheels.instanceMatrix.needsUpdate = true;
      road.headlights.instanceMatrix.needsUpdate = true;
      road.tailLights.instanceMatrix.needsUpdate = true;
      for (let index = 0; index < road.laneMarkers.count; index += 1) {
        const brightness = 0.58 + (Math.sin(elapsed * 1.8 + road.markerPhases[index]) * 0.5 + 0.5) * 0.42;
        reusableColor.copy(road.markerBaseColors[index]).multiplyScalar(brightness);
        road.laneMarkers.setColorAt(index, reusableColor);
      }
      road.laneMarkers.instanceColor.needsUpdate = true;

      drones.forEach((drone) => {
        const { phase, orbit, baseY, route } = drone.userData;
        const point = road.curve.getPointAt(route);
        drone.position.set(
          point.x + Math.sin(elapsed * 0.11 + phase) * orbit,
          baseY + Math.sin(elapsed * 0.45 + phase) * 0.7,
          point.z + Math.cos(elapsed * 0.08 + phase) * 20,
        );
        drone.rotation.y = Math.sin(elapsed * 0.11 + phase) * 0.12;
      });
      clouds.forEach((cloud) => {
        cloud.position.x += cloud.userData.speed * (isMobile ? 0.35 : 1);
        if (cloud.position.x > 210) cloud.position.x = -210;
      });
      if (particles) particles.position.y = Math.sin(elapsed * 0.12) * 0.2;

      renderFrame();
    };

    const setTickerActive = (active) => {
      const shouldRun = active && pageVisible && !reducedMotion && cityBuilt;
      if (shouldRun && !tickerActive) {
        gsap.ticker.add(animate);
        tickerActive = true;
      } else if (!shouldRun && tickerActive) {
        gsap.ticker.remove(animate);
        tickerActive = false;
      }
    };
    tickerControlRef.current = setTickerActive;

    const onVisibilityChange = () => {
      pageVisible = document.visibilityState !== "hidden";
      if (cityBuilt) setTickerActive(pageVisible && isActiveRef.current);
      renderFrame();
    };

    refreshJourneyStops();
    setCameraGoal(0);
    camera.position.copy(cameraGoalPosition);
    currentCameraTarget.copy(cameraGoalTarget);
    camera.up.set(0, 1, 0);
    camera.lookAt(currentCameraTarget);
    const journeyTrigger = ScrollTrigger.create({
      trigger: root,
      start: "top top",
      end: "bottom bottom",
      onUpdate: updateJourney,
      onRefresh: (trigger) => {
        refreshJourneyStops();
        updateJourney(trigger);
      },
    });
    ScrollTrigger.refresh();
    setCameraGoal(journeyProgress);
    if (!reducedMotion) currentCameraTarget.copy(cameraGoalTarget);
    resize();
    if ("ResizeObserver" in window) {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(cityLayer);
    } else {
      window.addEventListener("resize", resize, { passive: true });
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    if (reducedMotion) renderFrame();
    citySetupFrame = window.requestAnimationFrame(advanceCitySetup);

    return () => {
      disposed = true;
      tickerControlRef.current = null;
      if (tickerActive) gsap.ticker.remove(animate);
      if (city && !cityBuilt) city.dispose();
      else if (!city) citySetup.return();
      if (idleHandle && "cancelIdleCallback" in window) window.cancelIdleCallback(idleHandle);
      if (citySetupFrame) window.cancelAnimationFrame(citySetupFrame);
      if (cityBuildFrame) window.cancelAnimationFrame(cityBuildFrame);
      if (decorationFrame) window.cancelAnimationFrame(decorationFrame);
      resizeObserver?.disconnect();
      journeyTrigger.kill();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      const geometries = new Set();
      const uniqueMaterials = new Set();
      const textures = new Set();
      scene.traverse((object) => {
        if (object.geometry) geometries.add(object.geometry);
        if (object.material) {
          const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
          objectMaterials.forEach((material) => {
            if (material.map) textures.add(material.map);
            uniqueMaterials.add(material);
          });
        }
      });
      geometries.forEach((geometry) => geometry.dispose());
      textures.forEach((texture) => texture.dispose());
      uniqueMaterials.forEach((material) => material.dispose());
      environment.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    tickerControlRef.current?.(isActive);
  }, [isActive]);

  return (
    <div className={`hero-city-scene${webglAvailable ? "" : " is-fallback"}`} aria-hidden="true">
      <canvas className="hero-city-canvas" ref={canvasRef} />
      {(!webglAvailable || !sceneReady) && <div className="hero-city-fallback"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>}
    </div>
  );
}
