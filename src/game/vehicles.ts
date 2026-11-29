import * as THREE from 'three';
import { COLORS } from './constants';
import type { MaterialLibrary } from './materials';
import type { TrafficVariant } from './types';

export interface PlayerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  wheels: THREE.Object3D[];
  nitroFlames: THREE.Mesh[];
  brakeLightGlow: THREE.PointLight;
  headlightLeft: THREE.SpotLight;
  headlightRight: THREE.SpotLight;
  dispose: () => void;
}

function createDetailedWheel(
  radius: number,
  width: number,
  includeCaliper: boolean,
  materials: MaterialLibrary,
  geometriesToTrack: THREE.BufferGeometry[],
): THREE.Group {
  const wheelGroup = new THREE.Group();

  // Outer tire sidewall
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 20);
  tireGeo.rotateZ(Math.PI / 2);
  geometriesToTrack.push(tireGeo);
  const tire = new THREE.Mesh(tireGeo, materials.tireRubber);
  tire.castShadow = true;
  wheelGroup.add(tire);

  // Recessed metallic dish rim
  const rimOuterGeo = new THREE.CylinderGeometry(
    radius * 0.68,
    radius * 0.68,
    width + 0.015,
    14,
  );
  rimOuterGeo.rotateZ(Math.PI / 2);
  geometriesToTrack.push(rimOuterGeo);
  const rimOuter = new THREE.Mesh(rimOuterGeo, materials.alloyRim);
  wheelGroup.add(rimOuter);

  const hubCoreGeo = new THREE.CylinderGeometry(
    radius * 0.56,
    radius * 0.56,
    width + 0.025,
    12,
  );
  hubCoreGeo.rotateZ(Math.PI / 2);
  geometriesToTrack.push(hubCoreGeo);
  const hubCore = new THREE.Mesh(hubCoreGeo, materials.grilleDark);
  wheelGroup.add(hubCore);

  // 5-spoke star alloy pattern
  const spokeGeo = new THREE.BoxGeometry(width + 0.036, radius * 1.24, 0.045);
  geometriesToTrack.push(spokeGeo);
  for (let s = 0; s < 5; s++) {
    const spoke = new THREE.Mesh(spokeGeo, materials.alloyRim);
    spoke.rotation.x = (s * Math.PI) / 5;
    wheelGroup.add(spoke);
  }

  // Painted sports brake caliper peeking behind spokes
  if (includeCaliper) {
    const calGeo = new THREE.BoxGeometry(width * 0.6, radius * 0.44, radius * 0.34);
    geometriesToTrack.push(calGeo);
    const caliper = new THREE.Mesh(calGeo, materials.brakeCaliper);
    caliper.position.set(0, 0.06, -radius * 0.25);
    wheelGroup.add(caliper);
  }

  return wheelGroup;
}

/**
 * High-detail sculpted procedural sports coupe with flared fender arches, side mirrors,
 * recessed front intake, brake calipers, multi-element LED headlights, wet-asphalt tail glow,
 * and dual-core nitro exhaust flames.
 */
