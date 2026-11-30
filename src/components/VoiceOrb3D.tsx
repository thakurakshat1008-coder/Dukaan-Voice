import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { OrbState } from '../types';

interface VoiceOrb3DProps {
  state: OrbState;
  theme: 'light' | 'dark';
  compact?: boolean;
  onActivate?: () => void;
  audioLevel?: number;
}

const STATE_PALETTES: Record<
  OrbState,
  {
    core: number;
    emissive: number;
    ringA: number;
    ringB: number;
    ringC: number;
    speed: number;
    scale: number;
    haloLight: string;
    haloDark: string;
  }
> = {
  idle: {
    core: 0x059669,
    emissive: 0x047857,
    ringA: 0x1d4ed8,
    ringB: 0xd97706,
    ringC: 0x6d28d9,
    speed: 0.6,
    scale: 1.02,
    haloLight: 'radial-gradient(circle at 50% 48%, rgba(16,185,129,0.22) 0%, rgba(29,78,216,0.12) 42%, rgba(250,249,245,0) 72%)',
    haloDark: 'radial-gradient(circle at 50% 48%, rgba(16,185,129,0.24) 0%, rgba(59,130,246,0.14) 44%, rgba(19,27,36,0) 74%)',
  },
  listening: {
    core: 0x1d4ed8,
    emissive: 0x2563eb,
    ringA: 0x10b981,
    ringB: 0x60a5fa,
    ringC: 0x8b5cf6,
    speed: 1.75,
    scale: 1.12,
    haloLight: 'radial-gradient(circle at 50% 48%, rgba(29,78,216,0.26) 0%, rgba(16,185,129,0.14) 45%, rgba(250,249,245,0) 74%)',
    haloDark: 'radial-gradient(circle at 50% 48%, rgba(59,130,246,0.32) 0%, rgba(16,185,129,0.16) 45%, rgba(19,27,36,0) 74%)',
  },
  processing: {
    core: 0x6d28d9,
    emissive: 0x7c3aed,
    ringA: 0xf59e0b,
    ringB: 0x3b82f6,
    ringC: 0x10b981,
    speed: 2.35,
    scale: 0.98,
    haloLight: 'radial-gradient(circle at 50% 48%, rgba(109,40,217,0.24) 0%, rgba(245,158,11,0.14) 44%, rgba(250,249,245,0) 74%)',
    haloDark: 'radial-gradient(circle at 50% 48%, rgba(139,92,246,0.30) 0%, rgba(245,158,11,0.16) 44%, rgba(19,27,36,0) 74%)',
  },
  speaking: {
    core: 0x047857,
    emissive: 0x10b981,
    ringA: 0xf59e0b,
    ringB: 0x2563eb,
    ringC: 0x7c3aed,
    speed: 1.4,
    scale: 1.09,
    haloLight: 'radial-gradient(circle at 50% 48%, rgba(5,150,105,0.28) 0%, rgba(245,158,11,0.15) 45%, rgba(250,249,245,0) 74%)',
    haloDark: 'radial-gradient(circle at 50% 48%, rgba(16,185,129,0.30) 0%, rgba(245,158,11,0.16) 45%, rgba(19,27,36,0) 74%)',
  },
  success: {
    core: 0x10b981,
    emissive: 0x059669,
    ringA: 0x34d399,
    ringB: 0xfbbf24,
    ringC: 0x2563eb,
    speed: 1.0,
    scale: 1.1,
    haloLight: 'radial-gradient(circle at 50% 48%, rgba(16,185,129,0.30) 0%, rgba(251,191,36,0.15) 44%, rgba(250,249,245,0) 74%)',
    haloDark: 'radial-gradient(circle at 50% 48%, rgba(16,185,129,0.34) 0%, rgba(251,191,36,0.16) 44%, rgba(19,27,36,0) 74%)',
  },
  error: {
    core: 0xdc2626,
    emissive: 0xb91c1c,
    ringA: 0xf97316,
    ringB: 0xf59e0b,
    ringC: 0xef4444,
    speed: 0.9,
    scale: 0.96,
    haloLight: 'radial-gradient(circle at 50% 48%, rgba(220,38,38,0.22) 0%, rgba(245,158,11,0.14) 44%, rgba(250,249,245,0) 74%)',
    haloDark: 'radial-gradient(circle at 50% 48%, rgba(239,68,68,0.28) 0%, rgba(245,158,11,0.16) 44%, rgba(19,27,36,0) 74%)',
  },
};

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _dummyObj = new THREE.Object3D();
const _targetCoreColor = new THREE.Color();
const _targetEmissiveColor = new THREE.Color();
const _targetRingAColor = new THREE.Color();
const _targetRingBColor = new THREE.Color();
const _targetRingCColor = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/** Graceful 2D-canvas 3D-projection fallback ONLY if WebGL context cannot be created */
function mountCanvas2DFallback(
  container: HTMLDivElement,
  stateRef: React.MutableRefObject<OrbState>,
  prefersReducedMotion: boolean,
): () => void {
  const canvas = document.createElement('canvas');
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  container.innerHTML = '';
  container.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  let disposed = false;
  let rafId = 0;
  let t = 0;

  const resize = () => {
    const w = Math.max(container.clientWidth, 220);
    const h = Math.max(container.clientHeight, 220);
    canvas.width = w;
    canvas.height = h;
  };
  resize();

  const draw = () => {
    if (disposed || !ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.25;
    const cfg = STATE_PALETTES[stateRef.current] ?? STATE_PALETTES.idle;

    ctx.clearRect(0, 0, w, h);

    // Orbital rings
    const rings = [
      { rx: r * 1.55, ry: r * 0.62, rot: 0.45 + t * 0.4, color: `#${cfg.ringA.toString(16).padStart(6, '0')}`, lw: 3.5 },
      { rx: r * 1.78, ry: r * 0.78, rot: -0.65 - t * 0.3, color: `#${cfg.ringB.toString(16).padStart(6, '0')}`, lw: 2.5 },
      { rx: r * 1.98, ry: r * 0.55, rot: 1.2 + t * 0.2, color: `#${cfg.ringC.toString(16).padStart(6, '0')}`, lw: 1.8 },
    ];
    for (const ring of rings) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ring.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, ring.rx, ring.ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = ring.color;
      ctx.globalAlpha = 0.82;
      ctx.lineWidth = ring.lw;
      ctx.stroke();
      ctx.restore();
    }

    // Core sphere gradient
    const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.12, cx, cy, r);
    grad.addColorStop(0, '#FEF3C7');
    grad.addColorStop(0.45, `#${cfg.core.toString(16).padStart(6, '0')}`);
    grad.addColorStop(1, `#${cfg.emissive.toString(16).padStart(6, '0')}`);
    ctx.beginPath();
    ctx.arc(cx, cy, r * (1 + Math.sin(t * 2.2) * 0.03), 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.globalAlpha = 1;
    ctx.fill();

    // Orbiting particles
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + t * (i % 2 === 0 ? 0.6 : -0.45);
      const px = cx + Math.cos(a) * r * (1.45 + (i % 3) * 0.25);
      const py = cy + Math.sin(a * 1.2) * r * (0.95 + (i % 2) * 0.3);
      ctx.beginPath();
      ctx.arc(px, py, 2.8, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? '#1D4ED8' : '#D97706';
      ctx.fill();
    }

    if (!prefersReducedMotion) {
      t += 0.025 * cfg.speed;
      rafId = window.setTimeout(draw, 50);
    }
  };
  draw();

  const ro = new ResizeObserver(resize);
  ro.observe(container);
  return () => {
    disposed = true;
    clearTimeout(rafId);
    ro.disconnect();
  };
}

