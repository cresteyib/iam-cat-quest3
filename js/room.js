import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import {
  createWoodPlankTexture,
  createKitchenTileTexture,
  createWallpaperTexture,
  createRugTexture,
  createSofaFabricTexture,
  createCountertopTexture,
  createPaintingTexture,
  createSignTexture,
} from './textures.js';

/**
 * Construit "La Maison de Mamie" (8m x 7m x 3.2m) avec colliders partagés
 * entre Cannon-es (objets physiques) et le contrôleur de chat (déplacement/saut).
 */
export function buildRoom(scene, world, physicsMaterial, missionSystem) {
  const staticColliders = [];

  function addStaticBox(x, y, z, w, h, d, material, opts = {}) {
    const {
      castShadow = false,
      receiveShadow = true,
      climbable = true,
      name = 'furniture',
      visible = true,
      withPhysics = true,
    } = opts;

    let mesh = null;
    if (visible) {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      scene.add(mesh);
    }

    if (withPhysics) {
      const body = new CANNON.Body({
        mass: 0,
        material: physicsMaterial,
        shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)),
      });
      body.position.set(x, y, z);
      world.addBody(body);
    }

    if (climbable) {
      staticColliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y - h / 2,
        maxY: y + h / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        name,
      });
    }
    return mesh;
  }

  // Matériaux réutilisables (meilleure perf Quest 3)
  const woodFloorMat = new THREE.MeshStandardMaterial({
    map: createWoodPlankTexture(3, 4),
    roughness: 0.72,
    metalness: 0.04,
  });
  const tileFloorMat = new THREE.MeshStandardMaterial({
    map: createKitchenTileTexture(3, 6),
    roughness: 0.48,
    metalness: 0.05,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: createWallpaperTexture(4, 1),
    roughness: 0.9,
  });
  const wallSideMat = new THREE.MeshStandardMaterial({
    map: createWallpaperTexture(3.5, 1),
    roughness: 0.9,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0xfbf5ea, roughness: 0.92 });
  const baseboardMat = new THREE.MeshStandardMaterial({ color: 0xf0e6d2, roughness: 0.65 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x6f472b, roughness: 0.65 });
  const medWoodMat = new THREE.MeshStandardMaterial({ color: 0x9b6b43, roughness: 0.68 });
  const lightWoodMat = new THREE.MeshStandardMaterial({ color: 0xc89f72, roughness: 0.72 });
  const cabinetMat = new THREE.MeshStandardMaterial({ color: 0x8fa892, roughness: 0.62 });
  const countertopMat = new THREE.MeshStandardMaterial({
    map: createCountertopTexture(2, 1),
    roughness: 0.35,
    metalness: 0.06,
  });
  const sofaMat = new THREE.MeshStandardMaterial({
    map: createSofaFabricTexture(2.5, 1.5),
    roughness: 0.9,
  });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xc4ccd4, roughness: 0.32, metalness: 0.75 });
  const pillowWarmMat = new THREE.MeshStandardMaterial({ color: 0xe07a5f, roughness: 0.88 });
  const pillowGoldMat = new THREE.MeshStandardMaterial({ color: 0xf2cc8f, roughness: 0.88 });

  // Sol physique unique (y = 0)
  const floorBody = new CANNON.Body({
    mass: 0,
    material: physicsMaterial,
    shape: new CANNON.Plane(),
  });
  floorBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(floorBody);

  // Sol visuel salon (parquet x: -4..0.8) & cuisine (carrelage x: 0.8..4)
  const livingFloor = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 7.0), woodFloorMat);
  livingFloor.rotation.x = -Math.PI / 2;
  livingFloor.position.set(-1.6, 0, 0);
  livingFloor.receiveShadow = true;
  scene.add(livingFloor);

  const kitchenFloor = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 7.0), tileFloorMat);
  kitchenFloor.rotation.x = -Math.PI / 2;
  kitchenFloor.position.set(2.4, 0, 0);
  kitchenFloor.receiveShadow = true;
  scene.add(kitchenFloor);

  // Baguette de transition parquet/carrelage
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.008, 7.0), darkWoodMat);
  strip.position.set(0.8, 0.004, 0);
  strip.receiveShadow = true;
  scene.add(strip);

  // Tapis salon confortable
  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(2.85, 2.15),
    new THREE.MeshStandardMaterial({ map: createRugTexture(), roughness: 0.96 })
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(-2.15, 0.004, 0.25);
  rug.receiveShadow = true;
  scene.add(rug);

  // Murs (8m x 7m x 3.2m) + colliders physiques épais
  addStaticBox(0, 1.6, -3.55, 8.2, 3.2, 0.1, wallMat, { climbable: true, name: 'wall-north' });
  addStaticBox(0, 1.6, 3.55, 8.2, 3.2, 0.1, wallMat, { climbable: true, name: 'wall-south' });
  addStaticBox(-4.05, 1.6, 0, 0.1, 3.2, 7.2, wallSideMat, { climbable: true, name: 'wall-west' });
  addStaticBox(4.05, 1.6, 0, 0.1, 3.2, 7.2, wallSideMat, { climbable: true, name: 'wall-east' });

  // Plinthes
  const bN = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.14, 0.04), baseboardMat);
  bN.position.set(0, 0.07, -3.48);
  const bS = bN.clone();
  bS.position.z = 3.48;
  const bW = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 7.0), baseboardMat);
  bW.position.set(-3.98, 0.07, 0);
  const bE = bW.clone();
  bE.position.x = 3.98;
  scene.add(bN, bS, bW, bE);

  // Plafond & suspension chaleureuse
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(8.1, 7.1), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 3.2;
  scene.add(ceiling);

  const lampCord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.65, 6), darkWoodMat);
  lampCord.position.set(-0.3, 2.88, -0.1);
  const lampShade = new THREE.Mesh(
    new THREE.ConeGeometry(0.36, 0.24, 12, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xf6d594, roughness: 0.5, side: THREE.DoubleSide })
  );
  lampShade.position.set(-0.3, 2.52, -0.1);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4 })
  );
  bulb.position.set(-0.3, 2.48, -0.1);
  scene.add(lampCord, lampShade, bulb);

  // Fenêtre ensoleillée côté cuisine (mur est)
  const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.18, 1.55), baseboardMat);
  winFrame.position.set(3.96, 1.85, -0.45);
  const winSky = new THREE.Mesh(
    new THREE.PlaneGeometry(1.38, 1.02),
    new THREE.MeshBasicMaterial({ color: 0x9bd7ff })
  );
  winSky.rotation.y = -Math.PI / 2;
  winSky.position.set(3.91, 1.85, -0.45);
  const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.04, 0.05), baseboardMat);
  mullionV.position.set(3.90, 1.85, -0.45);
  const mullionH = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 1.4), baseboardMat);
  mullionH.position.set(3.90, 1.85, -0.45);
  scene.add(winFrame, winSky, mullionV, mullionH);

  // Tableaux décoratifs
  function addPainting(x, y, z, rotY, variant, w = 0.85, h = 0.65) {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.04), darkWoodMat);
    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: createPaintingTexture(variant), roughness: 0.7 })
    );
    art.position.z = 0.022;
    g.add(frame, art);
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    scene.add(g);
  }
  addPainting(-2.4, 1.65, -3.46, 0, 0, 0.88, 0.66);
  addPainting(-1.8, 1.65, 3.46, Math.PI, 1, 1.02, 0.74);

  // Tableau de missions diégétique (bien visible au spawn !)
  const boardMesh = missionSystem.createBoardMesh();
  boardMesh.position.set(-0.25, 1.48, -3.45);
  scene.add(boardMesh);

  // ------------------------------------------------------------------
  // 1. CANAPÉ (face à la TV vers -Z, assise y = 0.46m)
  // ------------------------------------------------------------------
  const sofaX = -2.4;
  const sofaZ = 1.35;
  // Base / assise
  addStaticBox(sofaX, 0.23, sofaZ, 2.08, 0.46, 0.94, sofaMat, { castShadow: true, name: 'sofa-seat' });
  // Dossier
  addStaticBox(sofaX, 0.69, sofaZ + 0.36, 2.08, 0.46, 0.22, sofaMat, { castShadow: true, name: 'sofa-back' });
  // Accoudoirs
  addStaticBox(sofaX - 0.94, 0.57, sofaZ - 0.02, 0.2, 0.22, 0.86, sofaMat, { castShadow: true, name: 'sofa-arm-l' });
  addStaticBox(sofaX + 0.94, 0.57, sofaZ - 0.02, 0.2, 0.22, 0.86, sofaMat, { castShadow: true, name: 'sofa-arm-r' });
  // Petits coussins déco (visuels)
  const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.14), pillowWarmMat);
  p1.position.set(sofaX - 0.62, 0.62, sofaZ + 0.18);
  p1.rotation.set(-0.22, 0.18, 0.12);
  p1.castShadow = true;
  const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.14), pillowGoldMat);
  p2.position.set(sofaX + 0.62, 0.62, sofaZ + 0.18);
  p2.rotation.set(-0.2, -0.22, -0.1);
  p2.castShadow = true;
  scene.add(p1, p2);

  // Zone de griffure généreuse autour du canapé
  const sofaScratchBounds = new THREE.Box3(
    new THREE.Vector3(sofaX - 1.2, 0.0, sofaZ - 0.62),
    new THREE.Vector3(sofaX + 1.2, 1.08, sofaZ + 0.62)
  );

  // ------------------------------------------------------------------
  // 2. TABLE BASSE (top y = 0.44m)
  // ------------------------------------------------------------------
  const ctX = -2.4;
  const ctZ = -0.35;
  addStaticBox(ctX, 0.415, ctZ, 1.35, 0.05, 0.75, medWoodMat, { castShadow: true, name: 'coffee-table' });
  const legOffsets = [
    [-0.58, -0.29],
    [0.58, -0.29],
    [-0.58, 0.29],
    [0.58, 0.29],
  ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.39, 0.07), darkWoodMat);
    leg.position.set(ctX + lx, 0.195, ctZ + lz);
    leg.castShadow = true;
    leg.receiveShadow = true;
    scene.add(leg);
  }

  // ------------------------------------------------------------------
  // 3. MEUBLE TV + TV (top y = 0.52m)
  // ------------------------------------------------------------------
  const tvX = -2.4;
  const tvZ = -3.05;
  addStaticBox(tvX, 0.26, tvZ, 1.85, 0.52, 0.58, darkWoodMat, { castShadow: true, name: 'tv-stand' });
  // Portes déco
  const doorGeo = new THREE.BoxGeometry(0.56, 0.36, 0.02);
  [-0.55, 0.55].forEach((dx) => {
    const door = new THREE.Mesh(doorGeo, medWoodMat);
    door.position.set(tvX + dx, 0.26, tvZ + 0.30);
    scene.add(door);
  });
  // Téléviseur (à gauche pour laisser place au vase & livres)
  const tvScreenFrameMat = new THREE.MeshStandardMaterial({ color: 0x1e2124, roughness: 0.4, metalness: 0.3 });
  addStaticBox(tvX - 0.35, 0.85, tvZ - 0.05, 0.96, 0.58, 0.07, tvScreenFrameMat, {
    castShadow: true,
    climbable: false,
    name: 'tv-panel',
  });
  const tvStand = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.16), tvScreenFrameMat);
  tvStand.position.set(tvX - 0.35, 0.55, tvZ - 0.05);
  scene.add(tvStand);
  const tvGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.88, 0.5),
    new THREE.MeshBasicMaterial({ color: 0x264653 })
  );
  tvGlow.position.set(tvX - 0.35, 0.85, tvZ - 0.012);
  scene.add(tvGlow);

  // ------------------------------------------------------------------
  // 4. ÉTAGÈRES / BIBLIOTHÈQUE (mur ouest, niveaux 0.45 / 0.90 / 1.35 / 1.80)
  // ------------------------------------------------------------------
  const bsX = -3.65;
  const bsZ = -1.0;
  // Montants latéraux
  addStaticBox(bsX, 0.95, bsZ - 0.72, 0.55, 1.9, 0.06, darkWoodMat, { castShadow: true, name: 'bookshelf-side' });
  addStaticBox(bsX, 0.95, bsZ + 0.72, 0.55, 1.9, 0.06, darkWoodMat, { castShadow: true, name: 'bookshelf-side' });
  // Fond
  const bsBack = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.9, 1.48), medWoodMat);
  bsBack.position.set(bsX - 0.255, 0.95, bsZ);
  scene.add(bsBack);
  // 4 tablettes grimpables
  for (const sy of [0.45, 0.9, 1.35, 1.8]) {
    addStaticBox(bsX, sy - 0.025, bsZ, 0.54, 0.05, 1.4, lightWoodMat, {
      castShadow: true,
      name: `shelf-${sy}`,
    });
  }

  // ------------------------------------------------------------------
  // 5. TABLE D'APPOINT (à côté du canapé, top y = 0.50m)
  // ------------------------------------------------------------------
  const stX = -0.95;
  const stZ = 1.35;
  addStaticBox(stX, 0.475, stZ, 0.55, 0.05, 0.55, medWoodMat, { castShadow: true, name: 'side-table' });
  for (const [lx, lz] of [
    [-0.22, -0.22],
    [0.22, -0.22],
    [-0.22, 0.22],
    [0.22, 0.22],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.45, 0.05), darkWoodMat);
    leg.position.set(stX + lx, 0.225, stZ + lz);
    leg.castShadow = true;
    scene.add(leg);
  }

  // ------------------------------------------------------------------
  // 6. COMPTOIR DE CUISINE EN L (top y = 0.90m)
  // ------------------------------------------------------------------
  // Branche est (x: 2.75..3.95, z: -3.4..2.0)
  addStaticBox(3.35, 0.425, -0.7, 1.18, 0.85, 5.4, cabinetMat, { castShadow: true, name: 'counter-east-base' });
  addStaticBox(3.33, 0.875, -0.7, 1.24, 0.05, 5.44, countertopMat, { castShadow: true, name: 'counter-east-top' });
  // Branche nord (x: 1.55..2.75, z: -3.4..-2.65)
  addStaticBox(2.15, 0.425, -3.025, 1.22, 0.85, 0.72, cabinetMat, { castShadow: true, name: 'counter-north-base' });
  addStaticBox(2.15, 0.875, -3.015, 1.26, 0.05, 0.76, countertopMat, { castShadow: true, name: 'counter-north-top' });

  // Crédence & placards hauts (déco)
  const splashMat = new THREE.MeshStandardMaterial({ color: 0xede6d6, roughness: 0.45 });
  const splash = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.55, 5.3), splashMat);
  splash.position.set(3.96, 1.175, -0.7);
  scene.add(splash);

  const upperCab = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.68, 1.65), cabinetMat);
  upperCab.position.set(3.75, 2.15, -2.35);
  upperCab.castShadow = true;
  const upperCabN = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.68, 0.45), cabinetMat);
  upperCabN.position.set(2.3, 2.15, -3.25);
  upperCabN.castShadow = true;
  scene.add(upperCab, upperCabN);

  // Plaques de cuisson & évier (déco)
  const stove = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.015, 0.68), new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.3 }));
  stove.position.set(3.32, 0.908, -2.3);
  scene.add(stove);
  const burnerMat = new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.5 });
  for (const [bx, bz] of [
    [-0.15, -0.17],
    [0.15, -0.17],
    [-0.15, 0.17],
    [0.15, 0.17],
  ]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.01, 12), burnerMat);
    b.position.set(3.32 + bx, 0.917, -2.3 + bz);
    scene.add(b);
  }

  const sink = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.018, 0.65), metalMat);
  sink.position.set(3.35, 0.906, 0.65);
  const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.24, 8), metalMat);
  faucet.position.set(3.62, 1.02, 0.65);
  const spout = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.03), metalMat);
  spout.position.set(3.54, 1.13, 0.65);
  scene.add(sink, faucet, spout);

  // Planche à découper pour le poisson (sur le comptoir)
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.022, 0.34), lightWoodMat);
  board.position.set(3.25, 0.911, -0.25);
  board.receiveShadow = true;
  scene.add(board);

  // Zone de mission "Grimper sur le comptoir"
  const counterZone = {
    contains(x, feetY, z) {
      return x >= 1.50 && x <= 4.0 && z >= -3.5 && z <= 2.08 && feetY >= 0.82 &&
        (x >= 2.68 || z <= -2.58);
    },
  };

  // ------------------------------------------------------------------
  // 7. TABLE À MANGER + 2 CHAISES (table y = 0.78m, chaises y = 0.46m)
  // ------------------------------------------------------------------
  const dtX = 1.45;
  const dtZ = 1.45;
  addStaticBox(dtX, 0.755, dtZ, 1.25, 0.05, 0.9, lightWoodMat, { castShadow: true, name: 'dining-table' });
  for (const [lx, lz] of [
    [-0.55, -0.37],
    [0.55, -0.37],
    [-0.55, 0.37],
    [0.55, 0.37],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.73, 0.06), darkWoodMat);
    leg.position.set(dtX + lx, 0.365, dtZ + lz);
    leg.castShadow = true;
    scene.add(leg);
  }

  function addChair(cx, cz, backDirZ) {
    addStaticBox(cx, 0.44, cz, 0.44, 0.04, 0.44, medWoodMat, { castShadow: true, name: 'chair-seat' });
    addStaticBox(cx, 0.69, cz + backDirZ * 0.2, 0.44, 0.46, 0.04, medWoodMat, { castShadow: true, name: 'chair-back' });
    for (const [lx, lz] of [
      [-0.18, -0.18],
      [0.18, -0.18],
      [-0.18, 0.18],
      [0.18, 0.18],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.04), darkWoodMat);
      leg.position.set(cx + lx, 0.21, cz + lz);
      leg.castShadow = true;
      scene.add(leg);
    }
  }
  // Chaise marche-pied idéale entre le sol, la table et le comptoir !
  addChair(1.45, 0.62, -1);
  addChair(2.12, 1.45, 1);

  // ------------------------------------------------------------------
  // 8. BOUTON 3D "RÉINITIALISER LA PIÈCE"
  // ------------------------------------------------------------------
  const btnX = 0.78;
  const btnZ = -3.12;
  addStaticBox(btnX, 0.29, btnZ, 0.46, 0.58, 0.38, darkWoodMat, { castShadow: true, name: 'reset-pedestal' });

  const capGeo = new THREE.CylinderGeometry(0.11, 0.125, 0.065, 18);
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xe63946,
    emissive: 0x5c0f16,
    emissiveIntensity: 0.35,
    roughness: 0.25,
    metalness: 0.12,
  });
  const buttonMesh = new THREE.Mesh(capGeo, capMat);
  const capBaseY = 0.61;
  buttonMesh.position.set(btnX, capBaseY, btnZ);
  buttonMesh.castShadow = true;
  scene.add(buttonMesh);

  // Socle métallique autour du bouton
  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.155, 0.025, 18), metalMat);
  bezel.position.set(btnX, 0.585, btnZ);
  scene.add(bezel);

  // Plaque texte lisible à hauteur de chat
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.18),
    new THREE.MeshStandardMaterial({
      map: createSignTexture('RÉINITIALISER\nLA PIÈCE'),
      roughness: 0.5,
    })
  );
  sign.position.set(btnX, 0.82, btnZ - 0.13);
  sign.rotation.x = 0.22;
  scene.add(sign);

  let pressAnim = 0;
  const resetButton = {
    worldPos: new THREE.Vector3(btnX, capBaseY, btnZ),
    radius: 0.19,
    mesh: buttonMesh,
    pressVisual() {
      pressAnim = 1.0;
    },
    update(dt) {
      if (pressAnim > 0) {
        pressAnim = Math.max(0, pressAnim - dt * 3.2);
        const depress = Math.sin(pressAnim * Math.PI) * 0.04;
        buttonMesh.position.y = capBaseY - depress;
        capMat.emissiveIntensity = 0.35 + pressAnim * 0.9;
      } else {
        buttonMesh.position.y = capBaseY;
        capMat.emissiveIntensity = 0.35;
      }
    },
  };

  return {
    staticColliders,
    sofaScratchBounds,
    counterZone,
    resetButton,
    spawnPos: new THREE.Vector3(-0.35, 0, -0.55),
  };
}
