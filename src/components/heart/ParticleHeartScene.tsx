"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import {
  particleFragmentShader,
  particleVertexShader,
} from "./shaders";
import {
  generateHeartTargets,
  generateParticleSeeds,
  generateScatterTargets,
  generateSphereTargets,
  generateTextTargets,
} from "./particleTargets";
import { createMultilingualGroup } from "./multilingualSprites";
import {
  createEmojiSphereGroup,
  LOVE_EMOJI_ENTRIES,
  type LoveEmojiSelection,
} from "./emojiSphere";
import type { ExperienceStage } from "./types";

interface ParticleHeartSceneProps {
  stage: ExperienceStage;
  pulseKey: number;
  onCanvasReady?: () => void;
  onEmojiSelect?: (selection: LoveEmojiSelection) => void;
}

interface StageBuffers {
  heart: Float32Array;
  iLoveYou: Float32Array;
  scatter: Float32Array;
  heartFinale: Float32Array;
  sphere: Float32Array;
}

interface DeviceProfile {
  isMobile: boolean;
  isLowEnd: boolean;
  particleCount: number;
  maxDpr: number;
  pointScale: number;
  maxPointSize: number;
  reducedMotion: boolean;
}

function getDeviceProfile(width: number, height: number): DeviceProfile {
  const minDim = Math.min(width, height);
  const isMobile = minDim < 768;
  const isTablet = minDim >= 768 && minDim < 1024;
  const cores =
    typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 4 : 4;
  const mem =
    typeof navigator !== "undefined"
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4
      : 4;
  const reducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const isLowEnd = isMobile && (cores <= 4 || mem <= 4);

  if (isLowEnd) {
    return {
      isMobile: true,
      isLowEnd: true,
      particleCount: 3800,
      maxDpr: 1.25,
      pointScale: 1.38,
      maxPointSize: 30,
      reducedMotion,
    };
  }

  if (isMobile) {
    return {
      isMobile: true,
      isLowEnd: false,
      particleCount: 5600,
      maxDpr: 1.5,
      pointScale: 1.22,
      maxPointSize: 34,
      reducedMotion,
    };
  }

  if (isTablet) {
    return {
      isMobile: false,
      isLowEnd: false,
      particleCount: 7200,
      maxDpr: 1.5,
      pointScale: 1.12,
      maxPointSize: 36,
      reducedMotion,
    };
  }

  return {
    isMobile: false,
    isLowEnd: false,
    particleCount: 9500,
    maxDpr: 1.75,
    pointScale: 1.05,
    maxPointSize: 38,
    reducedMotion,
  };
}

function getBufferForStage(
  stage: ExperienceStage,
  buffers: StageBuffers
): Float32Array {
  switch (stage) {
    case "heart":
      return buffers.heart;
    case "i-love-you":
      return buffers.iLoveYou;
    case "multilingual-scatter":
      return buffers.scatter;
    case "heart-finale":
      return buffers.heartFinale;
    case "continued":
      return buffers.sphere;
  }
}

