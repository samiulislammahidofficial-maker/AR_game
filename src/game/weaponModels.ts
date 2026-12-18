import * as THREE from 'three';
import type { WeaponId } from '../types/game';

export interface WeaponRig {
  id: WeaponId;
  root: THREE.Group;
  proceduralRoot: THREE.Group;
  customGlbSlot: THREE.Group;
  magazine: THREE.Group;
  magazineBasePos: THREE.Vector3;
  boltOrSlide: THREE.Group;
  boltBasePos: THREE.Vector3;
  boltTravelZ: number;
  leftHand: THREE.Group;
  leftHandBasePos: THREE.Vector3;
  muzzleLocalPos: THREE.Vector3;
  ejectLocalPos: THREE.Vector3;
  hipPos: THREE.Vector3;
  hipRot: THREE.Euler;
  adsPos: THREE.Vector3;
  adsRot: THREE.Euler;
  recoilStrength: number;
}

export interface WeaponMaterialLibrary {
  gunmetalSteel: THREE.MeshStandardMaterial;
  anodizedMetal: THREE.MeshStandardMaterial;
  mattePolymer: THREE.MeshStandardMaterial;
  fdePolymer: THREE.MeshStandardMaterial;
  brushedSteel: THREE.MeshStandardMaterial;
  darkRecess: THREE.MeshStandardMaterial;
  gloveFabric: THREE.MeshStandardMaterial;
  gloveKnuckle: THREE.MeshStandardMaterial;
  sleeveFabric: THREE.MeshStandardMaterial;
  opticGlass: THREE.MeshPhysicalMaterial;
  redDot: THREE.MeshBasicMaterial;
  tritiumGreen: THREE.MeshBasicMaterial;
  brass: THREE.MeshStandardMaterial;
  woodFinish: THREE.MeshStandardMaterial;
  awmOlive: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/** Deterministic fast PRNG for crisp procedural PBR grain textures. */
function makeSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generate procedural 2D canvas bump & roughness textures for realistic gunmetal steel,
 * stippled/knurled tactical polymer, and ripstop tactical sleeve fabric.
 */
function createProceduralSurfaceTextures(
  kind: 'gunmetal' | 'polymer' | 'fabric',
  maxAnisotropy: number,
): { bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const rand = makeSeededRand(kind === 'gunmetal' ? 416 : kind === 'polymer' ? 920 : 777);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  if (bCtx && rCtx) {
    if (kind === 'gunmetal') {
      // Horizontal brushed gunmetal steel micro-grain + subtle worn-edge sheen streaks
      bCtx.fillStyle = '#808080';
      bCtx.fillRect(0, 0, size, size);
      rCtx.fillStyle = '#929292';
      rCtx.fillRect(0, 0, size, size);

      for (let y = 0; y < size; y++) {
        const streak = Math.floor(114 + Math.sin(y * 0.9) * 10 + (rand() - 0.5) * 28);
        bCtx.fillStyle = `rgb(${streak},${streak},${streak})`;
        bCtx.fillRect(0, y, size, 1);

        // Subtle oil/roughness variation across brushed lines
        const rough = Math.floor(125 + (rand() - 0.5) * 42);
        rCtx.fillStyle = `rgb(${rough},${rough},${rough})`;
        rCtx.fillRect(0, y, size, 1);
      }

      // Fine worn-edge micro-scratches (lower roughness = brighter metallic edge glints)
      for (let i = 0; i < 42; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const len = 12 + rand() * 38;
        bCtx.fillStyle = 'rgba(215,215,215,0.22)';
        bCtx.fillRect(x, y, len, 1);
        rCtx.fillStyle = 'rgba(72,72,72,0.45)';
        rCtx.fillRect(x, y, len, 1.5);
      }
    } else if (kind === 'polymer') {
      // Fine stippled / diamond-knurled matte polymer grip pattern
      bCtx.fillStyle = '#6e6e6e';
      bCtx.fillRect(0, 0, size, size);
      rCtx.fillStyle = '#d8d8d8';
      rCtx.fillRect(0, 0, size, size);

      const cell = 4;
      for (let y = 0; y < size; y += cell) {
        const shift = ((y / cell) % 2) * (cell / 2);
        for (let x = 0; x < size; x += cell) {
          const v = 132 + Math.floor(rand() * 78);
          bCtx.fillStyle = `rgb(${v},${v},${v})`;
          bCtx.fillRect((x + shift) % size, y, 2, 2);

          const rv = 195 + Math.floor(rand() * 48);
          rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
          rCtx.fillRect((x + shift) % size, y, 2, 2);
        }
      }
    } else {
      // Matte tactical ripstop fabric weave for sleeves & gloves
      bCtx.fillStyle = '#7c7c7c';
      bCtx.fillRect(0, 0, size, size);
      rCtx.fillStyle = '#e6e6e6';
      rCtx.fillRect(0, 0, size, size);

      for (let y = 0; y < size; y += 3) {
        const shade = 112 + Math.floor(rand() * 24);
        bCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
        bCtx.fillRect(0, y, size, 1);
      }
      for (let x = 0; x < size; x += 3) {
        const shade = 128 + Math.floor(rand() * 24);
        bCtx.fillStyle = `rgba(${shade},${shade},${shade},0.65)`;
        bCtx.fillRect(x, 0, 1, size);
      }
      // Subtle ripstop reinforcement grid every 16px
      bCtx.fillStyle = 'rgba(190,190,190,0.28)';
      for (let k = 0; k < size; k += 16) {
        bCtx.fillRect(0, k, size, 1);
        bCtx.fillRect(k, 0, 1, size);
      }
    }
  }

  const configure = (canvas: HTMLCanvasElement, repeat: number) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.anisotropy = Math.max(1, maxAnisotropy);
    tex.needsUpdate = true;
    return tex;
  };

  const rep = kind === 'polymer' ? 4 : 3;
  return {
    bumpMap: configure(bumpCanvas, rep),
    roughnessMap: configure(roughCanvas, rep),
  };
}

