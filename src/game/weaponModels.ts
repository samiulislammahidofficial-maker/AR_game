import * as THREE from 'three';
import type { WeaponId } from '../types/game';

export interface WeaponRig {
  id: WeaponId;
  root: THREE.Group;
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
  anodizedMetal: THREE.MeshStandardMaterial;
  gunmetalSteel: THREE.MeshStandardMaterial;
  mattePolymer: THREE.MeshStandardMaterial;
  fdePolymer: THREE.MeshStandardMaterial;
  brushedSteel: THREE.MeshStandardMaterial;
  gloveFabric: THREE.MeshStandardMaterial;
  gloveKnuckle: THREE.MeshStandardMaterial;
  sleeveCamo: THREE.MeshStandardMaterial;
  opticGlass: THREE.MeshStandardMaterial;
  redDot: THREE.MeshBasicMaterial;
  tritiumGreen: THREE.MeshBasicMaterial;
  brass: THREE.MeshStandardMaterial;
  woodFinish: THREE.MeshStandardMaterial;
  awmOlive: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/** Generate a procedural tileable grayscale bump texture (brushed metal or knurled polymer). */
function createProceduralBumpTexture(
  kind: 'brushed' | 'stipple',
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    if (kind === 'brushed') {
      for (let y = 0; y < size; y++) {
        const shade = 112 + Math.floor(Math.sin(y * 1.7) * 14 + (Math.random() - 0.5) * 26);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.fillRect(0, y, size, 1);
      }
    } else {
      for (let y = 0; y < size; y += 4) {
        for (let x = 0; x < size; x += 4) {
          const offset = (y / 4) % 2 === 0 ? 0 : 2;
          const v = 96 + Math.floor(Math.random() * 64);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect((x + offset) % size, y, 2, 2);
        }
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

export function createWeaponMaterialLibrary(maxAnisotropy: number): WeaponMaterialLibrary {
  const brushedBump = createProceduralBumpTexture('brushed', maxAnisotropy);
  const stippleBump = createProceduralBumpTexture('stipple', maxAnisotropy);

  const anodizedMetal = new THREE.MeshStandardMaterial({
    color: 0x2c323b,
    metalness: 0.84,
    roughness: 0.34,
    bumpMap: brushedBump,
    bumpScale: 0.0025,
  });

  const gunmetalSteel = new THREE.MeshStandardMaterial({
    color: 0x414954,
    metalness: 0.92,
    roughness: 0.24,
    bumpMap: brushedBump,
    bumpScale: 0.002,
  });

  const mattePolymer = new THREE.MeshStandardMaterial({
    color: 0x1b1f25,
    metalness: 0.08,
    roughness: 0.8,
    bumpMap: stippleBump,
    bumpScale: 0.004,
  });

  const fdePolymer = new THREE.MeshStandardMaterial({
    color: 0x625748,
    metalness: 0.1,
    roughness: 0.74,
    bumpMap: stippleBump,
    bumpScale: 0.003,
  });

  const brushedSteel = new THREE.MeshStandardMaterial({
    color: 0x9aa4b2,
    metalness: 0.95,
    roughness: 0.18,
    bumpMap: brushedBump,
    bumpScale: 0.0015,
  });

  const gloveFabric = new THREE.MeshStandardMaterial({
    color: 0x22262d,
    metalness: 0.04,
    roughness: 0.9,
    bumpMap: stippleBump,
    bumpScale: 0.005,
  });

  const gloveKnuckle = new THREE.MeshStandardMaterial({
    color: 0x13161b,
    metalness: 0.25,
    roughness: 0.42,
  });

  const sleeveCamo = new THREE.MeshStandardMaterial({
    color: 0x2e3530,
    metalness: 0.04,
    roughness: 0.88,
  });

  const opticGlass = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    metalness: 0.15,
    roughness: 0.08,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const redDot = new THREE.MeshBasicMaterial({
    color: 0xff2b2b,
  });

  const tritiumGreen = new THREE.MeshBasicMaterial({
    color: 0x4ade80,
  });

  const brass = new THREE.MeshStandardMaterial({
    color: 0xd9ad49,
    metalness: 0.94,
    roughness: 0.2,
  });

  const woodFinish = new THREE.MeshStandardMaterial({
    color: 0x693a20,
    metalness: 0.05,
    roughness: 0.62,
    bumpMap: brushedBump,
    bumpScale: 0.004,
  });

  const awmOlive = new THREE.MeshStandardMaterial({
    color: 0x404d39,
    metalness: 0.12,
    roughness: 0.75,
    bumpMap: stippleBump,
    bumpScale: 0.003,
  });

  const allMaterials: THREE.Material[] = [
    anodizedMetal,
    gunmetalSteel,
    mattePolymer,
    fdePolymer,
    brushedSteel,
    gloveFabric,
    gloveKnuckle,
    sleeveCamo,
    opticGlass,
    redDot,
    tritiumGreen,
    brass,
    woodFinish,
    awmOlive,
  ];

  return {
    anodizedMetal,
    gunmetalSteel,
    mattePolymer,
    fdePolymer,
    brushedSteel,
    gloveFabric,
    gloveKnuckle,
    sleeveCamo,
    opticGlass,
    redDot,
    tritiumGreen,
    brass,
    woodFinish,
    awmOlive,
    dispose: () => {
      brushedBump.dispose();
      stippleBump.dispose();
      for (const m of allMaterials) m.dispose();
    },
  };
}

/** Build a detailed articulated tactical gloved hand + forearm cuff. */
function buildTacticalGlovedHand(
  side: 'left' | 'right',
  mats: WeaponMaterialLibrary,
  style: 'rifle-grip' | 'rifle-foregrip' | 'pistol-grip' | 'pistol-support',
): THREE.Group {
  const hand = new THREE.Group();
  const sign = side === 'right' ? 1 : -1;

  // Palm block
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.072, 0.088), mats.gloveFabric);
  hand.add(palm);

  // Molded tactical carbon knuckle guard across top of hand
  const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.022, 0.044), mats.gloveKnuckle);
  knuckle.position.set(0, 0.032, -0.02);
  hand.add(knuckle);

