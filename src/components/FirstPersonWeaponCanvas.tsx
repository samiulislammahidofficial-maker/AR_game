import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { tacticalAudio } from '../game/audio';
import {
  buildAllWeaponRigs,
  createWeaponMaterialLibrary,
  type WeaponRig,
} from '../game/weaponModels';
import {
  createWeaponPhysicsState,
  RELOAD_DURATION_SEC,
  startReloadSequence,
  startWeaponSwap,
  stepWeaponPhysics,
  triggerRecoilImpulse,
  type MotionInput,
} from '../game/weaponPhysics';
import type { WeaponId } from '../types/game';

interface FirstPersonWeaponCanvasProps {
  activeWeaponId: WeaponId;
  scoped: boolean;
  fireSeq: number;
  reloadSeq: number;
  visible: boolean;
  knockedDown?: boolean;
  motionRef: React.MutableRefObject<MotionInput>;
  onReloadComplete: () => void;
  onHudTransform?: (xPx: number, yPx: number) => void;
}

interface ShellCasing {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
      : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
  } catch {
    return true;
  }
}

function createMuzzleFlashGroup(): {
  group: THREE.Group;
  materials: THREE.MeshBasicMaterial[];
  dispose: () => void;
} {
  const group = new THREE.Group();
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255, 255, 240, 1)');
    g.addColorStop(0.28, 'rgba(255, 210, 80, 0.95)');
    g.addColorStop(0.65, 'rgba(255, 115, 20, 0.45)');
    g.addColorStop(1, 'rgba(255, 60, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    // Crisp 4-point star flare spikes
    ctx.fillStyle = 'rgba(255, 248, 210, 0.85)';
    ctx.beginPath();
    ctx.moveTo(size / 2, 4);
    ctx.lineTo(size / 2 + 7, size / 2 - 7);
    ctx.lineTo(size - 4, size / 2);
    ctx.lineTo(size / 2 + 7, size / 2 + 7);
    ctx.lineTo(size / 2, size - 4);
    ctx.lineTo(size / 2 - 7, size / 2 + 7);
    ctx.lineTo(4, size / 2);
    ctx.lineTo(size / 2 - 7, size / 2 - 7);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const matA = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const planeGeo = new THREE.PlaneGeometry(0.22, 0.22);
  const p1 = new THREE.Mesh(planeGeo, matA);
  const p2 = new THREE.Mesh(planeGeo, matA);
  p2.rotation.y = Math.PI / 2;
  const p3 = new THREE.Mesh(planeGeo, matA);
  p3.rotation.x = Math.PI / 2;
  group.add(p1, p2, p3);
  group.visible = false;

  return {
    group,
    materials: [matA],
    dispose: () => {
      planeGeo.dispose();
      tex.dispose();
      matA.dispose();
    },
  };
}

/**
 * Transparent Three.js First-Person 3D Weapon Viewmodel Overlay.
 * Layered directly above camera `<video>` and below HUD controls (`z-[12]`, `pointer-events: none`).
 * Mounts WebGLRenderer once in an isolated ref so HUD React state changes never recreate the context.
 */