export function createWeaponMaterialLibrary(
  maxAnisotropy: number,
  isSoftwareGl: boolean = false,
): WeaponMaterialLibrary {
  const metalTex = createProceduralSurfaceTextures('gunmetal', maxAnisotropy);
  const polymerTex = createProceduralSurfaceTextures('polymer', maxAnisotropy);
  const fabricTex = createProceduralSurfaceTextures('fabric', maxAnisotropy);

  // Gunmetal Steel (Barrel, Receiver, Slide): dark charcoal #1e2226, metalness 0.85, roughness 0.35
  const gunmetalSteel = new THREE.MeshStandardMaterial({
    color: 0x1e2226,
    metalness: 0.85,
    roughness: 0.35,
    bumpMap: metalTex.bumpMap,
    bumpScale: 0.0028,
    roughnessMap: metalTex.roughnessMap,
    envMapIntensity: 1.35,
  });

  // Slightly lighter anodized tactical alloy for upper receiver / rail contrast & worn edge catchlights
  const anodizedMetal = new THREE.MeshStandardMaterial({
    color: 0x2a3037,
    metalness: 0.86,
    roughness: 0.32,
    bumpMap: metalTex.bumpMap,
    bumpScale: 0.0024,
    roughnessMap: metalTex.roughnessMap,
    envMapIntensity: 1.4,
  });

  // Matte Polymer (Grip, Stock, Handguard): deep matte black #141618, metalness 0.1, roughness 0.85
  const mattePolymer = new THREE.MeshStandardMaterial({
    color: 0x141618,
    metalness: 0.1,
    roughness: 0.85,
    bumpMap: polymerTex.bumpMap,
    bumpScale: 0.0045,
    roughnessMap: polymerTex.roughnessMap,
    envMapIntensity: 0.85,
  });

  // Flat Dark Earth tactical polymer accent (rail covers, mag baseplates, pistol grip panels)
  const fdePolymer = new THREE.MeshStandardMaterial({
    color: 0x5c5041,
    metalness: 0.1,
    roughness: 0.82,
    bumpMap: polymerTex.bumpMap,
    bumpScale: 0.0038,
    roughnessMap: polymerTex.roughnessMap,
    envMapIntensity: 0.8,
  });

  // Brushed stainless steel (exposed P92 barrel tip, M416 bolt carrier)
  const brushedSteel = new THREE.MeshStandardMaterial({
    color: 0xa6b0bc,
    metalness: 0.94,
    roughness: 0.22,
    bumpMap: metalTex.bumpMap,
    bumpScale: 0.0018,
    roughnessMap: metalTex.roughnessMap,
    envMapIntensity: 1.5,
  });

  // Deep shadow recess (ejection port interior, handguard vents, barrel bore)
  const darkRecess = new THREE.MeshStandardMaterial({
    color: 0x090b0d,
    metalness: 0.2,
    roughness: 0.92,
  });

  const gloveFabric = new THREE.MeshStandardMaterial({
    color: 0x1e2228,
    metalness: 0.05,
    roughness: 0.9,
    bumpMap: fabricTex.bumpMap,
    bumpScale: 0.0042,
    roughnessMap: fabricTex.roughnessMap,
  });

  const gloveKnuckle = new THREE.MeshStandardMaterial({
    color: 0x111418,
    metalness: 0.32,
    roughness: 0.42,
    bumpMap: polymerTex.bumpMap,
    bumpScale: 0.0022,
    envMapIntensity: 1.2,
  });

  const sleeveFabric = new THREE.MeshStandardMaterial({
    color: 0x2a312c,
    metalness: 0.04,
    roughness: 0.92,
    bumpMap: fabricTex.bumpMap,
    bumpScale: 0.005,
    roughnessMap: fabricTex.roughnessMap,
  });

  // Tinted transparent MeshPhysicalMaterial optic glass (safe transmission guard on SwiftShader)
  const opticGlass = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    metalness: 0.04,
    roughness: 0.05,
    transmission: isSoftwareGl ? 0 : 0.6,
    ior: 1.5,
    thickness: 0.08,
    transparent: true,
    opacity: isSoftwareGl ? 0.34 : 0.95,
    reflectivity: 0.9,
    envMapIntensity: 1.6,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const redDot = new THREE.MeshBasicMaterial({
    color: 0xff2424,
  });

  const tritiumGreen = new THREE.MeshBasicMaterial({
    color: 0x4ade80,
  });

  const brass = new THREE.MeshStandardMaterial({
    color: 0xd9ad49,
    metalness: 0.94,
    roughness: 0.2,
    envMapIntensity: 1.4,
  });

  const woodFinish = new THREE.MeshStandardMaterial({
    color: 0x693a20,
    metalness: 0.06,
    roughness: 0.64,
    bumpMap: metalTex.bumpMap,
    bumpScale: 0.004,
  });

  const awmOlive = new THREE.MeshStandardMaterial({
    color: 0x3b4935,
    metalness: 0.12,
    roughness: 0.78,
    bumpMap: polymerTex.bumpMap,
    bumpScale: 0.0035,
  });

  const allMaterials: THREE.Material[] = [
    gunmetalSteel,
    anodizedMetal,
    mattePolymer,
    fdePolymer,
    brushedSteel,
    darkRecess,
    gloveFabric,
    gloveKnuckle,
    sleeveFabric,
    opticGlass,
    redDot,
    tritiumGreen,
    brass,
    woodFinish,
    awmOlive,
  ];

  const allTextures: THREE.Texture[] = [
    metalTex.bumpMap,
    metalTex.roughnessMap,
    polymerTex.bumpMap,
    polymerTex.roughnessMap,
    fabricTex.bumpMap,
    fabricTex.roughnessMap,
  ];

  return {
    gunmetalSteel,
    anodizedMetal,
    mattePolymer,
    fdePolymer,
    brushedSteel,
    darkRecess,
    gloveFabric,
    gloveKnuckle,
    sleeveFabric,
    opticGlass,
    redDot,
    tritiumGreen,
    brass,
    woodFinish,
    awmOlive,
    dispose: () => {
      for (const t of allTextures) t.dispose();
      for (const m of allMaterials) m.dispose();
    },
  };
}

/**
 * Extrude a 2D side-profile shape `(zCoord, yCoord)` symmetrically across the X axis with bevels.
 * Coordinate mapping after `rotateY(-Math.PI / 2)`:
 *   shape.x -> world +Z (rearward toward camera; negative shape.x points forward toward muzzle)
 *   shape.y -> world +Y (upward)
 *   extrude depth -> centered along world X (`[-widthX/2, +widthX/2]`)
 */