  // 4 Wrapped fingers curling around grip / rail
  for (let i = 0; i < 4; i++) {
    const finger = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.0095, 0.032, 4, 8),
      mats.gloveFabric,
    );
    const zOff = -0.038 + i * 0.017;
    if (style === 'rifle-foregrip') {
      finger.rotation.z = sign * 0.65;
      finger.position.set(-sign * 0.034, 0.022, zOff);
    } else {
      finger.rotation.z = Math.PI / 2;
      finger.position.set(-sign * 0.032, -0.018 + i * 0.015, -0.028);
    }
    hand.add(finger);
  }

  // Thumb wrapping over top / side
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.034, 4, 8), mats.gloveFabric);
  thumb.rotation.x = Math.PI / 3;
  thumb.rotation.z = -sign * 0.45;
  thumb.position.set(-sign * 0.03, 0.034, -0.016);
  hand.add(thumb);

  // Wrist Velcro tactical strap + forearm sleeve extending toward player
  const cuff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.04, 0.036, 12),
    mats.gloveKnuckle,
  );
  cuff.rotation.x = Math.PI / 2;
  cuff.position.set(sign * 0.008, -0.012, 0.062);
  hand.add(cuff);

  const forearm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.052, 0.24, 12),
    mats.sleeveCamo,
  );
  forearm.rotation.x = Math.PI / 2 + 0.22;
  forearm.rotation.z = -sign * 0.18;
  forearm.position.set(sign * 0.034, -0.05, 0.185);
  hand.add(forearm);

  if (style === 'pistol-support') {
    hand.scale.set(0.92, 0.92, 0.92);
  }

  return hand;
}

/** Build a row of crisp picatinny rail teeth along the Z axis. */
function addPicatinnyRail(
  parent: THREE.Group,
  x: number,
  y: number,
  zStart: number,
  zEnd: number,
  count: number,
  width: number,
  mat: THREE.Material,
): void {
  const length = Math.abs(zEnd - zStart);
  const railBase = new THREE.Mesh(new THREE.BoxGeometry(width * 0.78, 0.008, length), mat);
  railBase.position.set(x, y, (zStart + zEnd) / 2);
  parent.add(railBase);

  const toothGeo = new THREE.BoxGeometry(width, 0.007, (length / count) * 0.56);
  const step = (zEnd - zStart) / count;
  for (let i = 0; i < count; i++) {
    const tooth = new THREE.Mesh(toothGeo, mat);
    tooth.position.set(x, y + 0.006, zStart + step * (i + 0.5));
    parent.add(tooth);
  }
}