export function createPlayerCoupe(
  materials: MaterialLibrary,
  isSoftwareGl: boolean,
): PlayerRig {
  const trackedGeos: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // 1. Soft grounded contact shadow + wet-asphalt crimson taillight reflection pool
  const shadowGeo = new THREE.PlaneGeometry(2.6, 5.2);
  shadowGeo.rotateX(-Math.PI / 2);
  trackedGeos.push(shadowGeo);
  const shadowMesh = new THREE.Mesh(shadowGeo, materials.contactShadow);
  shadowMesh.position.set(0, 0.028, 0);
  root.add(shadowMesh);

  const tailReflectGeo = new THREE.PlaneGeometry(3.4, 4.6);
  tailReflectGeo.rotateX(-Math.PI / 2);
  trackedGeos.push(tailReflectGeo);
  const tailReflect = new THREE.Mesh(
    tailReflectGeo,
    materials.playerRoadReflectRed,
  );
  tailReflect.position.set(0, 0.034, 3.6);
  root.add(tailReflect);

  // 2. Sculpted sports coupe profile (beveled fastback extrusion)
  const sideProfile = new THREE.Shape();
  sideProfile.moveTo(-2.26, 0.26); // Chin splitter
  sideProfile.lineTo(-2.16, 0.62); // Nose tip
  sideProfile.lineTo(-1.12, 0.84); // Sculpted hood
  sideProfile.lineTo(-0.34, 1.24); // A-pillar crest
  sideProfile.lineTo(0.84, 1.22); // Roofline
  sideProfile.lineTo(1.94, 0.91); // Rear fastback deck
  sideProfile.lineTo(2.24, 0.79); // Ducktail lip
  sideProfile.lineTo(2.18, 0.28); // Diffuser cut
  sideProfile.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(sideProfile, {
    depth: 1.7,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.09,
    bevelSegments: 3,
  });
  bodyGeo.translate(0, 0, -0.85);
  bodyGeo.rotateY(-Math.PI / 2);
  trackedGeos.push(bodyGeo);

  const mainBody = new THREE.Mesh(bodyGeo, materials.playerPaint);
  mainBody.castShadow = !isSoftwareGl;
  mainBody.receiveShadow = true;
  bodyPivot.add(mainBody);

  // Flared front & rear fender arches
  const archGeo = new THREE.BoxGeometry(0.18, 0.44, 0.98);
  trackedGeos.push(archGeo);
  for (const sx of [-0.92, 0.92]) {
    for (const sz of [-1.36, 1.32]) {
      const arch = new THREE.Mesh(archGeo, materials.playerPaint);
      arch.position.set(sx, 0.56, sz);
      bodyPivot.add(arch);
    }
  }

  // 3. Smoked cabin greenhouse, sloped front/rear glass & side mirrors
  const cabinGeo = new THREE.BoxGeometry(1.5, 0.44, 1.82);
  trackedGeos.push(cabinGeo);
  const cabin = new THREE.Mesh(cabinGeo, materials.glassDark);
  cabin.position.set(0, 1.03, 0.16);
  bodyPivot.add(cabin);

  const windshieldGeo = new THREE.BoxGeometry(1.48, 0.06, 1.04);
  trackedGeos.push(windshieldGeo);
  const windshield = new THREE.Mesh(windshieldGeo, materials.glassDark);
  windshield.position.set(0, 1.02, -0.79);
  windshield.rotation.x = 0.47;
  bodyPivot.add(windshield);

  const rearGlassGeo = new THREE.BoxGeometry(1.46, 0.06, 1.18);
  trackedGeos.push(rearGlassGeo);
  const rearGlass = new THREE.Mesh(rearGlassGeo, materials.glassDark);
  rearGlass.position.set(0, 1.04, 1.18);
  rearGlass.rotation.x = -0.33;
  bodyPivot.add(rearGlass);

  // Twin aerodynamic side mirrors
  const mirrorArmGeo = new THREE.BoxGeometry(0.18, 0.05, 0.08);
  const mirrorCapGeo = new THREE.BoxGeometry(0.22, 0.11, 0.16);
  trackedGeos.push(mirrorArmGeo, mirrorCapGeo);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(mirrorArmGeo, materials.playerTrim);
    arm.position.set(side * 0.9, 0.9, -0.58);
    bodyPivot.add(arm);
    const cap = new THREE.Mesh(mirrorCapGeo, materials.playerPaint);
    cap.position.set(side * 1.02, 0.93, -0.56);
    cap.rotation.y = side * -0.18;
    bodyPivot.add(cap);
  }

  // 4. Recessed front intake grille, front aero splitter, side skirts & quad-fin diffuser
  const grilleGeo = new THREE.BoxGeometry(1.38, 0.22, 0.14);
  trackedGeos.push(grilleGeo);
  const grille = new THREE.Mesh(grilleGeo, materials.grilleDark);
  grille.position.set(0, 0.41, -2.23);
  bodyPivot.add(grille);

  const splitterGeo = new THREE.BoxGeometry(1.98, 0.09, 0.46);
  trackedGeos.push(splitterGeo);
  const splitter = new THREE.Mesh(splitterGeo, materials.playerTrim);
  splitter.position.set(0, 0.23, -2.1);
  bodyPivot.add(splitter);

  const skirtGeo = new THREE.BoxGeometry(2.0, 0.12, 2.34);
  trackedGeos.push(skirtGeo);
  const skirts = new THREE.Mesh(skirtGeo, materials.playerTrim);
  skirts.position.set(0, 0.24, 0.02);
  bodyPivot.add(skirts);

  const diffuserGeo = new THREE.BoxGeometry(1.88, 0.22, 0.36);
  trackedGeos.push(diffuserGeo);
  const diffuser = new THREE.Mesh(diffuserGeo, materials.grilleDark);
  diffuser.position.set(0, 0.29, 2.13);
  bodyPivot.add(diffuser);

  const finGeo = new THREE.BoxGeometry(0.04, 0.18, 0.32);
  trackedGeos.push(finGeo);
  for (const fx of [-0.42, -0.14, 0.14, 0.42]) {
    const fin = new THREE.Mesh(finGeo, materials.playerTrim);
    fin.position.set(fx, 0.27, 2.2);
    bodyPivot.add(fin);
  }

  // 5. Rear GT Wing Spoiler with endplates
  const wingGeo = new THREE.BoxGeometry(1.94, 0.06, 0.34);
  const endplateGeo = new THREE.BoxGeometry(0.04, 0.22, 0.42);
  const strutGeo = new THREE.BoxGeometry(0.07, 0.27, 0.18);
  trackedGeos.push(wingGeo, endplateGeo, strutGeo);

  const wing = new THREE.Mesh(wingGeo, materials.playerTrim);
  wing.position.set(0, 1.18, 2.02);
  wing.rotation.x = 0.08;
  wing.castShadow = !isSoftwareGl;
  bodyPivot.add(wing);

  for (const side of [-1, 1]) {
    const ep = new THREE.Mesh(endplateGeo, materials.playerPaint);
    ep.position.set(side * 0.98, 1.18, 2.02);
    bodyPivot.add(ep);

    const strut = new THREE.Mesh(strutGeo, materials.playerTrim);
    strut.position.set(side * 0.6, 1.02, 2.0);
    bodyPivot.add(strut);
  }

  // 6. Multi-chamber crisp white LED headlights + volumetric light cones + real SpotLights
  const hlHousingGeo = new THREE.BoxGeometry(0.48, 0.16, 0.12);
  const hlDrlGeo = new THREE.BoxGeometry(0.42, 0.055, 0.09);
  const coneGeo = new THREE.ConeGeometry(2.6, 24.0, 16, 1, true);
  coneGeo.translate(0, -12.0, 0);
  coneGeo.rotateX(Math.PI / 2);
  trackedGeos.push(hlHousingGeo, hlDrlGeo, coneGeo);

  for (const hx of [-0.67, 0.67]) {
    const housing = new THREE.Mesh(hlHousingGeo, materials.grilleDark);
    housing.position.set(hx, 0.56, -2.21);
    bodyPivot.add(housing);

    const lens = new THREE.Mesh(hlDrlGeo, materials.headlightEmissive);
    lens.position.set(hx, 0.57, -2.26);
    bodyPivot.add(lens);

    const beamCone = new THREE.Mesh(coneGeo, materials.headlightCone);
    beamCone.position.set(hx, 0.55, -2.28);
    beamCone.rotation.x = -0.052;
    bodyPivot.add(beamCone);
  }

  const headlightLeft = new THREE.SpotLight(
    COLORS.HEADLIGHT_WHITE,
    68,
    88,
    Math.PI / 5.0,
    0.64,
    1.3,
  );
  headlightLeft.position.set(-0.68, 0.72, -2.2);
  headlightLeft.target.position.set(-0.85, 0.0, -38.0);
  bodyPivot.add(headlightLeft);
  bodyPivot.add(headlightLeft.target);

  const headlightRight = new THREE.SpotLight(
    COLORS.HEADLIGHT_WHITE,
    68,
    88,
    Math.PI / 5.0,
    0.64,
    1.3,
  );
  headlightRight.position.set(0.68, 0.72, -2.2);
  headlightRight.target.position.set(0.85, 0.0, -38.0);
  bodyPivot.add(headlightRight);
  bodyPivot.add(headlightRight.target);

  // 7. Segmented crystalline crimson taillight bar + illuminated license plate recess
  const tlHousingGeo = new THREE.BoxGeometry(1.82, 0.16, 0.1);
  const tlBarGeo = new THREE.BoxGeometry(1.72, 0.085, 0.07);
  const plateGeo = new THREE.BoxGeometry(0.46, 0.13, 0.04);
  trackedGeos.push(tlHousingGeo, tlBarGeo, plateGeo);

  const tlHousing = new THREE.Mesh(tlHousingGeo, materials.grilleDark);
  tlHousing.position.set(0, 0.72, 2.23);
  bodyPivot.add(tlHousing);

  const tlBar = new THREE.Mesh(tlBarGeo, materials.playerTaillight);
  tlBar.position.set(0, 0.72, 2.28);
  bodyPivot.add(tlBar);

  const plate = new THREE.Mesh(plateGeo, materials.plateGlow);
  plate.position.set(0, 0.52, 2.25);
  bodyPivot.add(plate);

  const brakeLightGlow = new THREE.PointLight(COLORS.BRAKE_GLOW, 2.8, 12.0, 1.8);
  brakeLightGlow.position.set(0, 0.74, 2.75);
  bodyPivot.add(brakeLightGlow);

  // 8. Twin chrome exhaust tips + dual-layer cyan/white nitro boost flames
  const exhaustGeo = new THREE.CylinderGeometry(0.085, 0.095, 0.24, 12);
  exhaustGeo.rotateX(Math.PI / 2);
  const outerFlameGeo = new THREE.ConeGeometry(0.15, 1.5, 10);
  outerFlameGeo.rotateX(Math.PI / 2);
  outerFlameGeo.translate(0, 0, 0.75);
  const coreFlameGeo = new THREE.ConeGeometry(0.08, 0.95, 8);
  coreFlameGeo.rotateX(Math.PI / 2);
  coreFlameGeo.translate(0, 0, 0.48);
  trackedGeos.push(exhaustGeo, outerFlameGeo, coreFlameGeo);

  const nitroFlames: THREE.Mesh[] = [];
  for (const ex of [-0.58, 0.58]) {
    const tip = new THREE.Mesh(exhaustGeo, materials.chromeAccent);
    tip.position.set(ex, 0.29, 2.26);
    bodyPivot.add(tip);

    const outerFlame = new THREE.Mesh(outerFlameGeo, materials.nitroFlameOuter);
    outerFlame.position.set(ex, 0.29, 2.32);
    outerFlame.visible = false;
    bodyPivot.add(outerFlame);

    const coreFlame = new THREE.Mesh(coreFlameGeo, materials.nitroFlameCore);
    coreFlame.position.set(0, 0, 0);
    outerFlame.add(coreFlame);

    nitroFlames.push(outerFlame);
  }

  // 9. Four detailed 5-spoke wheels with visible crimson brake calipers
  const wheels: THREE.Object3D[] = [];
  const wheelCoords: Array<[number, number, number]> = [
    [-0.93, 0.36, -1.36],
    [0.93, 0.36, -1.36],
    [-0.95, 0.36, 1.32],
    [0.95, 0.36, 1.32],
  ];
  for (const [wx, wy, wz] of wheelCoords) {
    const wheel = createDetailedWheel(0.36, 0.28, true, materials, trackedGeos);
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
 * High-detail sculpted procedural traffic vehicle (sedan, suv, coupe) with sloped glass,
 * side mirrors, chrome grilles, SUV roof rails, and wet-asphalt light reflection pools.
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
      ? { w: 2.08, h: 0.72, l: 4.82, cabH: 0.66, cabL: 2.7, cabZ: 0.28, wheelR: 0.4 }
      : variant === 'coupe'
        ? { w: 1.94, h: 0.56, l: 4.38, cabH: 0.44, cabL: 1.84, cabZ: 0.2, wheelR: 0.35 }
        : { w: 1.98, h: 0.62, l: 4.62, cabH: 0.52, cabL: 2.18, cabZ: 0.16, wheelR: 0.36 };

  // Contact shadow + wet road headlight/taillight reflections
  const shadowGeo = new THREE.PlaneGeometry(dims.w + 0.55, dims.l + 0.65);
  shadowGeo.rotateX(-Math.PI / 2);
  trackedGeos.push(shadowGeo);
  const shadow = new THREE.Mesh(shadowGeo, materials.contactShadow);
  shadow.position.set(0, 0.028, 0);
  group.add(shadow);

  const frontRefGeo = new THREE.PlaneGeometry(3.2, 6.2);
  frontRefGeo.rotateX(-Math.PI / 2);
  trackedGeos.push(frontRefGeo);
  const frontReflect = new THREE.Mesh(frontRefGeo, materials.roadReflectWhite);
  frontReflect.position.set(0, 0.032, -dims.l / 2 - 2.9);
  group.add(frontReflect);

  const rearRefGeo = new THREE.PlaneGeometry(3.0, 4.0);
  rearRefGeo.rotateX(-Math.PI / 2);
  trackedGeos.push(rearRefGeo);
  const rearReflect = new THREE.Mesh(rearRefGeo, materials.roadReflectRed);
  rearReflect.position.set(0, 0.032, dims.l / 2 + 1.9);
  group.add(rearReflect);

  // Sculpted lower body
  const lowerGeo = new THREE.BoxGeometry(dims.w, dims.h, dims.l);
  trackedGeos.push(lowerGeo);
  const lower = new THREE.Mesh(lowerGeo, paintMaterial);
  lower.position.set(0, dims.wheelR + dims.h * 0.44, 0);
  lower.castShadow = !isSoftwareGl;
  lower.receiveShadow = true;
  group.add(lower);

  // Recessed front grille + chrome trim bar + front/rear bumpers
  const bumperGeo = new THREE.BoxGeometry(dims.w + 0.04, 0.2, 0.22);
  const grilleGeo = new THREE.BoxGeometry(dims.w * 0.54, 0.24, 0.08);
  const chromeBarGeo = new THREE.BoxGeometry(dims.w * 0.48, 0.04, 0.09);
  trackedGeos.push(bumperGeo, grilleGeo, chromeBarGeo);

  const frontBumper = new THREE.Mesh(bumperGeo, materials.playerTrim);
  frontBumper.position.set(0, dims.wheelR + 0.04, -dims.l / 2 + 0.02);
  group.add(frontBumper);

  const grille = new THREE.Mesh(grilleGeo, materials.grilleDark);
  grille.position.set(0, dims.wheelR + dims.h * 0.36, -dims.l / 2 - 0.01);
  group.add(grille);

  const chromeBar = new THREE.Mesh(chromeBarGeo, materials.chromeAccent);
  chromeBar.position.set(0, dims.wheelR + dims.h * 0.38, -dims.l / 2 - 0.025);
  group.add(chromeBar);

  const rearBumper = new THREE.Mesh(bumperGeo, materials.playerTrim);
  rearBumper.position.set(0, dims.wheelR + 0.04, dims.l / 2 - 0.02);
  group.add(rearBumper);

  // Cabin greenhouse + sloped windshield + sloped rear window + roof cap
  const cabY = dims.wheelR + dims.h * 0.86 + dims.cabH * 0.42;
  const cabGeo = new THREE.BoxGeometry(dims.w * 0.84, dims.cabH, dims.cabL);
  trackedGeos.push(cabGeo);
  const cab = new THREE.Mesh(cabGeo, materials.glassDark);
  cab.position.set(0, cabY, dims.cabZ);
  group.add(cab);

  const wsGeo = new THREE.BoxGeometry(dims.w * 0.82, 0.06, dims.cabH * 1.42);
  trackedGeos.push(wsGeo);
  const ws = new THREE.Mesh(wsGeo, materials.glassDark);
  ws.position.set(0, cabY - 0.02, dims.cabZ - dims.cabL / 2 - 0.2);
  ws.rotation.x = variant === 'suv' ? 0.65 : 0.48;
  group.add(ws);

  const roofGeo = new THREE.BoxGeometry(dims.w * 0.82, 0.08, dims.cabL * 0.86);
  trackedGeos.push(roofGeo);
  const roof = new THREE.Mesh(roofGeo, paintMaterial);
  roof.position.set(0, dims.wheelR + dims.h * 0.86 + dims.cabH * 0.86, dims.cabZ + 0.04);
  group.add(roof);

  // SUV roof luggage rails
  if (variant === 'suv') {
    const railGeo = new THREE.BoxGeometry(0.06, 0.08, dims.cabL * 0.78);
    trackedGeos.push(railGeo);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, materials.chromeAccent);
      rail.position.set(
        side * dims.w * 0.36,
        dims.wheelR + dims.h * 0.86 + dims.cabH * 0.94,
        dims.cabZ + 0.05,
      );
      group.add(rail);
    }
  }

  // Side mirrors
  const mirrorGeo = new THREE.BoxGeometry(0.18, 0.1, 0.13);
  trackedGeos.push(mirrorGeo);
  for (const side of [-1, 1]) {
    const mirror = new THREE.Mesh(mirrorGeo, paintMaterial);
    mirror.position.set(
      side * (dims.w * 0.5 + 0.06),
      dims.wheelR + dims.h * 0.9,
      dims.cabZ - dims.cabL * 0.42,
    );
    group.add(mirror);
  }

  // Illuminated license plate on rear
  const plateGeo = new THREE.BoxGeometry(0.42, 0.12, 0.04);
  trackedGeos.push(plateGeo);
  const plate = new THREE.Mesh(plateGeo, materials.plateGlow);
  plate.position.set(0, dims.wheelR + dims.h * 0.34, dims.l / 2 + 0.015);
  group.add(plate);

  // Headlights + halos + volumetric cones + multi-element taillights
  const hlGeo = new THREE.BoxGeometry(0.38, 0.14, 0.08);
  const haloGeo = new THREE.PlaneGeometry(1.5, 1.5);
  const beamGeo = new THREE.ConeGeometry(1.6, 13.5, 10, 1, true);
  beamGeo.translate(0, -6.75, 0);
  beamGeo.rotateX(Math.PI / 2);
  trackedGeos.push(hlGeo, haloGeo, beamGeo);

  const lightY = dims.wheelR + dims.h * 0.42;
  for (const side of [-1, 1]) {
    const lx = side * (dims.w * 0.36);

    const hl = new THREE.Mesh(hlGeo, materials.headlightEmissive);
    hl.position.set(lx, lightY, -dims.l / 2 - 0.02);
    group.add(hl);

    const hlHalo = new THREE.Mesh(haloGeo, materials.headlightHalo);
    hlHalo.position.set(lx, lightY, -dims.l / 2 - 0.1);
    hlHalo.rotation.y = Math.PI;
    group.add(hlHalo);

    const cone = new THREE.Mesh(beamGeo, materials.oncomingBeamCone);
    cone.position.set(lx, lightY - 0.02, -dims.l / 2 - 0.12);
    cone.rotation.x = -0.04;
    group.add(cone);

    const tl = new THREE.Mesh(hlGeo, materials.trafficTaillight);
    tl.position.set(lx, lightY + 0.08, dims.l / 2 + 0.02);
    group.add(tl);

    const tlHalo = new THREE.Mesh(haloGeo, materials.taillightHalo);
    tlHalo.position.set(lx, lightY + 0.08, dims.l / 2 + 0.1);
    group.add(tlHalo);
  }

  // Four detailed wheels
  const wheels: THREE.Object3D[] = [];
  const wheelZ = dims.l * 0.31;
  const wheelX = dims.w * 0.48;
  for (const [wx, wz] of [
    [-wheelX, -wheelZ],
    [wheelX, -wheelZ],
    [-wheelX, wheelZ],
    [wheelX, wheelZ],
  ]) {
    const wheel = createDetailedWheel(
      dims.wheelR,
      0.25,
      false,
      materials,
      trackedGeos,
    );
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