function extrudeSideProfile(
  points: ReadonlyArray<readonly [number, number]>,
  widthX: number,
  bevelSize: number = 0.003,
  bevelThickness: number = 0.003,
  bevelSegments: number = 2,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const innerDepth = Math.max(0.002, widthX - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: bevelSize > 0 && bevelThickness > 0,
    bevelSize,
    bevelThickness,
    bevelSegments,
    curveSegments: 8,
  });
  geo.translate(0, 0, -innerDepth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Extrude a 2D cross-section `(xCoord, yCoord)` along the Z axis between `zStart` and `zEnd`.
 */
function extrudeCrossSectionZ(
  points: ReadonlyArray<readonly [number, number]>,
  lengthZ: number,
  bevelSize: number = 0.0025,
  bevelThickness: number = 0.0025,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const innerDepth = Math.max(0.002, lengthZ - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: bevelSize > 0 && bevelThickness > 0,
    bevelSize,
    bevelThickness,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -innerDepth / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Build segmented Picatinny rail teeth along the Z axis on top or side faces. */
function addPicatinnyRail(
  parent: THREE.Group,
  x: number,
  y: number,
  zStart: number,
  zEnd: number,
  count: number,
  width: number,
  mat: THREE.Material,
  orientation: 'top' | 'left' | 'right' = 'top',
): void {
  const length = Math.abs(zEnd - zStart);
  const railGroup = new THREE.Group();
  railGroup.position.set(x, y, (zStart + zEnd) / 2);
  if (orientation === 'left') railGroup.rotation.z = Math.PI / 2;
  if (orientation === 'right') railGroup.rotation.z = -Math.PI / 2;

  const baseGeo = new THREE.BoxGeometry(width * 0.72, 0.0055, length);
  railGroup.add(new THREE.Mesh(baseGeo, mat));

  const slotStep = length / count;
  const toothGeo = new THREE.BoxGeometry(width, 0.0055, slotStep * 0.52);
  for (let i = 0; i < count; i++) {
    const tooth = new THREE.Mesh(toothGeo, mat);
    tooth.position.set(0, 0.0045, -length / 2 + slotStep * (i + 0.5));
    railGroup.add(tooth);
  }
  parent.add(railGroup);
}

/** Build refined articulated tactical gloved hands with molded carbon knuckle guards & fabric sleeves. */
function buildTacticalGlovedHand(
  side: 'left' | 'right',
  mats: WeaponMaterialLibrary,
  style: 'rifle-grip' | 'rifle-foregrip' | 'pistol-grip' | 'pistol-support',
): THREE.Group {
  const hand = new THREE.Group();
  const sign = side === 'right' ? 1 : -1;

  // Contoured beveled palm shell
  const palmGeo = extrudeCrossSectionZ(
    [
      [-0.031, -0.028],
      [0.031, -0.028],
      [0.034, 0.022],
      [0.022, 0.033],
      [-0.022, 0.033],
      [-0.034, 0.022],
    ],
    0.078,
    0.004,
    0.004,
  );
  hand.add(new THREE.Mesh(palmGeo, mats.gloveFabric));

  // Molded carbon-fiber tactical knuckle guard (4 sculpted ridge pods)
  const knuckleBar = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.015, 0.034), mats.gloveKnuckle);
  knuckleBar.position.set(0, 0.032, -0.022);
  hand.add(knuckleBar);

  for (let i = 0; i < 4; i++) {
    const ridge = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 8, 6), mats.gloveKnuckle);
    ridge.scale.set(0.95, 0.65, 1.15);
    ridge.position.set(-0.024 + i * 0.016, 0.037, -0.025);
    hand.add(ridge);
  }

  // 4 Articulated 2-segment fingers wrapping naturally around grip or handguard
  for (let i = 0; i < 4; i++) {
    const fingerGroup = new THREE.Group();
    const prox = new THREE.Mesh(new THREE.CapsuleGeometry(0.0082, 0.024, 4, 8), mats.gloveFabric);
    const dist = new THREE.Mesh(new THREE.CapsuleGeometry(0.0074, 0.02, 4, 8), mats.gloveFabric);
    dist.position.set(-sign * 0.014, -0.006, -0.014);
    dist.rotation.z = sign * 0.72;
    fingerGroup.add(prox, dist);

    if (style === 'rifle-foregrip') {
      fingerGroup.position.set(-sign * 0.032, 0.014, -0.036 + i * 0.0165);
      fingerGroup.rotation.set(0.12, 0, sign * 0.58);
    } else {
      fingerGroup.position.set(-sign * 0.028, -0.02 + i * 0.0145, -0.03);
      fingerGroup.rotation.set(0.1, sign * 0.25, Math.PI / 2);
    }
    hand.add(fingerGroup);
  }

  // Articulated thumb gripping upper flank
  const thumbBase = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.028, 4, 8), mats.gloveFabric);
  thumbBase.rotation.set(Math.PI / 3, 0, -sign * 0.48);
  thumbBase.position.set(-sign * 0.03, 0.03, -0.012);
  hand.add(thumbBase);

  // Wrist Velcro tactical retention strap
  const cuff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.034, 0.038, 0.034, 14),
    mats.gloveKnuckle,
  );
  cuff.rotation.x = Math.PI / 2;
  cuff.position.set(sign * 0.006, -0.01, 0.056);
  hand.add(cuff);

  // Ripstop matte tactical combat jacket sleeve extending toward player
  const forearm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.052, 0.26, 14),
    mats.sleeveFabric,
  );
  forearm.rotation.x = Math.PI / 2 + 0.2;
  forearm.rotation.z = -sign * 0.16;
  forearm.position.set(sign * 0.034, -0.046, 0.19);
  hand.add(forearm);

  if (style === 'pistol-support') {
    hand.scale.set(0.9, 0.9, 0.9);
  }

  return hand;
}

