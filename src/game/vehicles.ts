import * as THREE from 'three';
import { COLORS } from './constants';
import type { MaterialLibrary } from './materials';
import type { TrafficVariant } from './types';

export interface PlayerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group; // Applies chassis roll & pitch
  wheels: THREE.Object3D[];
  nitroFlames: THREE.Mesh[];
  brakeLightGlow: THREE.PointLight;
  headlightLeft: THREE.SpotLight;
  headlightRight: THREE.SpotLight;
  dispose: () => void;
}

function createWheelAssembly(
  radius: number,
  width: number,
  materials: MaterialLibrary,
  geometriesToTrack: THREE.BufferGeometry[],
): THREE.Group {
  const wheelGroup = new THREE.Group();

  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 16);
  tireGeo.rotateZ(Math.PI / 2);
  geometriesToTrack.push(tireGeo);
  const tire = new THREE.Mesh(tireGeo, materials.tireRubber);
  tire.castShadow = true;
  wheelGroup.add(tire);

  const rimGeo = new THREE.CylinderGeometry(
    radius * 0.62,
    radius * 0.62,
    width + 0.02,
    10,
  );
  rimGeo.rotateZ(Math.PI / 2);
  geometriesToTrack.push(rimGeo);
  const rim = new THREE.Mesh(rimGeo, materials.alloyRim);
  wheelGroup.add(rim);

  const hubBarGeo = new THREE.BoxGeometry(width + 0.04, radius * 1.05, 0.06);
  geometriesToTrack.push(hubBarGeo);
  const spokeA = new THREE.Mesh(hubBarGeo, materials.playerTrim);
  wheelGroup.add(spokeA);

  const spokeB = new THREE.Mesh(hubBarGeo, materials.playerTrim);
  spokeB.rotation.x = Math.PI / 2;
  wheelGroup.add(spokeB);

  return wheelGroup;
}

/**
 * Builds a composite low-poly sports coupe (10+ distinct parts) anchored bottom-center at y = 0,
 * facing forward along -Z.
 */