/**
 * 1. M416 Assault Rifle:
 * Upper & lower beveled receiver, quad-rail handguard, precision barrel & flash hider,
 * detachable curved 30-round PMAG, reciprocating charging handle & bolt carrier,
 * holographic red-dot optic, and two tactical gloved hands.
 */
export function buildM416Model(mats: WeaponMaterialLibrary): WeaponRig {
  const root = new THREE.Group();
  root.name = 'M416';

  // Upper Receiver
  const upperReceiver = new THREE.Mesh(
    new THREE.BoxGeometry(0.056, 0.064, 0.24),
    mats.anodizedMetal,
  );
  upperReceiver.position.set(0, 0.02, 0.02);
  root.add(upperReceiver);

  // Lower Receiver + Magwell Housing
  const lowerReceiver = new THREE.Mesh(
    new THREE.BoxGeometry(0.052, 0.052, 0.19),
    mats.anodizedMetal,
  );
  lowerReceiver.position.set(0, -0.024, 0.03);
  root.add(lowerReceiver);

  const magwellFlare = new THREE.Mesh(
    new THREE.BoxGeometry(0.058, 0.044, 0.072),
    mats.anodizedMetal,
  );
  magwellFlare.position.set(0, -0.045, -0.035);
  root.add(magwellFlare);

  // Ejection Port recess + Brushed Steel Bolt Carrier (visible on right flank)
  const portCover = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.022, 0.068), mats.mattePolymer);
  portCover.position.set(0.028, 0.016, 0.005);
  root.add(portCover);

  // Reciprocating Charging Handle + Bolt Assembly
  const boltOrSlide = new THREE.Group();
  const boltCarrier = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.018, 0.062), mats.brushedSteel);
  boltCarrier.position.set(0.026, 0.02, 0.005);
  boltOrSlide.add(boltCarrier);

  const chargingStem = new THREE.Mesh(
    new THREE.BoxGeometry(0.018, 0.011, 0.055),
    mats.gunmetalSteel,
  );
  chargingStem.position.set(0, 0.044, 0.145);
  boltOrSlide.add(chargingStem);

  const chargingT = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.012, 0.018), mats.gunmetalSteel);
  chargingT.position.set(0, 0.044, 0.17);
  boltOrSlide.add(chargingT);

  const boltBasePos = new THREE.Vector3(0, 0, 0);
  root.add(boltOrSlide);

  // Quad-Rail Tactical Handguard
  const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.058, 0.28), mats.anodizedMetal);
  handguard.position.set(0, 0.018, -0.24);
  root.add(handguard);

  // Side FDE Rail Covers for rich material contrast
  const leftRailCover = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.024, 0.21), mats.fdePolymer);
  leftRailCover.position.set(-0.03, 0.018, -0.24);
  root.add(leftRailCover);

  const rightRailCover = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.024, 0.21), mats.fdePolymer);
  rightRailCover.position.set(0.03, 0.018, -0.24);
  root.add(rightRailCover);

  // Full-length Top Picatinny Rail
  addPicatinnyRail(root, 0, 0.052, 0.12, -0.37, 22, 0.034, mats.gunmetalSteel);

  // Barrel + Gas Block + Fluted Flash Hider
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.012, 0.24, 14),
    mats.gunmetalSteel,
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.022, -0.46);
  root.add(barrel);

  const gasBlock = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.04, 0.032), mats.gunmetalSteel);
  gasBlock.position.set(0, 0.034, -0.39);
  root.add(gasBlock);

  const flashHider = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.013, 0.058, 10),
    mats.anodizedMetal,
  );
  flashHider.rotation.x = Math.PI / 2;
  flashHider.position.set(0, 0.022, -0.59);
  root.add(flashHider);

  // Flip-up Front Iron Sight Post
  const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.032, 0.016), mats.mattePolymer);
  frontSight.position.set(0, 0.068, -0.355);
  root.add(frontSight);

  // Holographic Red-Dot Optic on Top Rail (aligned directly for 2X ADS!)
  const opticGroup = new THREE.Group();
  opticGroup.position.set(0, 0.088, 0.01);

  const opticMount = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.022, 0.092), mats.mattePolymer);
  opticMount.position.set(0, -0.02, 0);
  opticGroup.add(opticMount);

  const opticHoodTop = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.008, 0.072), mats.anodizedMetal);
  opticHoodTop.position.set(0, 0.026, 0);
  opticGroup.add(opticHoodTop);

  const opticWallL = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.042, 0.072), mats.anodizedMetal);
  opticWallL.position.set(-0.021, 0.004, 0);
  opticGroup.add(opticWallL);

  const opticWallR = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.042, 0.072), mats.anodizedMetal);
  opticWallR.position.set(0.021, 0.004, 0);
  opticGroup.add(opticWallR);

  const opticLens = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.034), mats.opticGlass);
  opticLens.position.set(0, 0.004, -0.015);
  opticGroup.add(opticLens);

  // Glowing Crisp Red-Dot Center Reticle
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0022, 12), mats.redDot);
  dot.position.set(0, 0.004, -0.014);
  opticGroup.add(dot);
  root.add(opticGroup);

  // Buffer Tube & Collapsible Tactical Stock Stub
  const bufferTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.16, 12),
    mats.anodizedMetal,
  );
  bufferTube.rotation.x = Math.PI / 2;
  bufferTube.position.set(0, 0.018, 0.21);
  root.add(bufferTube);

  const stockCheek = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.068, 0.14), mats.mattePolymer);
  stockCheek.position.set(0, 0.0, 0.27);
  root.add(stockCheek);

  // Pistol Grip + Trigger Guard
  const pistolGrip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.108, 0.046), mats.mattePolymer);
  pistolGrip.position.set(0, -0.095, 0.088);
  pistolGrip.rotation.x = 0.26;
  root.add(pistolGrip);

  const triggerGuard = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.007, 0.056), mats.anodizedMetal);
  triggerGuard.position.set(0, -0.068, 0.036);
  root.add(triggerGuard);

  // Detachable Curved 30-Round Magazine (animated during Reload Stages 2 & 3!)
  const magazine = new THREE.Group();
  const magBasePos = new THREE.Vector3(0, -0.105, -0.04);
  magazine.position.copy(magBasePos);

  const magUpper = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.085, 0.058), mats.mattePolymer);
  magUpper.position.set(0, 0.02, 0);
  magazine.add(magUpper);

  const magLower = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.085, 0.058), mats.mattePolymer);
  magLower.position.set(0, -0.05, -0.012);
  magLower.rotation.x = -0.18;
  magazine.add(magLower);

  const magFloorplate = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.012, 0.064), mats.fdePolymer);
  magFloorplate.position.set(0, -0.095, -0.022);
  magFloorplate.rotation.x = -0.18;
  magazine.add(magFloorplate);

  root.add(magazine);

  // Tactical Gloved Hands gripping the M416
  const rightHand = buildTacticalGlovedHand('right', mats, 'rifle-grip');
  rightHand.position.set(0.028, -0.098, 0.115);
  rightHand.rotation.set(0.18, -0.08, -0.06);
  root.add(rightHand);

  const leftHand = buildTacticalGlovedHand('left', mats, 'rifle-foregrip');
  const leftHandBasePos = new THREE.Vector3(-0.042, -0.022, -0.21);
  leftHand.position.copy(leftHandBasePos);
  leftHand.rotation.set(-0.06, 0.25, 0.35);
  root.add(leftHand);

  return {
    id: 'm416',
    root,
    magazine,
    magazineBasePos: magBasePos,
    boltOrSlide,
    boltBasePos,
    boltTravelZ: 0.075,
    leftHand,
    leftHandBasePos,
    muzzleLocalPos: new THREE.Vector3(0, 0.022, -0.63),
    ejectLocalPos: new THREE.Vector3(0.042, 0.02, 0.005),
    hipPos: new THREE.Vector3(0.24, -0.22, -0.44),
    hipRot: new THREE.Euler(0.02, 0.075, -0.04),
    adsPos: new THREE.Vector3(0, -0.092, -0.29),
    adsRot: new THREE.Euler(0, 0, 0),
    recoilStrength: 1.0,
  };
}

