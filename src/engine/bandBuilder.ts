import * as THREE from 'three';
import { createOrlandoJerseyTexture } from './textures';

export interface BandMemberRig {
  group: THREE.Group;
  upperBody: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  basePos: THREE.Vector3;
  role: 'vocal' | 'lead' | 'rhythm' | 'bass' | 'drums';
}

/**
 * Creates a smooth contoured human torso via LatheGeometry (broad shoulders, tapered waist, natural chest/back).
 */
function createContouredTorsoGeo(widthScale = 1.0, depthScale = 0.62): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.01, -0.34),
    new THREE.Vector2(0.16, -0.33), // hips
    new THREE.Vector2(0.15, -0.18), // waist taper
    new THREE.Vector2(0.185, 0.04), // ribcage
    new THREE.Vector2(0.225, 0.24), // chest / upper back
    new THREE.Vector2(0.20, 0.32),  // collarbone / traps
    new THREE.Vector2(0.085, 0.36), // neck base
    new THREE.Vector2(0.01, 0.37),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.scale(widthScale, 1.0, depthScale);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a real curved electric guitar or bass body via ExtrudeGeometry (Les Paul / modern double-cut silhouette).
 */
function createElectricGuitar(color: string, isBass = false): THREE.Group {
  const g = new THREE.Group();

  const shape = new THREE.Shape();
  shape.moveTo(0, -0.24);
  shape.bezierCurveTo(0.16, -0.24, 0.19, -0.1, 0.15, -0.02);
  shape.bezierCurveTo(0.11, 0.04, 0.12, 0.09, 0.16, 0.15);
  shape.bezierCurveTo(0.18, 0.21, 0.12, 0.25, 0.07, 0.19); // lower horn cutaway
  shape.lineTo(0.04, 0.16);
  shape.lineTo(-0.04, 0.16);
  shape.lineTo(-0.09, 0.24); // upper horn
  shape.bezierCurveTo(-0.15, 0.27, -0.19, 0.19, -0.15, 0.1);
  shape.bezierCurveTo(-0.11, 0.03, -0.13, -0.04, -0.17, -0.1);
  shape.bezierCurveTo(-0.2, -0.18, -0.14, -0.24, 0, -0.24);

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.048,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  extrudeGeo.center();

  const bodyMat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.22,
    metalness: 0.35,
  });
  const body = new THREE.Mesh(extrudeGeo, bodyMat);
  body.castShadow = true;
  g.add(body);

  // Pickguard + twin humbuckers + chrome bridge
  const metalMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.9, roughness: 0.2 });
  const pickupMat = new THREE.MeshStandardMaterial({ color: '#0e0f14', metalness: 0.6, roughness: 0.35 });

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.018), metalMat);
  bridge.position.set(0, -0.1, 0.036);
  g.add(bridge);

  for (const py of [-0.02, 0.07]) {
    const pu = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.042, 0.016), pickupMat);
    pu.position.set(0, py, 0.035);
    g.add(pu);
  }

  // Rosewood fretboard + maple neck
  const neckLen = isBass ? 0.88 : 0.68;
  const neck = new THREE.Mesh(
    new THREE.BoxGeometry(0.056, neckLen, 0.028),
    new THREE.MeshStandardMaterial({ color: '#3b2618', roughness: 0.5 }),
  );
  neck.position.set(0, 0.14 + neckLen / 2, 0.008);
  neck.castShadow = true;
  g.add(neck);

  // Angled headstock + tuning pegs
  const headstock = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.024), bodyMat);
  headstock.position.set(0.012, 0.14 + neckLen + 0.075, 0.002);
  headstock.rotation.z = -0.08;
  g.add(headstock);

  // Strap across shoulder
  const strap = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.016, 6, 18, Math.PI * 1.1),
    new THREE.MeshStandardMaterial({ color: '#111116', roughness: 0.9 }),
  );
  strap.position.set(0.02, 0.12, -0.09);
  strap.rotation.y = Math.PI / 2;
  g.add(strap);

  return g;
}

/**
 * Builds an articulated limb (upper segment + rounded joint + lower segment + hand/shoe).
 */