export function createPlayerCoupe(
  materials: MaterialLibrary,
  isSoftwareGl: boolean,
): PlayerRig {
  const trackedGeos: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // 1. Contact shadow plane grounded slightly above road to avoid Z-fighting
  const shadowGeo = new THREE.PlaneGeometry(2.55, 5.1);
  shadowGeo.rotateX(-Math.PI / 2);
  trackedGeos.push(shadowGeo);
  const shadowMesh = new THREE.Mesh(shadowGeo, materials.contactShadow);
  shadowMesh.position.set(0, 0.03, 0);
  root.add(shadowMesh);

  // 2. Sculpted lower sports chassis (extruded side profile for sleek wedge silhouette)
  const sideProfile = new THREE.Shape();
  sideProfile.moveTo(-2.22, 0.28); // Front chin
  sideProfile.lineTo(-2.12, 0.66); // Low nose
  sideProfile.lineTo(-1.05, 0.84); // Hood cowl
  sideProfile.lineTo(-0.32, 1.24); // Windshield crest
  sideProfile.lineTo(0.88, 1.22); // Fastback roof
  sideProfile.lineTo(1.98, 0.9); // Rear deck
  sideProfile.lineTo(2.24, 0.78); // Tail lip
  sideProfile.lineTo(2.18, 0.3); // Rear diffuser
  sideProfile.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(sideProfile, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  // Extrude is in XY with depth along +Z -> rotate so profile X maps to -Z (nose at -Z)
  bodyGeo.translate(0, 0, -0.86);
  bodyGeo.rotateY(-Math.PI / 2);
  trackedGeos.push(bodyGeo);

  const mainBody = new THREE.Mesh(bodyGeo, materials.playerPaint);
  mainBody.castShadow = !isSoftwareGl;
  mainBody.receiveShadow = true;
  bodyPivot.add(mainBody);

  // 3. Smoked greenhouse canopy inset
  const cabinGeo = new THREE.BoxGeometry(1.52, 0.44, 1.85);
  trackedGeos.push(cabinGeo);
  const cabin = new THREE.Mesh(cabinGeo, materials.glassDark);
  cabin.position.set(0, 1.03, 0.18);
  bodyPivot.add(cabin);

  // Sloped front windshield glass
  const windshieldGeo = new THREE.BoxGeometry(1.5, 0.08, 1.02);
  trackedGeos.push(windshieldGeo);
  const windshield = new THREE.Mesh(windshieldGeo, materials.glassDark);
  windshield.position.set(0, 1.02, -0.78);
  windshield.rotation.x = 0.47;
  bodyPivot.add(windshield);

  // Sloped rear fastback louver glass
  const rearGlassGeo = new THREE.BoxGeometry(1.48, 0.08, 1.15);
  trackedGeos.push(rearGlassGeo);
  const rearGlass = new THREE.Mesh(rearGlassGeo, materials.glassDark);
  rearGlass.position.set(0, 1.04, 1.18);
  rearGlass.rotation.x = -0.34;
  bodyPivot.add(rearGlass);

  // 4. Lower front splitter, side skirts, and rear diffuser
  const splitterGeo = new THREE.BoxGeometry(1.94, 0.12, 0.45);
  trackedGeos.push(splitterGeo);
  const splitter = new THREE.Mesh(splitterGeo, materials.playerTrim);
  splitter.position.set(0, 0.24, -2.08);
  bodyPivot.add(splitter);

  const skirtGeo = new THREE.BoxGeometry(1.98, 0.14, 2.3);
  trackedGeos.push(skirtGeo);
  const skirts = new THREE.Mesh(skirtGeo, materials.playerTrim);
  skirts.position.set(0, 0.26, 0.02);
  bodyPivot.add(skirts);

  const diffuserGeo = new THREE.BoxGeometry(1.86, 0.2, 0.35);
  trackedGeos.push(diffuserGeo);
  const diffuser = new THREE.Mesh(diffuserGeo, materials.playerTrim);
  diffuser.position.set(0, 0.29, 2.12);
  bodyPivot.add(diffuser);

  // 5. Rear GT wing spoiler + dual struts
  const wingGeo = new THREE.BoxGeometry(1.92, 0.07, 0.34);
  trackedGeos.push(wingGeo);
  const wing = new THREE.Mesh(wingGeo, materials.playerTrim);
  wing.position.set(0, 1.16, 2.02);
  wing.rotation.x = 0.08;
  wing.castShadow = !isSoftwareGl;
  bodyPivot.add(wing);

  const strutGeo = new THREE.BoxGeometry(0.08, 0.26, 0.18);
  trackedGeos.push(strutGeo);
  for (const sx of [-0.62, 0.62]) {
    const strut = new THREE.Mesh(strutGeo, materials.playerTrim);
    strut.position.set(sx, 1.0, 2.0);
    bodyPivot.add(strut);
  }

  // 6. Crisp white LED headlights + volumetric light cones projected onto road
  const hlGeo = new THREE.BoxGeometry(0.42, 0.13, 0.1);
  trackedGeos.push(hlGeo);
  const coneGeo = new THREE.ConeGeometry(2.5, 22.0, 16, 1, true);
  coneGeo.translate(0, -11.0, 0);
  coneGeo.rotateX(Math.PI / 2);
  trackedGeos.push(coneGeo);

  for (const hx of [-0.66, 0.66]) {
    const lens = new THREE.Mesh(hlGeo, materials.headlightEmissive);
    lens.position.set(hx, 0.56, -2.23);
    bodyPivot.add(lens);

    const beamCone = new THREE.Mesh(coneGeo, materials.headlightCone);
    beamCone.position.set(hx, 0.54, -2.26);
    beamCone.rotation.x = -0.055; // Slight downward pitch toward wet asphalt
    bodyPivot.add(beamCone);
  }

  // Dual real SpotLights casting crisp white pools onto the wet asphalt ahead
  const headlightLeft = new THREE.SpotLight(
    COLORS.HEADLIGHT_WHITE,
    58,
    78,
    Math.PI / 5.2,
    0.62,
    1.35,
  );
  headlightLeft.position.set(-0.68, 0.72, -2.2);
  headlightLeft.target.position.set(-0.85, 0.0, -34.0);
  bodyPivot.add(headlightLeft);
  bodyPivot.add(headlightLeft.target);

  const headlightRight = new THREE.SpotLight(
    COLORS.HEADLIGHT_WHITE,
    58,
    78,
    Math.PI / 5.2,
    0.62,
    1.35,
  );
  headlightRight.position.set(0.68, 0.72, -2.2);
  headlightRight.target.position.set(0.85, 0.0, -34.0);
  bodyPivot.add(headlightRight);
  bodyPivot.add(headlightRight.target);

  // 7. Full-width crimson taillight bar + brake glow point light
  const tlBarGeo = new THREE.BoxGeometry(1.74, 0.11, 0.08);
  trackedGeos.push(tlBarGeo);
  const tlBar = new THREE.Mesh(tlBarGeo, materials.playerTaillight);
  tlBar.position.set(0, 0.72, 2.26);
  bodyPivot.add(tlBar);

  const brakeLightGlow = new THREE.PointLight(COLORS.BRAKE_GLOW, 2.4, 9.5, 2.0);
  brakeLightGlow.position.set(0, 0.72, 2.65);
  bodyPivot.add(brakeLightGlow);

  // 8. Twin exhaust tips + animated Nitro Boost flames
  const exhaustGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.2, 10);
  exhaustGeo.rotateX(Math.PI / 2);
  trackedGeos.push(exhaustGeo);

  const flameGeo = new THREE.ConeGeometry(0.14, 1.35, 10);
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.68);
  trackedGeos.push(flameGeo);

  const nitroFlames: THREE.Mesh[] = [];
  for (const ex of [-0.46, 0.46]) {
    const tip = new THREE.Mesh(exhaustGeo, materials.alloyRim);
    tip.position.set(ex, 0.3, 2.25);
    bodyPivot.add(tip);

    const flame = new THREE.Mesh(flameGeo, materials.nitroFlame);
    flame.position.set(ex, 0.3, 2.3);
    flame.visible = false;
    bodyPivot.add(flame);
    nitroFlames.push(flame);
  }

  // 9. Four spinning wheels anchored cleanly to road level (radius 0.36 -> center y = 0.36)
  const wheels: THREE.Object3D[] = [];
  const wheelCoords: Array<[number, number, number]> = [
    [-0.92, 0.36, -1.36],
    [0.92, 0.36, -1.36],
    [-0.94, 0.36, 1.32],
    [0.94, 0.36, 1.32],
  ];
  for (const [wx, wy, wz] of wheelCoords) {
    const wheel = createWheelAssembly(0.36, 0.28, materials, trackedGeos);
    wheel.position.set(wx, wy, wz);
    root.add(wheel);
    wheels.push(wheel);
  }

  return {
    root,
    bodyPivot,
    wheels,
    nitroFlames,
    brakeLightGlow,
    headlightLeft,
    headlightRight,
    dispose: () => {
      for (const g of trackedGeos) g.dispose();
    },
  };
}