/**
 * 1. Upgraded M416 Assault Rifle:
 * Beveled ExtrudeGeometry angled receiver, ejection port & hinged dust cover,
 * ventilated tactical handguard with segmented top/side Picatinny rail teeth,
 * tapered barrel with slotted flash hider, curved ribbed STANAG magazine,
 * ergonomic pistol grip, contoured stock, EOTech holographic sight with refractive glass & red dot,
 * and refined articulated tactical gloved hands.
 */
export function buildM416Model(mats: WeaponMaterialLibrary): WeaponRig {
  const root = new THREE.Group();
  root.name = 'M416';

  const proceduralRoot = new THREE.Group();
  proceduralRoot.name = 'M416_Procedural';
  root.add(proceduralRoot);

  const customGlbSlot = new THREE.Group();
  customGlbSlot.name = 'M416_CustomGLB';
  customGlbSlot.visible = false;
  root.add(customGlbSlot);

  // 1) Angled Beveled Upper Receiver (ExtrudeGeometry side silhouette)
  const upperGeo = extrudeSideProfile(
    [
      [-0.105, 0.004],
      [0.135, 0.004],
      [0.138, 0.048],
      [0.115, 0.054],
      [-0.105, 0.054],
    ],
    0.05,
    0.0035,
    0.0035,
  );
  proceduralRoot.add(new THREE.Mesh(upperGeo, mats.gunmetalSteel));

  // Brass deflector + forward assist housing on right flank
  const brassDeflector = new THREE.Mesh(
    extrudeSideProfile(
      [
        [0.042, 0.012],
        [0.068, 0.012],
        [0.06, 0.036],
        [0.046, 0.036],
      ],
      0.014,
      0.0015,
      0.0015,
    ),
    mats.anodizedMetal,
  );
  brassDeflector.position.set(0.028, 0, 0);
  proceduralRoot.add(brassDeflector);

  const forwardAssist = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0065, 0.008, 0.028, 10),
    mats.anodizedMetal,
  );
  forwardAssist.rotation.x = Math.PI / 2 - 0.15;
  forwardAssist.rotation.z = -0.3;
  forwardAssist.position.set(0.03, 0.012, 0.095);
  proceduralRoot.add(forwardAssist);

  // 2) Angled Beveled Lower Receiver + Flared Magwell
  const lowerGeo = extrudeSideProfile(
    [
      [-0.088, -0.056],
      [-0.008, -0.048],
      [0.01, -0.034],
      [0.095, -0.034],
      [0.132, -0.004],
      [0.132, 0.008],
      [-0.096, 0.008],
      [-0.098, -0.044],
    ],
    0.046,
    0.003,
    0.003,
  );
  proceduralRoot.add(new THREE.Mesh(lowerGeo, mats.anodizedMetal));

  // Ejection port dark recess + hinged open dust cover flap on right side
  const portRecess = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.021, 0.068), mats.darkRecess);
  portRecess.position.set(0.024, 0.024, -0.002);
  proceduralRoot.add(portRecess);

  const dustCover = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.018, 0.068), mats.gunmetalSteel);
  dustCover.position.set(0.03, 0.007, -0.002);
  dustCover.rotation.z = 0.72;
  proceduralRoot.add(dustCover);

  // Fire selector switch on left flank
  const fireSelector = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.007, 0.02), mats.anodizedMetal);
  fireSelector.position.set(-0.026, -0.012, 0.072);
  fireSelector.rotation.x = -0.35;
  proceduralRoot.add(fireSelector);

  // 3) Reciprocating Charging Handle + Brushed Steel Bolt Carrier
  const boltOrSlide = new THREE.Group();
  const boltCarrier = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.017, 0.064), mats.brushedSteel);
  boltCarrier.position.set(0.023, 0.024, -0.002);
  boltOrSlide.add(boltCarrier);

  const chargingStem = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.009, 0.056), mats.anodizedMetal);
  chargingStem.position.set(0, 0.046, 0.145);
  boltOrSlide.add(chargingStem);

  const chargingLatch = new THREE.Mesh(
    extrudeCrossSectionZ(
      [
        [-0.034, -0.005],
        [0.034, -0.005],
        [0.028, 0.006],
        [-0.028, 0.006],
      ],
      0.016,
      0.0015,
      0.0015,
    ),
    mats.gunmetalSteel,
  );
  chargingLatch.position.set(0, 0.046, 0.168);
  boltOrSlide.add(chargingLatch);

  const boltBasePos = new THREE.Vector3(0, 0, 0);
  proceduralRoot.add(boltOrSlide);

  // 4) Ventilated Octagonal Tactical Handguard + Cooling Slots + Top/Side Picatinny Rails
  const hgGeo = extrudeCrossSectionZ(
    [
      [-0.022, -0.022],
      [0.022, -0.022],
      [0.029, -0.008],
      [0.029, 0.018],
      [0.02, 0.029],
      [-0.02, 0.029],
      [-0.029, 0.018],
      [-0.029, -0.008],
    ],
    0.27,
    0.0025,
    0.0025,
  );
  const handguard = new THREE.Mesh(hgGeo, mats.mattePolymer);
  handguard.position.set(0, 0.022, -0.242);
  proceduralRoot.add(handguard);

  // Ventilated M-LOK / cooling vent slots along both handguard flanks
  const ventSlotGeo = new THREE.BoxGeometry(0.004, 0.008, 0.026);
  for (let i = 0; i < 5; i++) {
    const zPos = -0.145 - i * 0.044;
    const ventL = new THREE.Mesh(ventSlotGeo, mats.darkRecess);
    ventL.position.set(-0.029, 0.031, zPos);
    const ventR = new THREE.Mesh(ventSlotGeo, mats.darkRecess);
    ventR.position.set(0.029, 0.031, zPos);
    proceduralRoot.add(ventL, ventR);
  }

  // Segmented Top Picatinny Rail (full upper + handguard) & Side Picatinny Rails
  addPicatinnyRail(proceduralRoot, 0, 0.055, 0.125, -0.37, 24, 0.03, mats.anodizedMetal, 'top');
  addPicatinnyRail(proceduralRoot, -0.031, 0.016, -0.135, -0.35, 10, 0.017, mats.gunmetalSteel, 'left');
  addPicatinnyRail(proceduralRoot, 0.031, 0.016, -0.135, -0.35, 10, 0.017, mats.gunmetalSteel, 'right');

  // Subtle textured FDE polymer grip covers tucked under side rails
  const gripCoverGeo = new THREE.BoxGeometry(0.005, 0.014, 0.135);
  const coverL = new THREE.Mesh(gripCoverGeo, mats.fdePolymer);
  coverL.position.set(-0.031, 0.002, -0.235);
  const coverR = new THREE.Mesh(gripCoverGeo, mats.fdePolymer);
  coverR.position.set(0.031, 0.002, -0.235);
  proceduralRoot.add(coverL, coverR);

  // 5) Tapered Steel Barrel + Low-Profile Gas Block + Slotted Birdcage Flash Hider
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0088, 0.0124, 0.255, 18),
    mats.gunmetalSteel,
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.025, -0.455);
  proceduralRoot.add(barrel);

  const gasBlock = new THREE.Mesh(
    extrudeCrossSectionZ(
      [
        [-0.013, -0.012],
        [0.013, -0.012],
        [0.013, 0.02],
        [0.008, 0.028],
        [-0.008, 0.028],
        [-0.013, 0.02],
      ],
      0.032,
      0.0018,
      0.0018,
    ),
    mats.anodizedMetal,
  );
  gasBlock.position.set(0, 0.025, -0.39);
  proceduralRoot.add(gasBlock);

  // Slotted Flash Hider (outer cage + recessed inner bore + 4 machined port flutes)
  const flashHiderGroup = new THREE.Group();
  flashHiderGroup.position.set(0, 0.025, -0.595);
  const hiderCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0132, 0.0118, 0.02, 14),
    mats.anodizedMetal,
  );
  hiderCollar.rotation.x = Math.PI / 2;
  hiderCollar.position.z = 0.02;
  const hiderBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0135, 0.0135, 0.044, 14),
    mats.gunmetalSteel,
  );
  hiderBody.rotation.x = Math.PI / 2;
  hiderBody.position.z = -0.006;
  const bore = new THREE.Mesh(new THREE.CircleGeometry(0.0075, 12), mats.darkRecess);
  bore.position.z = -0.0285;
  bore.rotation.y = Math.PI;
  flashHiderGroup.add(hiderCollar, hiderBody, bore);
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, 0.022), mats.darkRecess);
    slot.position.set(Math.cos(angle) * 0.0125, Math.sin(angle) * 0.0125, -0.008);
    slot.rotation.z = angle;
    flashHiderGroup.add(slot);
  }
  proceduralRoot.add(flashHiderGroup);

  // Flip-up Front Iron Sight Post
  const frontSightPost = new THREE.Mesh(
    extrudeSideProfile(
      [
        [-0.365, 0.06],
        [-0.342, 0.06],
        [-0.346, 0.088],
        [-0.358, 0.088],
      ],
      0.018,
      0.0015,
      0.0015,
    ),
    mats.mattePolymer,
  );
  proceduralRoot.add(frontSightPost);

  // 6) EOTech / Holographic Red-Dot Optic (Beveled ExtrudeGeometry Hood + MeshPhysicalMaterial Glass)
  const opticGroup = new THREE.Group();
  opticGroup.position.set(0, 0.088, 0.008);

  const opticBase = new THREE.Mesh(
    extrudeSideProfile(
      [
        [-0.048, -0.031],
        [0.046, -0.031],
        [0.048, -0.014],
        [0.018, -0.014],
        [-0.012, -0.006],
        [-0.044, -0.006],
      ],
      0.044,
      0.0022,
      0.0022,
    ),
    mats.mattePolymer,
  );
  opticGroup.add(opticBase);

  // Protective armored EOTech outer U-hood with hollow window
  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(-0.025, -0.014);
  hoodShape.lineTo(0.025, -0.014);
  hoodShape.lineTo(0.025, 0.022);
  hoodShape.lineTo(0.018, 0.031);
  hoodShape.lineTo(-0.018, 0.031);
  hoodShape.lineTo(-0.025, 0.022);
  hoodShape.closePath();

  const hoodHole = new THREE.Path();
  hoodHole.moveTo(-0.018, -0.008);
  hoodHole.lineTo(0.018, -0.008);
  hoodHole.lineTo(0.018, 0.019);
  hoodHole.lineTo(0.013, 0.024);
  hoodHole.lineTo(-0.013, 0.024);
  hoodHole.lineTo(-0.018, 0.019);
  hoodHole.closePath();
  hoodShape.holes.push(hoodHole);

  const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
    depth: 0.058,
    bevelEnabled: true,
    bevelSize: 0.002,
    bevelThickness: 0.002,
    bevelSegments: 2,
  });
  hoodGeo.translate(0, 0, -0.029);
  hoodGeo.computeVertexNormals();
  const opticHood = new THREE.Mesh(hoodGeo, mats.gunmetalSteel);
  opticHood.position.set(0, 0.002, 0.008);
  opticGroup.add(opticHood);

  // Tinted Refractive Physical Optic Glass + Crisp Glowing Red-Dot + Holographic Ring
  const opticLens = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.031), mats.opticGlass);
  opticLens.position.set(0, 0.008, -0.01);
  opticGroup.add(opticLens);

  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0018, 12), mats.redDot);
  dot.position.set(0, 0.008, -0.009);
  opticGroup.add(dot);

  const holoRing = new THREE.Mesh(new THREE.RingGeometry(0.0068, 0.0082, 24), mats.redDot);
  holoRing.position.set(0, 0.008, -0.009);
  opticGroup.add(holoRing);

  proceduralRoot.add(opticGroup);

  // 7) Buffer Tube + Contoured Tactical Crane Stock (ExtrudeGeometry)
  const bufferTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0165, 0.0165, 0.165, 16),
    mats.gunmetalSteel,
  );
  bufferTube.rotation.x = Math.PI / 2;
  bufferTube.position.set(0, 0.02, 0.215);
  proceduralRoot.add(bufferTube);

  const castleNut = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.018, 12),
    mats.anodizedMetal,
  );
  castleNut.rotation.x = Math.PI / 2;
  castleNut.position.set(0, 0.02, 0.142);
  proceduralRoot.add(castleNut);

  const stockGeo = extrudeSideProfile(
    [
      [0.2, 0.002],
      [0.34, -0.044],
      [0.352, -0.04],
      [0.352, 0.042],
      [0.215, 0.04],
      [0.2, 0.028],
    ],
    0.044,
    0.004,
    0.004,
  );
  proceduralRoot.add(new THREE.Mesh(stockGeo, mats.mattePolymer));

  // 8) Ergonomic Angled Pistol Grip + Trigger Guard + Curved Trigger
  const gripGeo = extrudeSideProfile(
    [
      [0.064, -0.032],
      [0.102, -0.032],
      [0.132, -0.132],
      [0.095, -0.14],
      [0.068, -0.056],
    ],
    0.032,
    0.004,
    0.004,
  );
  proceduralRoot.add(new THREE.Mesh(gripGeo, mats.mattePolymer));

  const triggerGuard = new THREE.Mesh(
    extrudeSideProfile(
      [
        [-0.008, -0.048],
        [0.066, -0.062],
        [0.066, -0.07],
        [-0.012, -0.056],
      ],
      0.014,
      0.0015,
      0.0015,
    ),
    mats.gunmetalSteel,
  );
  proceduralRoot.add(triggerGuard);

  const rifleTrigger = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.022, 0.007), mats.anodizedMetal);
  rifleTrigger.position.set(0, -0.048, 0.044);
  rifleTrigger.rotation.x = -0.32;
  proceduralRoot.add(rifleTrigger);

  // 9) Curved STANAG Magazine with Stamped Vertical Ribs (animated during Reload Stages 2 & 3)
  const magazine = new THREE.Group();
  const magBasePos = new THREE.Vector3(0, -0.045, -0.048);
  magazine.position.copy(magBasePos);

  const magGeo = extrudeSideProfile(
    [
      [-0.028, 0.01],
      [0.028, 0.01],
      [0.025, -0.055],
      [0.006, -0.142],
      [-0.048, -0.13],
      [-0.032, -0.055],
    ],
    0.026,
    0.0024,
    0.0024,
  );
  magazine.add(new THREE.Mesh(magGeo, mats.mattePolymer));

  // Stamped tactical reinforcing ribs on both flanks of STANAG mag
  for (let i = 0; i < 3; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.005, 0.048), mats.gunmetalSteel);
    rib.position.set(0, -0.045 - i * 0.028, -0.003 - i * 0.007);
    rib.rotation.x = -0.16;
    magazine.add(rib);
  }

  const magFloorplate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.011, 0.06), mats.fdePolymer);
  magFloorplate.position.set(0, -0.141, -0.021);
  magFloorplate.rotation.x = -0.22;
  magazine.add(magFloorplate);

  proceduralRoot.add(magazine);

  // 10) Refined Tactical Gloved Hands gripping the M416
  const rightHand = buildTacticalGlovedHand('right', mats, 'rifle-grip');
  rightHand.position.set(0.026, -0.095, 0.118);
  rightHand.rotation.set(0.18, -0.08, -0.06);
  proceduralRoot.add(rightHand);

  const leftHand = buildTacticalGlovedHand('left', mats, 'rifle-foregrip');
  const leftHandBasePos = new THREE.Vector3(-0.04, -0.018, -0.215);
  leftHand.position.copy(leftHandBasePos);
  leftHand.rotation.set(-0.06, 0.25, 0.34);
  proceduralRoot.add(leftHand);

  return {
    id: 'm416',
    root,
    proceduralRoot,
    customGlbSlot,
    magazine,
    magazineBasePos: magBasePos,
    boltOrSlide,
    boltBasePos,
    boltTravelZ: 0.075,
    leftHand,
    leftHandBasePos,
    muzzleLocalPos: new THREE.Vector3(0, 0.025, -0.635),
    ejectLocalPos: new THREE.Vector3(0.042, 0.024, -0.002),
    hipPos: new THREE.Vector3(0.24, -0.22, -0.44),
    hipRot: new THREE.Euler(0.02, 0.075, -0.04),
    adsPos: new THREE.Vector3(0, -0.096, -0.285),
    adsRot: new THREE.Euler(0, 0, 0),
    recoilStrength: 1.0,
  };
}