export const FirstPersonWeaponCanvas: React.FC<FirstPersonWeaponCanvasProps> = ({
  activeWeaponId,
  scoped,
  fireSeq,
  reloadSeq,
  visible,
  knockedDown = false,
  motionRef,
  onReloadComplete,
  onHudTransform,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  // Store reactive props in refs so the single WebGL lifecycle never tears down
  const desiredWeaponRef = useRef<WeaponId>(activeWeaponId);
  const scopedRef = useRef<boolean>(scoped);
  const visibleRef = useRef<boolean>(visible);
  const knockedDownRef = useRef<boolean>(knockedDown);
  const fireSeqRef = useRef<number>(fireSeq);
  const reloadSeqRef = useRef<number>(reloadSeq);
  const onReloadCompleteRef = useRef(onReloadComplete);
  const onHudTransformRef = useRef(onHudTransform);

  desiredWeaponRef.current = activeWeaponId;
  scopedRef.current = scoped;
  visibleRef.current = visible;
  knockedDownRef.current = knockedDown;
  fireSeqRef.current = fireSeq;
  reloadSeqRef.current = reloadSeq;
  onReloadCompleteRef.current = onReloadComplete;
  onHudTransformRef.current = onHudTransform;

  useEffect(() => {
    const container = wrapperRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = false;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    const domEl = renderer.domElement;
    domEl.dataset.testid = 'weapon-3d-canvas';
    domEl.style.width = '100%';
    domEl.style.height = '100%';
    domEl.style.display = 'block';
    container.appendChild(domEl);

    // Scene + Procedural Environment Reflections (metallic/anodized steel sheen)
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const initW = container.clientWidth || window.innerWidth;
    const initH = container.clientHeight || window.innerHeight;
    const initAspect = Math.max(1, initW) / Math.max(1, initH);
    const camera = new THREE.PerspectiveCamera(
      initAspect < 0.85 ? 66 : 52,
      initAspect,
      0.04,
      12,
    );
    camera.position.set(0, 0, 0);

    // Three-point warm/cool tactical rig lighting
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.35);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.2);
    keyLight.position.set(1.6, 2.4, 1.8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.95);
    rimLight.position.set(-2.0, 1.1, -1.2);
    scene.add(rimLight);

    // Dynamic muzzle flash PointLight that briefly illuminates gun metal on fire
    const muzzleLight = new THREE.PointLight(0xffb347, 0, 2.6, 1.8);
    scene.add(muzzleLight);

    const maxAniso = isSoftwareGl ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const mats = createWeaponMaterialLibrary(maxAniso);
    const rigs = buildAllWeaponRigs(mats);

    const viewmodelAnchor = new THREE.Group();
    scene.add(viewmodelAnchor);

    let displayedWeaponId: WeaponId = desiredWeaponRef.current;
    let pendingWeaponId: WeaponId = desiredWeaponRef.current;

    (Object.keys(rigs) as WeaponId[]).forEach((id) => {
      const rig = rigs[id];
      rig.root.visible = id === displayedWeaponId;
      viewmodelAnchor.add(rig.root);
    });

    // 3D Muzzle Flash Star attached dynamically to barrel tip
    const muzzleFlash = createMuzzleFlashGroup();
    scene.add(muzzleFlash.group);

    // Pooled 3D Spinning Brass Shell Casings (10 casings, zero per-shot allocations)
    const shellGeo = new THREE.CylinderGeometry(0.0042, 0.0044, 0.022, 8);
    const shellPool: ShellCasing[] = [];
    for (let i = 0; i < 10; i++) {
      const mesh = new THREE.Mesh(shellGeo, mats.brass);
      mesh.visible = false;
      scene.add(mesh);
      shellPool.push({
        mesh,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
      });
    }
    let nextShellIdx = 0;

    // Pre-allocated scratch vectors (zero GC inside render loop)
    const scratchWorldPos = new THREE.Vector3();
    const scratchRight = new THREE.Vector3();
    const scratchUp = new THREE.Vector3();

    const physics = createWeaponPhysicsState();
    let handledFireSeq = fireSeqRef.current;
    let handledReloadSeq = reloadSeqRef.current;
    let lastAttrWeapon = '';
    let lastAttrAds = '';
    let lastAttrReload = '';

    const spawnShellCasing = (rig: WeaponRig) => {
      const casing = shellPool[nextShellIdx];
      nextShellIdx = (nextShellIdx + 1) % shellPool.length;
      rig.root.updateWorldMatrix(true, false);
      scratchWorldPos.copy(rig.ejectLocalPos).applyMatrix4(rig.root.matrixWorld);
      casing.mesh.position.copy(scratchWorldPos);
      casing.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      casing.mesh.visible = true;

      // Eject briskly to the right and slightly upward with lively tumble
      scratchRight.set(1, 0, 0).applyQuaternion(rig.root.quaternion);
      scratchUp.set(0, 1, 0).applyQuaternion(rig.root.quaternion);
      casing.vel
        .copy(scratchRight)
        .multiplyScalar(1.35 + Math.random() * 0.45)
        .addScaledVector(scratchUp, 0.72 + Math.random() * 0.35);
      casing.vel.z += 0.25 + Math.random() * 0.25;
      casing.rotVel.set(14 + Math.random() * 10, 18 + Math.random() * 12, 12 + Math.random() * 8);
      casing.life = 0.75;
    };

    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const nextAspect = Math.max(1, w) / Math.max(1, h);
      camera.aspect = nextAspect;
      camera.fov = nextAspect < 0.85 ? 66 : 52;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      if (visibleRef.current && !contextLost) {
        renderer.render(scene, camera);
      }
    };
    window.addEventListener('resize', handleResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(container);

    let disposed = false;
    let contextLost = false;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const handleContextRestored = () => {
      contextLost = false;
    };
    domEl.addEventListener('webglcontextlost', handleContextLost);
    domEl.addEventListener('webglcontextrestored', handleContextRestored);

    // Software-WebGL fence pacing (prevents headless Chromium SwiftShader backlog)
    const rawGl = isSoftwareGl ? (renderer.getContext() as WebGL2RenderingContext) : null;
    const canFence = Boolean(rawGl && typeof rawGl.fenceSync === 'function');
    let rafId = 0;
    let timerId = 0;

    const afterDraw = (next: () => void) => {
      if (disposed) return;
      if (!isSoftwareGl) {
        rafId = window.requestAnimationFrame(next);
        return;
      }
      if (canFence && rawGl) {
        const sync = rawGl.fenceSync(rawGl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        rawGl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) rawGl.deleteSync(sync);
            return;
          }
          if (sync && rawGl.clientWaitSync(sync, 0, 0) === rawGl.TIMEOUT_EXPIRED) {
            timerId = window.setTimeout(poll, 16);
          } else {
            if (sync) rawGl.deleteSync(sync);
            timerId = window.setTimeout(next, 64);
          }
        };
        poll();
      } else {
        timerId = window.setTimeout(next, 80);
      }
    };

    let lastTime = performance.now();

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;

      if (!visibleRef.current || contextLost) {
        afterDraw(tick);
        return;
      }

      // 1. Detect Weapon Switch
      if (desiredWeaponRef.current !== pendingWeaponId) {
        pendingWeaponId = desiredWeaponRef.current;
        startWeaponSwap(physics);
        tacticalAudio.playWeaponSwap();
      }

      // 2. Detect Fire Impulse
      if (fireSeqRef.current !== handledFireSeq) {
        handledFireSeq = fireSeqRef.current;
        const activeRig = rigs[displayedWeaponId];
        triggerRecoilImpulse(physics, activeRig.recoilStrength);
        spawnShellCasing(activeRig);
      }

      // 3. Detect 4-Stage Reload Trigger
      if (reloadSeqRef.current !== handledReloadSeq) {
        handledReloadSeq = reloadSeqRef.current;
        startReloadSequence(physics, RELOAD_DURATION_SEC);
      }

      // 4. Advance Pure Kinematics
      const out = stepWeaponPhysics(
        physics,
        motionRef.current,
        scopedRef.current && !knockedDownRef.current,
        dt,
      );

      // Handle exact-frame choreography events
      if (out.events.swapModelNow) {
        rigs[displayedWeaponId].root.visible = false;
        displayedWeaponId = pendingWeaponId;
        rigs[displayedWeaponId].root.visible = true;
      }
      if (out.events.playMagRelease) tacticalAudio.playMagRelease();
      if (out.events.playMagInsert) tacticalAudio.playMagInsert();
      if (out.events.playBoltRack) tacticalAudio.playBoltRack();
      if (out.events.reloadFinished) onReloadCompleteRef.current();

      // 5. Apply Pose to Active 3D Weapon Rig
      const rig = rigs[displayedWeaponId];
      const ads = out.adsProgress;

      // Mobile portrait aspect-ratio framing so weapon sits prominently above bottom HUD & clear of FIRE column
      const isNarrow = camera.aspect < 0.85;
      const hipX = isNarrow ? rig.hipPos.x * 0.28 : rig.hipPos.x;
      const hipY = isNarrow ? rig.hipPos.y * 0.68 : rig.hipPos.y;
      const hipZ = isNarrow ? rig.hipPos.z - 0.04 : rig.hipPos.z;
      const knockedDropY = knockedDownRef.current ? -0.18 : 0;
      const knockedTiltZ = knockedDownRef.current ? 0.35 : 0;

      const baseX = THREE.MathUtils.lerp(hipX, rig.adsPos.x, ads);
      const baseY = THREE.MathUtils.lerp(hipY, rig.adsPos.y, ads) + knockedDropY;
      const baseZ = THREE.MathUtils.lerp(hipZ, rig.adsPos.z, ads);

      rig.root.position.set(baseX + out.posX, baseY + out.posY, baseZ + out.posZ);
      rig.root.rotation.set(
        THREE.MathUtils.lerp(rig.hipRot.x, rig.adsRot.x, ads) + out.rotX,
        THREE.MathUtils.lerp(rig.hipRot.y, rig.adsRot.y, ads) + out.rotY,
        THREE.MathUtils.lerp(rig.hipRot.z, rig.adsRot.z, ads) + out.rotZ + knockedTiltZ,
      );

      // Reciprocating Slide / Bolt Assembly
      rig.boltOrSlide.position.set(
        rig.boltBasePos.x,
        rig.boltBasePos.y,
        rig.boltBasePos.z + out.slideOffset * rig.boltTravelZ,
      );

      // Detachable Magazine (4-Stage Reload Animation)
      rig.magazine.visible = out.magVisible;
      rig.magazine.position.set(
        rig.magazineBasePos.x + out.magOffsetX,
        rig.magazineBasePos.y + out.magOffsetY,
        rig.magazineBasePos.z + out.magOffsetZ,
      );
      rig.magazine.rotation.x =
        (rig.id === 'pistol' ? 0.22 : 0) + out.magRotX;

      // Left tactical gloved hand tracking magazine & bolt
      rig.leftHand.position.set(
        rig.leftHandBasePos.x,
        rig.leftHandBasePos.y + out.leftHandOffsetY,
        rig.leftHandBasePos.z + out.leftHandOffsetZ,
      );

      // 6. 3D Muzzle Flash Star + Dynamic PointLight illuminating gun body
      if (out.muzzleFlashAlpha > 0.02) {
        rig.root.updateWorldMatrix(true, false);
        scratchWorldPos.copy(rig.muzzleLocalPos).applyMatrix4(rig.root.matrixWorld);
        muzzleFlash.group.visible = true;
        muzzleFlash.group.position.copy(scratchWorldPos);
        const s = 0.75 + out.muzzleFlashAlpha * 0.65;
        muzzleFlash.group.scale.set(s, s, s);
        muzzleFlash.group.rotation.z = (now * 0.03) % (Math.PI * 2);
        muzzleFlash.materials[0].opacity = out.muzzleFlashAlpha;

        muzzleLight.position.copy(scratchWorldPos);
        muzzleLight.intensity = out.muzzleFlashAlpha * 8.5;
      } else {
        muzzleFlash.group.visible = false;
        muzzleLight.intensity = 0;
      }

      // 7. Step Spinning 3D Brass Shell Casings
      for (let i = 0; i < shellPool.length; i++) {
        const c = shellPool[i];
        if (c.life <= 0) continue;
        c.life -= dt;
        if (c.life <= 0) {
          c.mesh.visible = false;
          continue;
        }
        c.vel.y -= 5.8 * dt;
        c.mesh.position.addScaledVector(c.vel, dt);
        c.mesh.rotation.x += c.rotVel.x * dt;
        c.mesh.rotation.y += c.rotVel.y * dt;
        c.mesh.rotation.z += c.rotVel.z * dt;
      }

      // 8. Drive Subtle HUD 3D Parallax + 50ms Fire Micro-Shake via direct DOM transform
      if (onHudTransformRef.current) {
        onHudTransformRef.current(
          out.hudParallaxX + out.hudShakeX,
          out.hudParallaxY + out.hudShakeY,
        );
      }

      // Expose clean semantic attributes only when values change (zero layout thrash)
      const nextAdsAttr = ads > 0.5 ? 'true' : 'false';
      if (displayedWeaponId !== lastAttrWeapon) {
        lastAttrWeapon = displayedWeaponId;
        container.dataset.weapon = displayedWeaponId;
      }
      if (nextAdsAttr !== lastAttrAds) {
        lastAttrAds = nextAdsAttr;
        container.dataset.ads = nextAdsAttr;
      }
      if (out.reloadStage !== lastAttrReload) {
        lastAttrReload = out.reloadStage;
        container.dataset.reloadStage = out.reloadStage;
      }

      renderer.render(scene, camera);
      afterDraw(tick);
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      domEl.removeEventListener('webglcontextlost', handleContextLost);
      domEl.removeEventListener('webglcontextrestored', handleContextRestored);

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.geometry) {
          obj.geometry.dispose();
        }
      });
      shellGeo.dispose();
      muzzleFlash.dispose();
      mats.dispose();
      envTarget.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, [motionRef]);

  return (
    <div
      ref={wrapperRef}
      data-testid="weapon-3d-overlay"
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-[12] transition-opacity duration-150 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );
};