/**
 * 2. P92 Pistol:
 * Sculpted lower alloy/polymer frame, reciprocating top steel slide with rear serrations,
 * inner brushed barrel, glowing tritium 3-dot iron sights, detachable magazine, and gloved hands.
 */
export function buildP92PistolModel(mats: WeaponMaterialLibrary): WeaponRig {
  const root = new THREE.Group();
  root.name = 'P92Pistol';

  // Lower Receiver Frame + Accessory Rail
  const lowerFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.036, 0.028, 0.215),
    mats.mattePolymer,
  );
  lowerFrame.position.set(0, -0.008, -0.045);
  root.add(lowerFrame);

  // Trigger Guard + Curved Trigger
  const guardBottom = new THREE.Mesh(
    new THREE.BoxGeometry(0.014, 0.007, 0.062),
    mats.mattePolymer,
  );
  guardBottom.position.set(0, -0.048, -0.02);
  root.add(guardBottom);

  const guardFront = new THREE.Mesh(
    new THREE.BoxGeometry(0.014, 0.032, 0.008),
    mats.mattePolymer,
  );
  guardFront.position.set(0, -0.032, -0.048);
  root.add(guardFront);

  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.024, 0.008), mats.gunmetalSteel);
  trigger.position.set(0, -0.032, -0.012);
  trigger.rotation.x = -0.3;
  root.add(trigger);

  // Ergonomic Grip + Stippled Grip Panels
  const gripCore = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.115, 0.052), mats.mattePolymer);
  gripCore.position.set(0, -0.076, 0.032);
  gripCore.rotation.x = 0.22;
  root.add(gripCore);

  const gripPanelL = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.09, 0.04), mats.fdePolymer);
  gripPanelL.position.set(-0.018, -0.074, 0.032);
  gripPanelL.rotation.x = 0.22;
  root.add(gripPanelL);

  const gripPanelR = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.09, 0.04), mats.fdePolymer);
  gripPanelR.position.set(0.018, -0.074, 0.032);
  gripPanelR.rotation.x = 0.22;
  root.add(gripPanelR);

  // Inner Chrome/Brushed Steel Barrel (exposed when top slide snaps back!)
  const innerBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0095, 0.0095, 0.205, 14),
    mats.brushedSteel,
  );
  innerBarrel.rotation.x = Math.PI / 2;
  innerBarrel.position.set(0, 0.016, -0.068);
  root.add(innerBarrel);

  // Hammer at rear
  const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.018, 0.016), mats.gunmetalSteel);
  hammer.position.set(0, 0.01, 0.068);
  hammer.rotation.x = -0.35;
  root.add(hammer);

  // Reciprocating Metallic Top Slide (snaps back on fire & racks in Stage 4!)
  const boltOrSlide = new THREE.Group();
  const boltBasePos = new THREE.Vector3(0, 0.02, -0.048);
  boltOrSlide.position.copy(boltBasePos);

  const slideBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.039, 0.036, 0.218),
    mats.gunmetalSteel,
  );
  boltOrSlide.add(slideBody);

  // Rear slide cocking serrations
  for (let i = 0; i < 6; i++) {
    const groove = new THREE.Mesh(
      new THREE.BoxGeometry(0.041, 0.022, 0.003),
      mats.anodizedMetal,
    );
    groove.position.set(0, 0, 0.062 + i * 0.0075);
    boltOrSlide.add(groove);
  }

  // Glowing 3-Dot Tactical Iron Sights (Rear notch + Front post)
  const rearSightL = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.011, 0.014), mats.mattePolymer);
  rearSightL.position.set(-0.01, 0.022, 0.095);
  boltOrSlide.add(rearSightL);

  const rearSightR = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.011, 0.014), mats.mattePolymer);
  rearSightR.position.set(0.01, 0.022, 0.095);
  boltOrSlide.add(rearSightR);

  const rearDotL = new THREE.Mesh(new THREE.CircleGeometry(0.002, 8), mats.tritiumGreen);
  rearDotL.position.set(-0.01, 0.023, 0.103);
  boltOrSlide.add(rearDotL);

  const rearDotR = new THREE.Mesh(new THREE.CircleGeometry(0.002, 8), mats.tritiumGreen);
  rearDotR.position.set(0.01, 0.023, 0.103);
  boltOrSlide.add(rearDotR);

  const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.012, 0.012), mats.mattePolymer);
  frontSight.position.set(0, 0.023, -0.096);
  boltOrSlide.add(frontSight);

  const frontDot = new THREE.Mesh(new THREE.CircleGeometry(0.0022, 8), mats.tritiumGreen);
  frontDot.position.set(0, 0.024, -0.089);
  boltOrSlide.add(frontDot);

  root.add(boltOrSlide);

  // Detachable Pistol Magazine seated in grip heel
  const magazine = new THREE.Group();
  const magBasePos = new THREE.Vector3(0, -0.108, 0.039);
  magazine.position.copy(magBasePos);
  magazine.rotation.x = 0.22;

  const magStick = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.096, 0.036), mats.anodizedMetal);
  magStick.position.set(0, 0.025, 0);
  magazine.add(magStick);

  const magBasepad = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.014, 0.048), mats.mattePolymer);
  magBasepad.position.set(0, -0.026, 0);
  magazine.add(magBasepad);

  root.add(magazine);

  // Two-handed Tactical Gloved Pistol Grip
  const rightHand = buildTacticalGlovedHand('right', mats, 'pistol-grip');
  rightHand.position.set(0.024, -0.072, 0.068);
  rightHand.rotation.set(0.14, -0.06, -0.06);
  root.add(rightHand);

  const leftHand = buildTacticalGlovedHand('left', mats, 'pistol-support');
  const leftHandBasePos = new THREE.Vector3(-0.03, -0.078, 0.056);
  leftHand.position.copy(leftHandBasePos);
  leftHand.rotation.set(0.16, 0.28, 0.2);
  root.add(leftHand);

  return {
    id: 'pistol',
    root,
    magazine,
    magazineBasePos: magBasePos,
    boltOrSlide,
    boltBasePos,
    boltTravelZ: 0.058,
    leftHand,
    leftHandBasePos,
    muzzleLocalPos: new THREE.Vector3(0, 0.018, -0.175),
    ejectLocalPos: new THREE.Vector3(0.026, 0.024, -0.045),
    hipPos: new THREE.Vector3(0.185, -0.165, -0.37),
    hipRot: new THREE.Euler(0.03, 0.08, -0.05),
    adsPos: new THREE.Vector3(0, -0.046, -0.27),
    adsRot: new THREE.Euler(0, 0, 0),
    recoilStrength: 0.78,
  };
}