/**
 * 2. Upgraded P92 Pistol:
 * Chamfered ExtrudeGeometry top slide with rear cocking serrations & open ejection port cutout,
 * exposed brushed-steel barrel tip, contoured trigger guard with curved trigger,
 * stippled polymer grip panels, glowing tritium 3-dot green iron sights, and two gloved hands.
 */
export function buildP92PistolModel(mats: WeaponMaterialLibrary): WeaponRig {
  const root = new THREE.Group();
  root.name = 'P92Pistol';

  const proceduralRoot = new THREE.Group();
  proceduralRoot.name = 'P92_Procedural';
  root.add(proceduralRoot);

  const customGlbSlot = new THREE.Group();
  customGlbSlot.name = 'P92_CustomGLB';
  customGlbSlot.visible = false;
  root.add(customGlbSlot);

  // 1) Sculpted Beveled Lower Frame + Under-Barrel Accessory Rail
  const frameGeo = extrudeSideProfile(
    [
      [-0.148, -0.016],
      [-0.048, -0.018],
      [0.068, -0.018],
      [0.076, 0.004],
      [-0.152, 0.004],
    ],
    0.034,
    0.0026,
    0.0026,
  );
  proceduralRoot.add(new THREE.Mesh(frameGeo, mats.mattePolymer));

  // Under-barrel accessory rail notches
  for (let i = 0; i < 3; i++) {
    const notch = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.004, 0.006), mats.darkRecess);
    notch.position.set(0, -0.016, -0.132 + i * 0.018);
    proceduralRoot.add(notch);
  }

  // Contoured Trigger Guard (hollow beveled ExtrudeGeometry loop) + Curved Steel Trigger
  const guardShape = new THREE.Shape();
  guardShape.moveTo(-0.056, -0.014);
  guardShape.lineTo(0.014, -0.014);
  guardShape.lineTo(0.012, -0.052);
  guardShape.lineTo(-0.046, -0.052);
  guardShape.lineTo(-0.058, -0.036);
  guardShape.closePath();

  const guardHole = new THREE.Path();
  guardHole.moveTo(-0.047, -0.02);
  guardHole.lineTo(0.005, -0.02);
  guardHole.lineTo(0.004, -0.044);
  guardHole.lineTo(-0.04, -0.044);
  guardHole.lineTo(-0.048, -0.034);
  guardHole.closePath();
  guardShape.holes.push(guardHole);

  const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
    depth: 0.01,
    bevelEnabled: true,
    bevelSize: 0.0018,
    bevelThickness: 0.0018,
    bevelSegments: 2,
  });
  guardGeo.translate(0, 0, -0.005);
  guardGeo.rotateY(-Math.PI / 2);
  guardGeo.computeVertexNormals();
  proceduralRoot.add(new THREE.Mesh(guardGeo, mats.mattePolymer));

  // Curved steel trigger
  const triggerGeo = extrudeSideProfile(
    [
      [-0.015, -0.018],
      [-0.008, -0.018],
      [-0.014, -0.034],
      [-0.008, -0.043],
      [-0.015, -0.044],
      [-0.022, -0.033],
    ],
    0.006,
    0.001,
    0.001,
  );
  proceduralRoot.add(new THREE.Mesh(triggerGeo, mats.anodizedMetal));

  // 2) Ergonomic Beveled Pistol Grip + Textured Stippled Side Grip Panels
  const gripGeo = extrudeSideProfile(
    [
      [0.008, -0.014],
      [0.064, -0.012],
      [0.088, -0.124],
      [0.034, -0.132],
      [0.01, -0.046],
    ],
    0.031,
    0.0038,
    0.0038,
  );
  proceduralRoot.add(new THREE.Mesh(gripGeo, mats.mattePolymer));

  // Stippled ergonomic polymer grip panels on left & right flanks
  const panelGeo = extrudeSideProfile(
    [
      [0.018, -0.028],
      [0.056, -0.026],
      [0.075, -0.112],
      [0.038, -0.116],
    ],
    0.004,
    0.0014,
    0.0014,
  );
  const panelL = new THREE.Mesh(panelGeo, mats.fdePolymer);
  panelL.position.x = -0.0175;
  const panelR = new THREE.Mesh(panelGeo, mats.fdePolymer);
  panelR.position.x = 0.0175;
  proceduralRoot.add(panelL, panelR);

  // 3) Exposed Brushed-Steel Barrel & Muzzle Crown (classic Beretta/P92 exposed tip!)
  const innerBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0088, 0.0094, 0.228, 16),
    mats.brushedSteel,
  );
  innerBarrel.rotation.x = Math.PI / 2;
  innerBarrel.position.set(0, 0.018, -0.074);
  proceduralRoot.add(innerBarrel);

  const muzzleBore = new THREE.Mesh(new THREE.CircleGeometry(0.0056, 12), mats.darkRecess);
  muzzleBore.position.set(0, 0.018, -0.189);
  muzzleBore.rotation.y = Math.PI;
  proceduralRoot.add(muzzleBore);

  // Sculpted exposed rear hammer
  const hammer = new THREE.Mesh(
    extrudeSideProfile(
      [
        [0.058, 0.002],
        [0.075, 0.006],
        [0.08, 0.024],
        [0.068, 0.024],
      ],
      0.008,
      0.0014,
      0.0014,
    ),
    mats.anodizedMetal,
  );
  proceduralRoot.add(hammer);

  // 4) Chamfered ExtrudeGeometry Reciprocating Top Slide with Rear Serrations & Ejection Cutout
  const boltOrSlide = new THREE.Group();
  const boltBasePos = new THREE.Vector3(0, 0.019, -0.048);
  boltOrSlide.position.copy(boltBasePos);

  // Octagonal chamfered slide cross-section (split around open top ejection port!)
  const slideCrossPts: ReadonlyArray<readonly [number, number]> = [
    [-0.019, -0.016],
    [0.019, -0.016],
    [0.019, 0.01],
    [0.012, 0.019],
    [-0.012, 0.019],
    [-0.019, 0.01],
  ];

  // Rear slide section (behind ejection port)
  const slideRear = new THREE.Mesh(
    extrudeCrossSectionZ(slideCrossPts, 0.098, 0.0022, 0.0022),
    mats.gunmetalSteel,
  );
  slideRear.position.set(0, 0, 0.062);
  boltOrSlide.add(slideRear);

  // Front slide section (ahead of ejection port)
  const slideFront = new THREE.Mesh(
    extrudeCrossSectionZ(slideCrossPts, 0.074, 0.0022, 0.0022),
    mats.gunmetalSteel,
  );
  slideFront.position.set(0, 0, -0.076);
  boltOrSlide.add(slideFront);

  // Left & lower side rails bridging the open-top P92 ejection port
  const slideBridgeL = new THREE.Mesh(new THREE.BoxGeometry(0.0065, 0.026, 0.066), mats.gunmetalSteel);
  slideBridgeL.position.set(-0.016, -0.002, -0.014);
  const slideBridgeR = new THREE.Mesh(new THREE.BoxGeometry(0.0065, 0.013, 0.066), mats.gunmetalSteel);
  slideBridgeR.position.set(0.016, -0.009, -0.014);
  boltOrSlide.add(slideBridgeL, slideBridgeR);

  // Crisp Rear Cocking Serrations (7 machined grooves on both flanks)
  for (let i = 0; i < 7; i++) {
    const groove = new THREE.Mesh(
      new THREE.BoxGeometry(0.041, 0.02, 0.0028),
      mats.darkRecess,
    );
    groove.position.set(0, -0.001, 0.056 + i * 0.0072);
    boltOrSlide.add(groove);
  }

  // Glowing Tritium 3-Dot Green Iron Sights (Rear notch + Front blade)
  const rearSightL = new THREE.Mesh(new THREE.BoxGeometry(0.0085, 0.01, 0.014), mats.mattePolymer);
  rearSightL.position.set(-0.0095, 0.022, 0.098);
  const rearSightR = new THREE.Mesh(new THREE.BoxGeometry(0.0085, 0.01, 0.014), mats.mattePolymer);
  rearSightR.position.set(0.0095, 0.022, 0.098);
  const rearDotL = new THREE.Mesh(new THREE.CircleGeometry(0.0021, 10), mats.tritiumGreen);
  rearDotL.position.set(-0.0095, 0.023, 0.1055);
  const rearDotR = new THREE.Mesh(new THREE.CircleGeometry(0.0021, 10), mats.tritiumGreen);
  rearDotR.position.set(0.0095, 0.023, 0.1055);

  const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.011, 0.013), mats.mattePolymer);
  frontSight.position.set(0, 0.023, -0.102);
  const frontDot = new THREE.Mesh(new THREE.CircleGeometry(0.0023, 10), mats.tritiumGreen);
  frontDot.position.set(0, 0.024, -0.0948);

  boltOrSlide.add(rearSightL, rearSightR, rearDotL, rearDotR, frontSight, frontDot);
  proceduralRoot.add(boltOrSlide);

  // 5) Detachable Magazine seated flush in grip heel
  const magazine = new THREE.Group();
  const magBasePos = new THREE.Vector3(0, -0.108, 0.054);
  magazine.position.copy(magBasePos);
  magazine.rotation.x = 0.22;

  const magStick = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.096, 0.034), mats.anodizedMetal);
  magStick.position.set(0, 0.025, 0);
  const magBasepad = new THREE.Mesh(
    extrudeCrossSectionZ(
      [
        [-0.016, -0.007],
        [0.016, -0.007],
        [0.015, 0.007],
        [-0.015, 0.007],
      ],
      0.048,
      0.002,
      0.002,
    ),
    mats.mattePolymer,
  );
  magBasepad.position.set(0, -0.026, 0.002);
  magazine.add(magStick, magBasepad);
  proceduralRoot.add(magazine);

  // 6) Two-handed Articulated Tactical Gloved Pistol Grip
  const rightHand = buildTacticalGlovedHand('right', mats, 'pistol-grip');
  rightHand.position.set(0.022, -0.072, 0.082);
  rightHand.rotation.set(0.14, -0.06, -0.06);
  proceduralRoot.add(rightHand);

  const leftHand = buildTacticalGlovedHand('left', mats, 'pistol-support');
  const leftHandBasePos = new THREE.Vector3(-0.028, -0.078, 0.07);
  leftHand.position.copy(leftHandBasePos);
  leftHand.rotation.set(0.16, 0.28, 0.2);
  proceduralRoot.add(leftHand);

  return {
    id: 'pistol',
    root,
    proceduralRoot,
    customGlbSlot,
    magazine,
    magazineBasePos: magBasePos,
    boltOrSlide,
    boltBasePos,
    boltTravelZ: 0.058,
    leftHand,
    leftHandBasePos,
    muzzleLocalPos: new THREE.Vector3(0, 0.018, -0.195),
    ejectLocalPos: new THREE.Vector3(0.026, 0.025, -0.052),
    hipPos: new THREE.Vector3(0.185, -0.165, -0.37),
    hipRot: new THREE.Euler(0.03, 0.08, -0.05),
    adsPos: new THREE.Vector3(0, -0.046, -0.27),
    adsRot: new THREE.Euler(0, 0, 0),
    recoilStrength: 0.78,
  };
}