export default function ParticleHeartScene({
  stage,
  pulseKey,
  onCanvasReady,
  onEmojiSelect,
}: ParticleHeartSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<ExperienceStage>(stage);
  const onEmojiSelectRef = useRef(onEmojiSelect);
  const transitionTriggerRef = useRef<((next: ExperienceStage) => void) | null>(
    null
  );
  const shockwaveTriggerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    onEmojiSelectRef.current = onEmojiSelect;
  }, [onEmojiSelect]);

  useEffect(() => {
    const prev = stageRef.current;
    stageRef.current = stage;
    if (prev !== stage && transitionTriggerRef.current) {
      transitionTriggerRef.current(stage);
    }
  }, [stage]);

  useEffect(() => {
    if (pulseKey > 0 && shockwaveTriggerRef.current) {
      shockwaveTriggerRef.current();
    }
  }, [pulseKey]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialWidth = container.clientWidth || window.innerWidth;
    const initialHeight = container.clientHeight || window.innerHeight;
    let profile = getDeviceProfile(initialWidth, initialHeight);
    const particleCount = profile.particleCount;

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: profile.isLowEnd ? "low-power" : "high-performance",
      alpha: false,
      stencil: false,
      depth: false,
    });

    const getClampedDpr = (maxDpr: number) =>
      Math.min(window.devicePixelRatio || 1, maxDpr);

    let adaptiveDprCap = profile.maxDpr;
    let pixelRatio = getClampedDpr(adaptiveDprCap);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(initialWidth, initialHeight);
    renderer.setClearColor(0x2c1843, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "none";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x2c1843);

    const fov = 48;
    const camera = new THREE.PerspectiveCamera(
      fov,
      initialWidth / initialHeight,
      0.1,
      100
    );

    const computeFraming = (w: number, h: number) => {
      const aspect = Math.max(0.35, w / Math.max(1, h));
      const minDim = Math.min(w, h);
      const compact = minDim < 768;
      const narrow = w < 640;
      const shortLandscape = h < 520 && w > h;
      const vFovRad = THREE.MathUtils.degToRad(fov);
      const tanHalfV = Math.tan(vFovRad / 2);
      const tanHalfH = tanHalfV * aspect;

      const desiredW = narrow ? 6.5 : 8.2;
      const desiredH = shortLandscape ? 7.6 : compact ? 7.2 : 6.6;
      const zW = desiredW / 2 / tanHalfH;
      const zH = desiredH / 2 / tanHalfV;
      const camZ = Math.max(10.5, zW, zH);

      const visibleHeight = 2 * camZ * tanHalfV;
      const visibleWidth = visibleHeight * aspect;
      const sphereRadius = shortLandscape
        ? 1.9
        : narrow
        ? 2.02
        : compact
        ? 2.2
        : 2.45;
      return {
        camZ,
        visibleWidth,
        visibleHeight,
        compact,
        narrow,
        sphereRadius,
      };
    };

    let framing = computeFraming(initialWidth, initialHeight);
    camera.position.set(0, 0, framing.camZ);
    camera.lookAt(0, 0, 0);

    const buildTargets = (f: ReturnType<typeof computeFraming>): StageBuffers => {
      const heartScale = f.narrow ? 0.92 : f.compact ? 0.98 : 1.08;
      const heart = generateHeartTargets(particleCount, heartScale);
      const heartFinale = generateHeartTargets(particleCount, heartScale);
      const textLines = f.narrow ? ["I LOVE", "YOU"] : ["I LOVE YOU"];
      const iLoveYou = generateTextTargets(
        textLines,
        particleCount,
        f.visibleWidth * (f.narrow ? 0.84 : 0.72),
        f.visibleHeight * (f.narrow ? 0.34 : 0.36),
        profile.isLowEnd
      );
      const scatter = generateScatterTargets(
        particleCount,
        f.visibleWidth * 0.62,
        f.visibleHeight * 0.56,
        7.5
      );
      const sphere = generateSphereTargets(particleCount, f.sphereRadius);
      return { heart, iLoveYou, scatter, heartFinale, sphere };
    };

    let buffers = buildTargets(framing);

    const geometry = new THREE.BufferGeometry();
    const initialBuffer = new Float32Array(
      getBufferForStage(stageRef.current, buffers)
    );
    const targetBuffer = new Float32Array(initialBuffer);
    const seeds = generateParticleSeeds(particleCount);

    const posAttr = new THREE.BufferAttribute(initialBuffer, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const toAttr = new THREE.BufferAttribute(targetBuffer, 3);
    toAttr.setUsage(THREE.DynamicDrawUsage);

    geometry.setAttribute("position", posAttr);
    geometry.setAttribute("aPosTo", toAttr);
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 3));

    const uniforms = {
      uTime: { value: 0 },
      uMorph: { value: 1 },
      uBeat: { value: 0 },
      uSwirl: { value: 1.6 },
      uPointer: { value: new THREE.Vector3(0, 0, 0) },
      uPointerActive: { value: 0 },
      uPointerSpeed: { value: 0 },
      uShockwave: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uPointScale: { value: profile.pointScale },
      uMaxPointSize: { value: profile.maxPointSize },
      uScatterMode: {
        value: stageRef.current === "multilingual-scatter" ? 1 : 0,
      },
    };

    const material = new THREE.ShaderMaterial({
      vertexShader: particleVertexShader,
      fragmentShader: particleFragmentShader,
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;

    const worldGroup = new THREE.Group();
    const spinGroup = new THREE.Group();
    spinGroup.add(points);
    worldGroup.add(spinGroup);
    scene.add(worldGroup);

    const multiCloud = createMultilingualGroup(
      framing.visibleWidth,
      framing.visibleHeight,
      framing.narrow,
      profile.isLowEnd
    );
    worldGroup.add(multiCloud.group);

    const emojiSphere = createEmojiSphereGroup(
      framing.sphereRadius * 1.14,
      framing.compact,
      profile.isLowEnd
    );
    spinGroup.add(emojiSphere.group);

    // Pre-compile WebGL shaders before first animation frame to prevent transition hitches
    renderer.compile(scene, camera);

    let morphProgress = 1;
    let morphDuration = 1.8;
    let isMorphing = false;
    let cameraSpinActive = false;
    let cameraSpinProgress = 0;
    const cameraSpinDuration = 2.8;
    let shockwaveProgress = 0;
    let shockwaveActive = false;

    // Emoji sphere interaction state
    let emojiVisibility = stageRef.current === "continued" ? 1 : 0;
    let selectedEmojiId: number | null = null;
    let selectedPop = 0;
    let isDraggingSphere = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let lastDragX = 0;
    let lastDragY = 0;
    let dragDistance = 0;
    let sphereVelY = 0;
    let sphereVelX = 0;

    // Real-time GPU performance watchdog for automatic DPR downscaling on strained devices
    let perfSampleCount = 0;
    let slowFrameCount = 0;
    let hasDownscaledDpr = false;

    const pointerNdc = new THREE.Vector2(0, 0);
    const clickNdc = new THREE.Vector2(0, 0);
    const prevPointerWorld = new THREE.Vector3(0, 0, 0);
    const raycaster = new THREE.Raycaster();
    const focalPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const rayHit = new THREE.Vector3();
    const projVec = new THREE.Vector3();

    let pointerInside = false;
    let pointerActiveSmoothed = 0;
    let pointerSpeedSmoothed = 0;
    let tiltX = 0;
    let tiltY = 0;

    transitionTriggerRef.current = (nextStage: ExperienceStage) => {
      const curFrom = posAttr.array as Float32Array;
      const curTo = toAttr.array as Float32Array;

      const ease =
        morphProgress *
        morphProgress *
        morphProgress *
        (morphProgress * (morphProgress * 6 - 15) + 10);
      for (let i = 0; i < curFrom.length; i++) {
        curFrom[i] = curFrom[i] + (curTo[i] - curFrom[i]) * ease;
      }

      const nextBuf = getBufferForStage(nextStage, buffers);
      curTo.set(nextBuf);

      posAttr.needsUpdate = true;
      toAttr.needsUpdate = true;

      morphProgress = 0;
      isMorphing = true;

      if (nextStage === "i-love-you") {
        morphDuration = 1.85;
        uniforms.uSwirl.value = 1.85;
      } else if (nextStage === "multilingual-scatter") {
        morphDuration = 1.9;
        uniforms.uSwirl.value = 2.4;
      } else if (nextStage === "heart-finale") {
        morphDuration = 2.65;
        uniforms.uSwirl.value = 2.95;
        cameraSpinActive = true;
        cameraSpinProgress = 0;
      } else if (nextStage === "continued") {
        morphDuration = 2.05;
        uniforms.uSwirl.value = 2.6;
        cameraSpinActive = false;
      } else {
        morphDuration = 1.6;
        uniforms.uSwirl.value = 1.5;
      }
    };

    shockwaveTriggerRef.current = () => {
      shockwaveActive = true;
      shockwaveProgress = 0;
    };

    const pickEmojiAtClient = (clientX: number, clientY: number): number | null => {
      if (stageRef.current !== "continued" || emojiVisibility < 0.25) {
        return null;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;

      clickNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      clickNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

      camera.updateMatrixWorld();
      spinGroup.updateMatrixWorld(true);
      raycaster.setFromCamera(clickNdc, camera);

      const hits = raycaster.intersectObjects(emojiSphere.sprites, false);
      if (hits.length > 0) {
        const idx = hits[0].object.userData?.emojiIndex;
        if (typeof idx === "number") return idx;
      }

      // Fallback screen-space proximity check for comfortable mobile taps
      let bestIdx: number | null = null;
      let bestDistSq = 44 * 44;
      let bestZ = Infinity;

      for (let i = 0; i < emojiSphere.items.length; i++) {
        const sprite = emojiSphere.items[i].sprite;
        sprite.getWorldPosition(projVec);
        projVec.project(camera);
        const sx = ((projVec.x + 1) * 0.5) * rect.width + rect.left;
        const sy = ((-projVec.y + 1) * 0.5) * rect.height + rect.top;
        const dx = sx - clientX;
        const dy = sy - clientY;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq && projVec.z < bestZ) {
          bestDistSq = dSq;
          bestZ = projVec.z;
          bestIdx = i;
        }
      }

      return bestIdx;
    };

    const updatePointerFromEvent = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      pointerInside = true;
    };

    const handlePointerMove = (e: PointerEvent) => {
      updatePointerFromEvent(e.clientX, e.clientY);

      if (isDraggingSphere && stageRef.current === "continued") {
        const dx = e.clientX - lastDragX;
        const dy = e.clientY - lastDragY;
        dragDistance += Math.abs(dx) + Math.abs(dy);
        lastDragX = e.clientX;
        lastDragY = e.clientY;

        spinGroup.rotation.y += dx * 0.008;
        spinGroup.rotation.x = THREE.MathUtils.clamp(
          spinGroup.rotation.x + dy * 0.006,
          -0.9,
          0.9
        );
        sphereVelY = dx * 0.008;
        sphereVelX = dy * 0.006;
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      updatePointerFromEvent(e.clientX, e.clientY);
    };

    const handlePointerDown = (e: PointerEvent) => {
      updatePointerFromEvent(e.clientX, e.clientY);
      if (stageRef.current === "continued" && e.target === domEl) {
        isDraggingSphere = true;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        lastDragX = e.clientX;
        lastDragY = e.clientY;
        dragDistance = 0;
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (stageRef.current === "continued" && isDraggingSphere) {
        const totalMove =
          dragDistance +
          Math.abs(e.clientX - dragStartX) +
          Math.abs(e.clientY - dragStartY);
        isDraggingSphere = false;

        if (totalMove < 14) {
          const hitIndex = pickEmojiAtClient(e.clientX, e.clientY);
          if (hitIndex !== null) {
            const entry = LOVE_EMOJI_ENTRIES[hitIndex];
            selectedEmojiId = hitIndex;
            selectedPop = 1.0;
            shockwaveActive = true;
            shockwaveProgress = 0;
            onEmojiSelectRef.current?.({
              id: hitIndex,
              emoji: entry.emoji,
              message: entry.message,
            });
          }
        }
      } else {
        isDraggingSphere = false;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        updatePointerFromEvent(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const handlePointerLeave = () => {
      pointerInside = false;
      isDraggingSphere = false;
    };

    const domEl = renderer.domElement;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(rafId);
    };
    const handleContextRestored = () => {
      lastTime = performance.now();
      if (!isPaused) {
        rafId = requestAnimationFrame(animate);
      }
    };

    domEl.addEventListener("webglcontextlost", handleContextLost, false);
    domEl.addEventListener("webglcontextrestored", handleContextRestored, false);
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    window.addEventListener("pointerdown", handlePointerDown, { passive: true });
    window.addEventListener("pointerup", handlePointerUp, { passive: true });
    window.addEventListener("pointercancel", handlePointerLeave, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    document.addEventListener("mouseleave", handlePointerLeave, { passive: true });
    window.addEventListener("blur", handlePointerLeave, { passive: true });

    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      if (w === 0 || h === 0) return;

      profile = getDeviceProfile(w, h);
      camera.aspect = w / h;
      framing = computeFraming(w, h);
      camera.updateProjectionMatrix();

      adaptiveDprCap = hasDownscaledDpr ? 1.0 : profile.maxDpr;
      pixelRatio = getClampedDpr(adaptiveDprCap);
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(w, h);
      uniforms.uPixelRatio.value = pixelRatio;
      uniforms.uPointScale.value = profile.pointScale;
      uniforms.uMaxPointSize.value = profile.maxPointSize;

      buffers = buildTargets(framing);
      multiCloud.reposition(
        framing.visibleWidth,
        framing.visibleHeight,
        framing.narrow
      );
      emojiSphere.setRadius(framing.sphereRadius * 1.14, framing.compact);

      const targetBuf = getBufferForStage(stageRef.current, buffers);
      (toAttr.array as Float32Array).set(targetBuf);
      toAttr.needsUpdate = true;
      if (!isMorphing) {
        (posAttr.array as Float32Array).set(targetBuf);
        posAttr.needsUpdate = true;
      }
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let multiVisibility = stageRef.current === "multilingual-scatter" ? 1 : 0;
    let isPaused = typeof document !== "undefined" && document.hidden;

    onCanvasReady?.();

    const animate = (now: number) => {
      if (isPaused) return;
      rafId = requestAnimationFrame(animate);
      const rawDt = (now - lastTime) / 1000;
      const dt = Math.min(rawDt, 0.05);
      lastTime = now;
      elapsed += dt;

      // Adaptive resolution watchdog: automatically lower DPR if GPU is strained
      if (!hasDownscaledDpr && pixelRatio > 1.05) {
        perfSampleCount++;
        if (rawDt > 0.03) {
          slowFrameCount++;
        }
        if (perfSampleCount >= 32) {
          if (slowFrameCount >= 18) {
            hasDownscaledDpr = true;
            adaptiveDprCap = 1.0;
            pixelRatio = 1.0;
            renderer.setPixelRatio(1.0);
            uniforms.uPixelRatio.value = 1.0;
          }
          perfSampleCount = 0;
          slowFrameCount = 0;
        }
      }

      uniforms.uTime.value = elapsed;

      if (isMorphing) {
        morphProgress = Math.min(1, morphProgress + dt / morphDuration);
        uniforms.uMorph.value = morphProgress;
        if (morphProgress >= 1) {
          isMorphing = false;
        }
      }

      const targetScatter =
        stageRef.current === "multilingual-scatter" ? 1.0 : 0.0;
      uniforms.uScatterMode.value +=
        (targetScatter - uniforms.uScatterMode.value) * Math.min(1, dt * 3.5);

      const isHeartStage =
        stageRef.current === "heart" || stageRef.current === "heart-finale";
      const beatWave =
        Math.pow(Math.max(0, Math.sin(elapsed * 2.5)), 6) * 0.85 +
        Math.pow(Math.max(0, Math.sin(elapsed * 2.5 - 0.45)), 8) * 0.45;
      const targetBeat = isHeartStage ? beatWave : 0;
      uniforms.uBeat.value +=
        (targetBeat - uniforms.uBeat.value) * Math.min(1, dt * 8.0);

      if (shockwaveActive) {
        shockwaveProgress += dt / 1.15;
        if (shockwaveProgress >= 1) {
          shockwaveProgress = 0;
          shockwaveActive = false;
        }
        uniforms.uShockwave.value = shockwaveProgress;
      } else {
        uniforms.uShockwave.value = 0;
      }

      let orbitAzimuth = 0;
      let orbitElevation = 0;
      if (cameraSpinActive) {
        cameraSpinProgress = Math.min(
          1,
          cameraSpinProgress + dt / cameraSpinDuration
        );
        const t = cameraSpinProgress;
        const easeOrbit =
          t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        orbitAzimuth = easeOrbit * Math.PI * 2;
        orbitElevation = Math.sin(easeOrbit * Math.PI) * 0.34;
        if (cameraSpinProgress >= 1) {
          cameraSpinActive = false;
        }
      } else if (
        stageRef.current === "heart" ||
        stageRef.current === "heart-finale"
      ) {
        const swayAmp = profile.reducedMotion ? 0.06 : 0.14;
        orbitAzimuth = Math.sin(elapsed * 0.42) * swayAmp;
        orbitElevation = Math.cos(elapsed * 0.35) * 0.05;
      }

      const radius = framing.camZ;
      camera.position.x =
        Math.sin(orbitAzimuth) * Math.cos(orbitElevation) * radius;
      camera.position.y = Math.sin(orbitElevation) * radius;
      camera.position.z =
        Math.cos(orbitAzimuth) * Math.cos(orbitElevation) * radius;
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();

      if (pointerInside) {
        focalPlane.normal.copy(camera.position).normalize();
        raycaster.setFromCamera(pointerNdc, camera);
        if (raycaster.ray.intersectPlane(focalPlane, rayHit)) {
          worldGroup.updateMatrixWorld();
          worldGroup.worldToLocal(rayHit);
          const distMoved = rayHit.distanceTo(prevPointerWorld);
          const instantSpeed = Math.min(
            2.5,
            (distMoved / Math.max(dt, 0.008)) * 0.12
          );
          pointerSpeedSmoothed +=
            (instantSpeed - pointerSpeedSmoothed) * Math.min(1, dt * 10);
          uniforms.uPointer.value.lerp(rayHit, Math.min(1, dt * 18));
          prevPointerWorld.copy(rayHit);
        }
      } else {
        pointerSpeedSmoothed *= Math.max(0, 1 - dt * 5);
      }

      const targetActive = pointerInside ? 1 : 0;
      pointerActiveSmoothed +=
        (targetActive - pointerActiveSmoothed) * Math.min(1, dt * 8);
      uniforms.uPointerActive.value = pointerActiveSmoothed;
      uniforms.uPointerSpeed.value = pointerSpeedSmoothed;

      const targetTiltY = pointerInside ? pointerNdc.x * 0.42 : 0;
      const targetTiltX = pointerInside ? -pointerNdc.y * 0.32 : 0;
      tiltX += (targetTiltX - tiltX) * Math.min(1, dt * 5.5);
      tiltY += (targetTiltY - tiltY) * Math.min(1, dt * 5.5);
      worldGroup.rotation.x = tiltX;
      worldGroup.rotation.y = tiltY;

      // Smoothly spin the 3D sphere + emoji constellation in "continued" stage
      const isSphereStage = stageRef.current === "continued";
      if (isSphereStage) {
        if (!isDraggingSphere) {
          const autoSpinSpeed = profile.reducedMotion ? 0.12 : 0.28;
          spinGroup.rotation.y += dt * autoSpinSpeed + sphereVelY;
          spinGroup.rotation.x = THREE.MathUtils.clamp(
            spinGroup.rotation.x + sphereVelX,
            -0.9,
            0.9
          );
          sphereVelY *= Math.pow(0.08, dt);
          sphereVelX *= Math.pow(0.08, dt);
        }
      } else {
        spinGroup.rotation.x *= Math.max(0, 1 - dt * 4);
        spinGroup.rotation.y *= Math.max(0, 1 - dt * 4);
      }

      const emojiRate = isSphereStage ? 1.4 : 2.6;
      emojiVisibility +=
        ((isSphereStage ? 1 : 0) - emojiVisibility) * Math.min(1, dt * emojiRate);
      if (selectedPop > 0) {
        selectedPop = Math.max(0, selectedPop - dt * 1.6);
      }
      emojiSphere.updateVisuals(
        emojiVisibility,
        elapsed,
        selectedEmojiId,
        selectedPop,
        camera.position
      );

      const showMulti = stageRef.current === "multilingual-scatter" ? 1 : 0;
      const multiRate = showMulti ? 1.15 : 2.1;
      multiVisibility +=
        (showMulti - multiVisibility) * Math.min(1, dt * multiRate);

      if (multiVisibility > 0.005) {
        multiCloud.group.visible = true;
        for (let i = 0; i < multiCloud.items.length; i++) {
          const item = multiCloud.items[i];
          const localVis = THREE.MathUtils.clamp(
            (multiVisibility - item.delay * 0.4) / 0.6,
            0,
            1
          );
          item.material.opacity = localVis * 0.94;
          const popScale = 0.78 + 0.22 * localVis;
          item.sprite.scale.set(
            item.baseScale.x * popScale,
            item.baseScale.y * popScale,
            1
          );
          const driftX = Math.sin(elapsed * item.speed + item.phase) * 0.14;
          const driftY =
            Math.cos(elapsed * item.speed * 0.85 + item.phase) * 0.12;
          const parallaxX = pointerInside
            ? pointerNdc.x * (item.basePos.z * 0.11)
            : 0;
          const parallaxY = pointerInside
            ? pointerNdc.y * (item.basePos.z * 0.11)
            : 0;
          item.sprite.position.set(
            item.basePos.x + driftX + parallaxX,
            item.basePos.y + driftY + parallaxY,
            item.basePos.z
          );
        }
      } else {
        multiCloud.group.visible = false;
      }

      renderer.render(scene, camera);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        isPaused = true;
        cancelAnimationFrame(rafId);
      } else {
        isPaused = false;
        lastTime = performance.now();
        rafId = requestAnimationFrame(animate);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    if (!isPaused) {
      rafId = requestAnimationFrame(animate);
    }

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      resizeObserver.disconnect();
      domEl.removeEventListener("webglcontextlost", handleContextLost);
      domEl.removeEventListener("webglcontextrestored", handleContextRestored);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerLeave);
      window.removeEventListener("touchmove", handleTouchMove);
      document.removeEventListener("mouseleave", handlePointerLeave);
      window.removeEventListener("blur", handlePointerLeave);
      geometry.dispose();
      material.dispose();
      multiCloud.dispose();
      emojiSphere.dispose();
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, [onCanvasReady]);

  return (
    <div
      ref={containerRef}
      className={`fixed inset-0 h-[100dvh] w-full overflow-hidden bg-[#2C1843] ${
        stage === "continued" ? "cursor-grab active:cursor-grabbing" : ""
      }`}
      aria-label="Interactive 3D glowing gold and amber particle canvas"
    />
  );
}