export interface TrafficMeshBundle {
  mesh: THREE.Group;
  wheels: THREE.Object3D[];
  halfWidth: number;
  halfLength: number;
  dispose: () => void;
}

/**
 * Builds a composite procedural traffic vehicle (sedan, suv, or coupe) facing -Z locally.
 * Oncoming cars rotate Y by Math.PI so their bright white headlights face the player through the fog.
 */
export function createTrafficMesh(
  variant: TrafficVariant,
  paintMaterial: THREE.Material,
  materials: MaterialLibrary,
  isSoftwareGl: boolean,
): TrafficMeshBundle {
  const trackedGeos: THREE.BufferGeometry[] = [];
  const group = new THREE.Group();

  const dims =
    variant === 'suv'
      ? { w: 2.08, h: 0.72, l: 4.8, cabH: 0.64, cabL: 2.65, cabZ: 0.28, wheelR: 0.4 }
      : variant === 'coupe'
        ? { w: 1.92, h: 0.56, l: 4.35, cabH: 0.44, cabL: 1.85, cabZ: 0.2, wheelR: 0.35 }
        : { w: 1.96, h: 0.62, l: 4.6, cabH: 0.52, cabL: 2.15, cabZ: 0.16, wheelR: 0.36 };

  // Contact shadow
  const shadowGeo = new THREE.PlaneGeometry(dims.w + 0.5, dims.l + 0.6);
  shadowGeo.rotateX(-Math.PI / 2);
  trackedGeos.push(shadowGeo);
  const shadow = new THREE.Mesh(shadowGeo, materials.contactShadow);
  shadow.position.set(0, 0.03, 0);
  group.add(shadow);

  // Lower chassis
  const lowerGeo = new THREE.BoxGeometry(dims.w, dims.h, dims.l);
  trackedGeos.push(lowerGeo);
  const lower = new THREE.Mesh(lowerGeo, paintMaterial);
  lower.position.set(0, dims.wheelR + dims.h * 0.44, 0);
  lower.castShadow = !isSoftwareGl;
  lower.receiveShadow = true;
  group.add(lower);

  // Front & rear dark bumper trim
  const bumperGeo = new THREE.BoxGeometry(dims.w + 0.04, 0.22, 0.22);
  trackedGeos.push(bumperGeo);
  const frontBumper = new THREE.Mesh(bumperGeo, materials.playerTrim);
  frontBumper.position.set(0, dims.wheelR + 0.05, -dims.l / 2 + 0.02);
  group.add(frontBumper);

  const rearBumper = new THREE.Mesh(bumperGeo, materials.playerTrim);
  rearBumper.position.set(0, dims.wheelR + 0.05, dims.l / 2 - 0.02);
  group.add(rearBumper);

  // Cabin upper body + tinted glass wrap
  const cabGeo = new THREE.BoxGeometry(dims.w * 0.84, dims.cabH, dims.cabL);
  trackedGeos.push(cabGeo);
  const cab = new THREE.Mesh(cabGeo, materials.glassDark);
  cab.position.set(
    0,
    dims.wheelR + dims.h * 0.86 + dims.cabH * 0.42,
    dims.cabZ,
  );
  group.add(cab);

  const roofGeo = new THREE.BoxGeometry(dims.w * 0.8, 0.08, dims.cabL * 0.84);
  trackedGeos.push(roofGeo);
  const roof = new THREE.Mesh(roofGeo, paintMaterial);
  roof.position.set(
    0,
    dims.wheelR + dims.h * 0.86 + dims.cabH * 0.84,
    dims.cabZ + 0.05,
  );
  group.add(roof);

  // Crisp white front headlights + piercing fog halos + short beam cones
  const hlGeo = new THREE.BoxGeometry(0.36, 0.14, 0.08);
  trackedGeos.push(hlGeo);
  const haloGeo = new THREE.PlaneGeometry(1.45, 1.45);
  trackedGeos.push(haloGeo);
  const beamGeo = new THREE.ConeGeometry(1.5, 12.0, 10, 1, true);
  beamGeo.translate(0, -6.0, 0);
  beamGeo.rotateX(Math.PI / 2);
  trackedGeos.push(beamGeo);

  const lightY = dims.wheelR + dims.h * 0.42;
  for (const side of [-1, 1]) {
    const lx = side * (dims.w * 0.34);

    // Front headlight
    const hl = new THREE.Mesh(hlGeo, materials.headlightEmissive);
    hl.position.set(lx, lightY, -dims.l / 2 - 0.02);
    group.add(hl);

    // Front piercing halo (faces -Z so visible from front / oncoming!)
    const hlHalo = new THREE.Mesh(haloGeo, materials.headlightHalo);
    hlHalo.position.set(lx, lightY, -dims.l / 2 - 0.09);
    hlHalo.rotation.y = Math.PI;
    group.add(hlHalo);

    // Subtle oncoming volumetric beam cone
    const cone = new THREE.Mesh(beamGeo, materials.oncomingBeamCone);
    cone.position.set(lx, lightY - 0.02, -dims.l / 2 - 0.1);
    cone.rotation.x = -0.04;
    group.add(cone);

    // Rear taillight
    const tl = new THREE.Mesh(hlGeo, materials.trafficTaillight);
    tl.position.set(lx, lightY + 0.06, dims.l / 2 + 0.02);
    group.add(tl);

    // Rear piercing red fog halo (faces +Z toward player!)
    const tlHalo = new THREE.Mesh(haloGeo, materials.taillightHalo);
    tlHalo.position.set(lx, lightY + 0.06, dims.l / 2 + 0.09);
    group.add(tlHalo);
  }

  // Four wheels
  const wheels: THREE.Object3D[] = [];
  const wheelZ = dims.l * 0.31;
  const wheelX = dims.w * 0.48;
  for (const [wx, wz] of [
    [-wheelX, -wheelZ],
    [wheelX, -wheelZ],
    [-wheelX, wheelZ],
    [wheelX, wheelZ],
  ]) {
    const wheel = createWheelAssembly(dims.wheelR, 0.25, materials, trackedGeos);
    wheel.position.set(wx, dims.wheelR, wz);
    group.add(wheel);
    wheels.push(wheel);
  }

  return {
    mesh: group,
    wheels,
    halfWidth: dims.w * 0.5,
    halfLength: dims.l * 0.5,
    dispose: () => {
      for (const g of trackedGeos) g.dispose();
    },
  };
}