/** 3. AKM Assault Rifle (lootable upgrade): wood handguard & curved banana mag on upgraded rig. */
export function buildAkmModel(mats: WeaponMaterialLibrary): WeaponRig {
  const rig = buildM416Model(mats);
  rig.id = 'akm';
  rig.root.name = 'AKM';
  rig.recoilStrength = 1.25;

  const woodGuard = new THREE.Mesh(
    extrudeCrossSectionZ(
      [
        [-0.025, -0.024],
        [0.025, -0.024],
        [0.031, 0.014],
        [-0.031, 0.014],
      ],
      0.21,
      0.003,
      0.003,
    ),
    mats.woodFinish,
  );
  woodGuard.position.set(0, 0.014, -0.22);
  rig.proceduralRoot.add(woodGuard);

  const woodStock = new THREE.Mesh(
    extrudeSideProfile(
      [
        [0.2, 0.0],
        [0.345, -0.046],
        [0.355, 0.04],
        [0.21, 0.038],
      ],
      0.048,
      0.004,
      0.004,
    ),
    mats.woodFinish,
  );
  rig.proceduralRoot.add(woodStock);

  const bananaTip = new THREE.Mesh(new THREE.BoxGeometry(0.027, 0.07, 0.054), mats.woodFinish);
  bananaTip.position.set(0, -0.15, -0.034);
  bananaTip.rotation.x = -0.36;
  rig.magazine.add(bananaTip);

  return rig;
}