/** 3. AKM Assault Rifle (lootable upgrade): stamped steel receiver, wood handguard, banana mag. */
export function buildAkmModel(mats: WeaponMaterialLibrary): WeaponRig {
  const rig = buildM416Model(mats);
  rig.id = 'akm';
  rig.root.name = 'AKM';
  rig.recoilStrength = 1.25;

  // Add signature wooden AKM handguard wrap and curved banana magazine extension
  const woodGuard = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.056, 0.21), mats.woodFinish);
  woodGuard.position.set(0, 0.014, -0.22);
  rig.root.add(woodGuard);

  const woodStock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.066, 0.14), mats.woodFinish);
  woodStock.position.set(0, 0.0, 0.27);
  rig.root.add(woodStock);

  const bananaTip = new THREE.Mesh(new THREE.BoxGeometry(0.029, 0.075, 0.056), mats.woodFinish);
  bananaTip.position.set(0, -0.115, -0.036);
  bananaTip.rotation.x = -0.34;
  rig.magazine.add(bananaTip);

  return rig;
}

/** 4. AWM Sniper Rifle (lootable legendary): olive chassis, long fluted barrel, magnified tube optic. */
export function buildAwmModel(mats: WeaponMaterialLibrary): WeaponRig {
  const rig = buildM416Model(mats);
  rig.id = 'awm';
  rig.root.name = 'AWM';
  rig.recoilStrength = 1.7;

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.066, 0.44), mats.awmOlive);
  chassis.position.set(0, 0.012, -0.1);
  rig.root.add(chassis);

  const longBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.014, 0.42, 14),
    mats.gunmetalSteel,
  );
  longBarrel.rotation.x = Math.PI / 2;
  longBarrel.position.set(0, 0.026, -0.54);
  rig.root.add(longBarrel);

  const scopeTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.019, 0.24, 14),
    mats.anodizedMetal,
  );
  scopeTube.rotation.x = Math.PI / 2;
  scopeTube.position.set(0, 0.094, -0.02);
  rig.root.add(scopeTube);

  rig.muzzleLocalPos.set(0, 0.026, -0.77);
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