export function VoiceOrb3D({
  state,
  theme,
  compact = false,
  onActivate,
  audioLevel = 0,
}: VoiceOrb3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<OrbState>(state);
  const themeRef = useRef<'light' | 'dark'>(theme);
  const audioLevelRef = useRef<number>(audioLevel);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  stateRef.current = state;
  themeRef.current = theme;
  audioLevelRef.current = audioLevel;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    const isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(container.clientWidth, 240);
    const height = Math.max(container.clientHeight, 240);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.set(0, 0.14, 5.05);
    camera.lookAt(0, 0, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return mountCanvas2DFallback(container, stateRef, prefersReducedMotion);
    }

    renderer.setSize(width, height);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = false;
    renderer.setClearColor(0x000000, 0);

    container.innerHTML = '';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    // Studio environment reflections (mandatory for crisp metallic/glass highlights)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Warm key + cool hemisphere fill + cobalt rim light
    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.4);
    keyLight.position.set(4.5, 5.5, 4.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 1.5);
    rimLight.position.set(-4.5, -2.0, -3.5);
    scene.add(rimLight);

    // Composite 7-part Voice Orb Group
    const orbGroup = new THREE.Group();
    scene.add(orbGroup);

    // Part 1: Faceted primary acoustic core (satin metallic emerald/cobalt)
    const coreGeo = new THREE.IcosahedronGeometry(0.88, 2);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: STATE_PALETTES.idle.core,
      emissive: STATE_PALETTES.idle.emissive,
      emissiveIntensity: 0.4,
      roughness: 0.22,
      metalness: 0.42,
      clearcoat: 0.9,
      clearcoatRoughness: 0.14,
      flatShading: true,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    orbGroup.add(coreMesh);

    // Part 2: Inner radiant golden nucleus
    const nucleusGeo = new THREE.OctahedronGeometry(0.54, 1);
    const nucleusMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.7,
      roughness: 0.15,
      metalness: 0.8,
    });
    const nucleusMesh = new THREE.Mesh(nucleusGeo, nucleusMat);
    orbGroup.add(nucleusMesh);

    // Part 3: Outer translucent crystalline glass shell
    const shellGeo = new THREE.SphereGeometry(1.12, 28, 20);
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      roughness: 0.08,
      metalness: 0.08,
      transparent: true,
      opacity: isSoftwareGl ? 0.24 : 0.3,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      depthWrite: false,
    });
    const shellMesh = new THREE.Mesh(shellGeo, shellMat);
    shellMesh.renderOrder = 3;
    orbGroup.add(shellMesh);

    // Part 4: Primary cobalt brushed-metal orbital ring
    const ringAGeo = new THREE.TorusGeometry(1.36, 0.052, 16, 72);
    const ringAMat = new THREE.MeshStandardMaterial({
      color: STATE_PALETTES.idle.ringA,
      roughness: 0.2,
      metalness: 0.85,
    });
    const ringAMesh = new THREE.Mesh(ringAGeo, ringAMat);
    ringAMesh.rotation.set(Math.PI * 0.34, Math.PI * 0.14, 0);
    orbGroup.add(ringAMesh);

    // Part 5: Secondary golden harmonic ring
    const ringBGeo = new THREE.TorusGeometry(1.6, 0.036, 14, 72);
    const ringBMat = new THREE.MeshStandardMaterial({
      color: STATE_PALETTES.idle.ringB,
      roughness: 0.28,
      metalness: 0.9,
    });
    const ringBMesh = new THREE.Mesh(ringBGeo, ringBMat);
    ringBMesh.rotation.set(-Math.PI * 0.28, Math.PI * 0.42, Math.PI * 0.15);
    orbGroup.add(ringBMesh);

    // Part 6: Outer violet translucent acoustic filament ring
    const ringCGeo = new THREE.TorusGeometry(1.82, 0.022, 12, 72);
    const ringCMat = new THREE.MeshStandardMaterial({
      color: STATE_PALETTES.idle.ringC,
      roughness: 0.42,
      metalness: 0.45,
      transparent: true,
      opacity: 0.8,
    });
    const ringCMesh = new THREE.Mesh(ringCGeo, ringCMat);
    ringCMesh.rotation.set(Math.PI * 0.48, -Math.PI * 0.25, 0);
    orbGroup.add(ringCMesh);

    // Part 7: Instanced orbiting acoustic particles (56 harmonic facets)
    const particleCount = 56;
    const particleGeo = new THREE.OctahedronGeometry(0.056, 0);
    const particleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.22,
      metalness: 0.65,
    });
    const particleMesh = new THREE.InstancedMesh(
      particleGeo,
      particleMat,
      particleCount,
    );
    particleMesh.frustumCulled = false;

    const particleMeta: Array<{
      radius: number;
      theta: number;
      phi: number;
      speed: number;
      scale: number;
    }> = [];
    const paletteHex = [0x059669, 0x1d4ed8, 0xd97706, 0x6d28d9, 0xe11d48];
    const tmpColor = new THREE.Color();

    for (let i = 0; i < particleCount; i++) {
      const radius = 1.42 + (i % 7) * 0.095;
      const theta = (i / particleCount) * Math.PI * 2;
      const phi = Math.acos(1 - (2 * (i + 0.5)) / particleCount);
      const speed = (0.3 + (i % 5) * 0.11) * (i % 2 === 0 ? 1 : -1);
      const scale = 0.72 + (i % 4) * 0.22;
      particleMeta.push({ radius, theta, phi, speed, scale });
      tmpColor.setHex(paletteHex[i % paletteHex.length]);
      particleMesh.setColorAt(i, tmpColor);
    }
    if (particleMesh.instanceColor) {
      particleMesh.instanceColor.needsUpdate = true;
    }
    orbGroup.add(particleMesh);

    // Grounded soft contact shadow disc beneath the floating orb
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sCtx = shadowCanvas.getContext('2d');
    if (sCtx) {
      const grad = sCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
      grad.addColorStop(0, 'rgba(15, 23, 42, 0.28)');
      grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.08)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 128, 128);
    }
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    shadowTex.colorSpace = THREE.SRGBColorSpace;
    const shadowGeo = new THREE.PlaneGeometry(2.8, 2.8);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -1.78;
    scene.add(shadowPlane);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let currentScale = 1.02;
    let currentSpeed = 0.6;

    const updateScene = (dt: number) => {
      const cfg = STATE_PALETTES[stateRef.current] ?? STATE_PALETTES.idle;
      const isDark = themeRef.current === 'dark';
      const level = Math.min(1, Math.max(0, audioLevelRef.current));

      currentSpeed = THREE.MathUtils.damp(
        currentSpeed,
        cfg.speed + level * 1.1,
        4.5,
        dt,
      );
      const breathe =
        stateRef.current === 'listening' || stateRef.current === 'speaking'
          ? Math.sin(elapsed * 5.2) * (0.045 + level * 0.05)
          : Math.sin(elapsed * 1.8) * 0.025;
      currentScale = THREE.MathUtils.damp(
        currentScale,
        cfg.scale + breathe,
        5.5,
        dt,
      );

      elapsed += dt * currentSpeed;

      // Color damping
      _targetCoreColor.setHex(cfg.core);
      _targetEmissiveColor.setHex(cfg.emissive);
      _targetRingAColor.setHex(cfg.ringA);
      _targetRingBColor.setHex(cfg.ringB);
      _targetRingCColor.setHex(cfg.ringC);

      const colorLambda = Math.min(1, dt * 4.5);
      coreMat.color.lerp(_targetCoreColor, colorLambda);
      coreMat.emissive.lerp(_targetEmissiveColor, colorLambda);
      coreMat.emissiveIntensity = THREE.MathUtils.damp(
        coreMat.emissiveIntensity,
        isDark ? 0.58 : 0.36,
        4,
        dt,
      );
      ringAMat.color.lerp(_targetRingAColor, colorLambda);
      ringBMat.color.lerp(_targetRingBColor, colorLambda);
      ringCMat.color.lerp(_targetRingCColor, colorLambda);

      shadowMat.opacity = isDark ? 0.25 : 0.65;

      // Floating motion + mouse parallax
      const floatY = prefersReducedMotion ? 0 : Math.sin(elapsed * 1.35) * 0.08;
      orbGroup.position.y = THREE.MathUtils.damp(orbGroup.position.y, floatY, 6, dt);
      orbGroup.rotation.y = THREE.MathUtils.damp(
        orbGroup.rotation.y,
        pointerRef.current.x * 0.35,
        4,
        dt,
      );
      orbGroup.rotation.x = THREE.MathUtils.damp(
        orbGroup.rotation.x,
        pointerRef.current.y * 0.25,
        4,
        dt,
      );

      coreMesh.scale.setScalar(currentScale);
      shellMesh.scale.setScalar(currentScale * 1.02);

      if (!prefersReducedMotion) {
        coreMesh.rotation.y += dt * 0.48 * currentSpeed;
        coreMesh.rotation.x += dt * 0.24 * currentSpeed;

        nucleusMesh.rotation.y -= dt * 0.95 * currentSpeed;
        nucleusMesh.rotation.z += dt * 0.62 * currentSpeed;

        ringAMesh.rotation.z += dt * 0.68 * currentSpeed;
        ringAMesh.rotation.x = Math.PI * 0.34 + Math.sin(elapsed * 0.9) * 0.18;

        ringBMesh.rotation.y -= dt * 0.58 * currentSpeed;
        ringBMesh.rotation.x = -Math.PI * 0.28 + Math.cos(elapsed * 0.7) * 0.2;

        ringCMesh.rotation.z -= dt * 0.4 * currentSpeed;
        ringCMesh.rotation.y += dt * 0.26 * currentSpeed;
      }

      // Update instanced acoustic particles
      const expandFactor =
        stateRef.current === 'listening'
          ? 1.12
          : stateRef.current === 'processing'
            ? 0.92
            : 1.0;

      for (let i = 0; i < particleCount; i++) {
        const p = particleMeta[i];
        const angle = p.theta + elapsed * p.speed;
        const r =
          p.radius *
          expandFactor *
          (1 + Math.sin(elapsed * 2.2 + i) * (prefersReducedMotion ? 0 : 0.04));
        const sinPhi = Math.sin(p.phi);
        _dummyObj.position.set(
          r * sinPhi * Math.cos(angle),
          r * Math.cos(p.phi) + Math.sin(elapsed * 1.5 + i) * 0.05,
          r * sinPhi * Math.sin(angle),
        );
        _dummyObj.rotation.set(angle, angle * 0.7, 0);
        _dummyObj.scale.setScalar(p.scale);
        _dummyObj.updateMatrix();
        particleMesh.setMatrixAt(i, _dummyObj.matrix);
      }
      particleMesh.instanceMatrix.needsUpdate = true;
    };

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 85);
          }
        };
        frameId = window.setTimeout(poll, 8);
      } else {
        frameId = window.setTimeout(cb, 95);
      }
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      updateScene(dt);
      renderer.render(scene, camera);

      if (prefersReducedMotion) {
        frameId = window.setTimeout(tick, 350);
      } else if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      pointerRef.current.x = THREE.MathUtils.clamp(nx, -1, 1);
      pointerRef.current.y = THREE.MathUtils.clamp(ny, -1, 1);
    };

    const handlePointerLeave = () => {
      pointerRef.current.x = 0;
      pointerRef.current.y = 0;
    };

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 180);
        const h = Math.max(entry.contentRect.height, 180);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        renderer.render(scene, camera);
      }
    });

    resizeObserver.observe(container);
    container.addEventListener('pointermove', handlePointerMove, { passive: true });
    container.addEventListener('pointerleave', handlePointerLeave);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerleave', handlePointerLeave);

      coreGeo.dispose();
      coreMat.dispose();
      nucleusGeo.dispose();
      nucleusMat.dispose();
      shellGeo.dispose();
      shellMat.dispose();
      ringAGeo.dispose();
      ringAMat.dispose();
      ringBGeo.dispose();
      ringBMat.dispose();
      ringCGeo.dispose();
      ringCMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, []);

  const palette = STATE_PALETTES[state] ?? STATE_PALETTES.idle;

  return (
    <div
      className={`relative flex flex-col items-center justify-center select-none rounded-2xl overflow-hidden ${
        compact ? 'h-[240px] sm:h-[270px]' : 'h-[290px] sm:h-[340px]'
      } w-full`}
      style={{
        backgroundImage: theme === 'dark' ? palette.haloDark : palette.haloLight,
      }}
      data-testid="voice-orb-container"
      data-orb-state={state}
    >
      <div
        ref={mountRef}
        data-testid="voice-orb-canvas"
        className="w-full h-full cursor-pointer"
        onClick={onActivate}
        role="presentation"
      />
      <button
        type="button"
        onClick={onActivate}
        aria-label={
          state === 'listening'
            ? 'Stop listening'
            : 'Activate voice assistant microphone'
        }
        className="sr-only focus:not-sr-only focus:absolute focus:bottom-3 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-emerald-700 focus:text-white focus:text-xs focus:font-medium"
      >
        {state === 'listening' ? 'Stop listening' : 'Speak now'}
      </button>
    </div>
  );
}