/** 4. AWM Sniper Rifle (lootable legendary): olive chassis, long tapered barrel, magnified scope. */
export function buildAwmModel(mats: WeaponMaterialLibrary): WeaponRig {
  const rig = buildM416Model(mats);
  rig.id = 'awm';
  rig.root.name = 'AWM';
  rig.recoilStrength = 1.7;

  const chassis = new THREE.Mesh(
    extrudeCrossSectionZ(
      [
        [-0.026, -0.028],
        [0.026, -0.028],
        [0.03, 0.022],
        [-0.03, 0.022],
      ],
      0.43,
      0.003,
      0.003,
    ),
    mats.awmOlive,
  );
  chassis.position.set(0, 0.01, -0.1);
  rig.proceduralRoot.add(chassis);

  const longBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.0145, 0.44, 16),
    mats.gunmetalSteel,
  );
  longBarrel.rotation.x = Math.PI / 2;
  longBarrel.position.set(0, 0.028, -0.55);
  rig.proceduralRoot.add(longBarrel);

  const scopeTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.019, 0.25, 16),
    mats.anodizedMetal,
  );
  scopeTube.rotation.x = Math.PI / 2;
  scopeTube.position.set(0, 0.096, -0.02);
  rig.proceduralRoot.add(scopeTube);

  rig.muzzleLocalPos.set(0, 0.028, -0.78);
  return rig;
}

export function buildAllWeaponRigs(
  mats: WeaponMaterialLibrary,
): Record<WeaponId, WeaponRig> {
  return {
    m416: buildM416Model(mats),
    pistol: buildP92PistolModel(mats),
    akm: buildAkmModel(mats),
    awm: buildAwmModel(mats),
  };
}