function createArticulatedLeg(
  pantsMat: THREE.Material,
  skinMat: THREE.Material,
  shoeMat: THREE.Material,
  opts: { shorts?: boolean; kneeBend?: number; hipAngleX?: number; hipAngleZ?: number; kneeBrace?: boolean },
): THREE.Group {
  const hip = new THREE.Group();
  hip.rotation.x = opts.hipAngleX ?? 0;
  hip.rotation.z = opts.hipAngleZ ?? 0;

  const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.34, 6, 10), pantsMat);
  thigh.position.set(0, -0.21, 0);
  thigh.castShadow = true;
  hip.add(thigh);

  const knee = new THREE.Group();
  knee.position.set(0, -0.43, 0);
  knee.rotation.x = opts.kneeBend ?? 0.12;
  hip.add(knee);

  const shinMat = opts.shorts ? skinMat : pantsMat;
  const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.34, 6, 10), shinMat);
  shin.position.set(0, -0.21, 0);
  shin.castShadow = true;
  knee.add(shin);

  if (opts.kneeBrace) {
    const brace = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.076, 0.15, 10),
      new THREE.MeshStandardMaterial({ color: '#111216', roughness: 0.8 }),
    );
    brace.position.set(0, -0.05, 0);
    knee.add(brace);
  }

  // Sneaker / Skate shoe (Vans/Nike era 2011)
  const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.085, 0.24), shoeMat);
  shoe.position.set(0, -0.42, 0.055);
  shoe.castShadow = true;
  knee.add(shoe);

  return hip;
}

function createArticulatedArm(
  sleeveMat: THREE.Material,
  skinMat: THREE.Material,
  opts: { sleeveless?: boolean; elbowBend?: number; shoulderRot?: [number, number, number] },
): THREE.Group {
  const shoulder = new THREE.Group();
  if (opts.shoulderRot) {
    shoulder.rotation.set(...opts.shoulderRot);
  }

  const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), opts.sleeveless ? skinMat : sleeveMat);
  shoulder.add(deltoid);

  const upperArm = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.064, 0.22, 6, 8),
    opts.sleeveless ? skinMat : sleeveMat,
  );
  upperArm.position.set(0, -0.15, 0);
  upperArm.castShadow = true;
  shoulder.add(upperArm);

  const elbow = new THREE.Group();
  elbow.position.set(0, -0.29, 0);
  elbow.rotation.x = opts.elbowBend ?? -0.85;
  shoulder.add(elbow);

  const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.22, 6, 8), skinMat);
  forearm.position.set(0, -0.14, 0);
  forearm.castShadow = true;
  elbow.add(forearm);

  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.054, 8, 8), skinMat);
  hand.position.set(0, -0.29, 0);
  elbow.add(hand);

  return shoulder;
}

/**
 * Builds all 5 A Day to Remember members as anatomically sculpted rock performers
 * wearing their authentic June 9, 2011 Carioca Club outfits!
 */
export function buildADTRBandMembers(scene: THREE.Scene): BandMemberRig[] {
  const members: BandMemberRig[] = [];

  const skinMat = new THREE.MeshStandardMaterial({ color: '#cf9b7a', roughness: 0.72, metalness: 0.04 });
  const tattooedSkinMat = new THREE.MeshStandardMaterial({ color: '#b4876c', roughness: 0.74, metalness: 0.05 });
  const darkJeansMat = new THREE.MeshStandardMaterial({ color: '#13151d', roughness: 0.88 });
  const khakiShortsMat = new THREE.MeshStandardMaterial({ color: '#8d7b5e', roughness: 0.86 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.75 });
  const hairDarkMat = new THREE.MeshStandardMaterial({ color: '#181412', roughness: 0.92 });
  const hairBrownMat = new THREE.MeshStandardMaterial({ color: '#3b2b20', roughness: 0.9 });
  const orlandoTex = createOrlandoJerseyTexture();

  const buildMember = (cfg: {
    role: BandMemberRig['role'];
    pos: [number, number, number];
    torsoMat: THREE.Material;
    legsMat: THREE.Material;
    shorts?: boolean;
    sleeveless?: boolean;
    kneeBrace?: boolean;
    guitarColor?: string;
    isBass?: boolean;
    hasMic?: boolean;
    seated?: boolean;
    hairMat?: THREE.Material;
    beard?: boolean;
    stanceSpread?: number;
  }): BandMemberRig => {
    const group = new THREE.Group();
    group.position.set(...cfg.pos);

    const spread = cfg.stanceSpread ?? 0.19;
    const pelvisY = cfg.seated ? 0.64 : 0.88;

    // Pelvis / Belt
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.14, 12), cfg.legsMat);
    pelvis.scale.set(1.12, 1, 0.7);
    pelvis.position.set(0, pelvisY, 0);
    group.add(pelvis);

    // Legs in athletic rock power stance (or seated for Alex on drums)
    const legL = createArticulatedLeg(cfg.legsMat, cfg.sleeveless ? tattooedSkinMat : skinMat, shoeMat, {
      shorts: cfg.shorts,
      hipAngleX: cfg.seated ? -1.15 : cfg.role === 'vocal' ? -0.45 : -0.1,
      hipAngleZ: cfg.seated ? 0.15 : -0.16,
      kneeBend: cfg.seated ? 1.25 : cfg.role === 'vocal' ? 0.68 : 0.22,
      kneeBrace: cfg.kneeBrace,
    });
    legL.position.set(-spread, pelvisY - 0.02, 0);
    group.add(legL);

    const legR = createArticulatedLeg(cfg.legsMat, cfg.sleeveless ? tattooedSkinMat : skinMat, shoeMat, {
      shorts: cfg.shorts,
      hipAngleX: cfg.seated ? -1.15 : 0.12,
      hipAngleZ: cfg.seated ? -0.15 : 0.18,
      kneeBend: cfg.seated ? 1.25 : 0.18,
    });
    legR.position.set(spread, pelvisY - 0.02, 0);
    group.add(legR);

    // Upper body pivot (allows realistic forward rock lean & headbanging)
    const upperBody = new THREE.Group();
    upperBody.position.set(0, pelvisY + 0.06, 0);
    group.add(upperBody);

    const torsoGeo = createContouredTorsoGeo(cfg.role === 'vocal' || cfg.role === 'lead' ? 1.15 : 1.04, 0.66);
    const torso = new THREE.Mesh(torsoGeo, cfg.torsoMat);
    torso.position.set(0, 0.34, 0);
    torso.castShadow = true;
    upperBody.add(torso);

    // Neck + sculpted head + hair + optional beard (Jeremy)
    const head = new THREE.Group();
    head.position.set(0, 0.74, 0.02);
    upperBody.add(head);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.12, 10), skinMat);
    neck.position.set(0, -0.02, 0);
    head.add(neck);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.122, 14, 12), skinMat);
    cranium.scale.set(0.92, 1.1, 0.98);
    cranium.position.set(0, 0.1, 0);
    cranium.castShadow = true;
    head.add(cranium);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      cfg.hairMat ?? hairDarkMat,
    );
    hair.scale.set(0.96, 1.06, 1.04);
    hair.position.set(0, 0.12, -0.015);
    head.add(hair);

    if (cfg.beard) {
      const beard = new THREE.Mesh(
        new THREE.SphereGeometry(0.118, 10, 8, 0, Math.PI * 2, Math.PI * 0.58, Math.PI * 0.42),
        hairDarkMat,
      );
      beard.scale.set(0.94, 0.95, 1.02);
      beard.position.set(0, 0.08, 0.015);
      head.add(beard);
    }

    // Articulated arms positioned accurately for guitar / mic / drums
    const armSkin = cfg.sleeveless ? tattooedSkinMat : skinMat;
    const isInstrument = Boolean(cfg.guitarColor);

    const leftArm = createArticulatedArm(cfg.torsoMat, armSkin, {
      sleeveless: cfg.sleeveless,
      shoulderRot: isInstrument
        ? [-0.55, 0.15, 0.32]
        : cfg.role === 'vocal'
          ? [-0.65, 0, 0.75]
          : [-0.85, 0, 0.2],
      elbowBend: isInstrument ? -0.92 : -0.65,
    });
    leftArm.position.set(-0.24, 0.62, 0.02);
    upperBody.add(leftArm);

    const rightArm = createArticulatedArm(cfg.torsoMat, armSkin, {
      sleeveless: cfg.sleeveless,
      shoulderRot: isInstrument
        ? [-0.45, -0.15, -0.22]
        : cfg.role === 'vocal'
          ? [-1.15, -0.35, -0.15]
          : [-0.85, 0, -0.2],
      elbowBend: isInstrument ? -1.12 : cfg.role === 'vocal' ? -1.35 : -0.7,
    });
    rightArm.position.set(0.24, 0.62, 0.02);
    upperBody.add(rightArm);

    // Sculpted guitar or bass strapped naturally across waist/chest!
    if (cfg.guitarColor) {
      const guitar = createElectricGuitar(cfg.guitarColor, cfg.isBass);
      guitar.position.set(0.06, 0.24, 0.18);
      guitar.rotation.set(0.08, 0.08, 1.18);
      upperBody.add(guitar);
    }

    // Vocal microphone held right at Jeremy's mouth
    if (cfg.hasMic) {
      const micGroup = new THREE.Group();
      const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.014, 0.19, 8),
        new THREE.MeshStandardMaterial({ color: '#1f232e', metalness: 0.75, roughness: 0.3 }),
      );
      micGroup.add(handle);
      const grille = new THREE.Mesh(
        new THREE.SphereGeometry(0.026, 10, 10),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.9, roughness: 0.2 }),
      );
      grille.position.y = 0.105;
      micGroup.add(grille);
      micGroup.position.set(0.02, 0.78, 0.22);
      micGroup.rotation.x = 1.15;
      upperBody.add(micGroup);
    }

    // Drumsticks for Alex
    if (cfg.role === 'drums') {
      const stickMat = new THREE.MeshStandardMaterial({ color: '#e7cfa6', roughness: 0.6 });
      const sL = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.38, 6), stickMat);
      sL.position.set(0, -0.32, 0.16);
      sL.rotation.x = 1.15;
      leftArm.add(sL);
      const sR = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.38, 6), stickMat);
      sR.position.set(0, -0.32, 0.16);
      sR.rotation.x = 1.15;
      rightArm.add(sR);
    }

    scene.add(group);
    return {
      group,
      upperBody,
      head,
      leftArm,
      rightArm,
      basePos: new THREE.Vector3(...cfg.pos),
      role: cfg.role,
    };
  };

  // 1. Jeremy McKinnon (Center front, black tee, bearded, stomping front monitor!)
  members.push(
    buildMember({
      role: 'vocal',
      pos: [0.25, 1.35, -0.25],
      torsoMat: new THREE.MeshStandardMaterial({ color: '#14151c', roughness: 0.85 }),
      legsMat: darkJeansMat,
      hasMic: true,
      beard: true,
      stanceSpread: 0.24,
    }),
  );

  // 2. Kevin Skaff (Stage left / viewer's right — iconic ORLANDO #12 sleeveless jersey + khaki cargo shorts + knee brace!)
  members.push(
    buildMember({
      role: 'lead',
      pos: [2.75, 1.35, -1.1],
      torsoMat: new THREE.MeshStandardMaterial({ map: orlandoTex, roughness: 0.72 }),
      legsMat: khakiShortsMat,
      shorts: true,
      sleeveless: true,
      kneeBrace: true,
      guitarColor: '#171922',
      hairMat: hairBrownMat,
      stanceSpread: 0.24,
    }),
  );

  // 3. Neil Westfall (Stage right / viewer's left — dark shirt + white Les Paul!)
  members.push(
    buildMember({
      role: 'rhythm',
      pos: [-3.1, 1.35, -1.25],
      torsoMat: new THREE.MeshStandardMaterial({ color: '#1f212b', roughness: 0.85 }),
      legsMat: darkJeansMat,
      guitarColor: '#f1f5f9',
      stanceSpread: 0.22,
    }),
  );

  // 4. Joshua Woodard (Center-left — crisp white t-shirt + bass!)
  members.push(
    buildMember({
      role: 'bass',
      pos: [-1.4, 1.35, -2.5],
      torsoMat: new THREE.MeshStandardMaterial({ color: '#dce3ee', roughness: 0.86 }),
      legsMat: darkJeansMat,
      guitarColor: '#25262e',
      isBass: true,
      hairMat: hairBrownMat,
    }),
  );

  // 5. Alex Shelnutt (Seated behind drum kit on center riser)
  members.push(
    buildMember({
      role: 'drums',
      pos: [0, 1.87, -5.05],
      torsoMat: new THREE.MeshStandardMaterial({ color: '#171921', roughness: 0.86 }),
      legsMat: darkJeansMat,
      seated: true,
    }),
  );

  return members;
}

/**
 * Creates a smooth sculpted human silhouette upper-body geometry (broad shoulders + neck + head)
 * for realistic backlit crowd silhouettes instead of rigid bowling-pin capsules.
 */
export function createCrowdSilhouetteGeo(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.18, 0.04),  // waist
    new THREE.Vector2(0.24, 0.36),  // broad shoulders
    new THREE.Vector2(0.19, 0.48),  // shoulder slope
    new THREE.Vector2(0.075, 0.54), // neck
    new THREE.Vector2(0.115, 0.62), // chin/jaw
    new THREE.Vector2(0.135, 0.74), // cranium
    new THREE.Vector2(0.10, 0.85),  // hair crown
    new THREE.Vector2(0.01, 0.88),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  geo.scale(1.08, 1.0, 0.62);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates an organic raised hand + forearm silhouette (curved elbow + flared devil horns/hand silhouette).
 */
export function createCrowdHandGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.028, 0);
  shape.lineTo(-0.032, 0.32);
  // Subtle natural human hand / rock-horns silhouette
  shape.lineTo(-0.048, 0.42);
  shape.lineTo(-0.036, 0.48);
  shape.lineTo(-0.018, 0.42);
  shape.lineTo(0.016, 0.42);
  shape.lineTo(0.034, 0.48);
  shape.lineTo(0.046, 0.42);
  shape.lineTo(0.032, 0.32);
  shape.lineTo(0.028, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.032,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -0.016);
  return geo;
}
