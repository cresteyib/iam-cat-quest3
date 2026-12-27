import * as THREE from 'three';
import {
  createWoodPlankTexture,
  createKitchenTileTexture,
  createWallpaperTexture,
  createRugTexture,
  createSofaFabricTexture,
  createCountertopTexture,
  createPaintingTexture,
  createSignTexture,
} from '../core/textures.js';

/**
 * Maison de Mamie : RDC (Salon + Cuisine + Escalier) & Étage (Mezzanine, Salle de bain, Chambre, Bureau PC, Balcon).
 * Emprise : x ∈ [-5, 5], z ∈ [-4, 4]. Hauteur RDC = 3.2m, Étage = 3.2..6.2m.
 */
export function buildHouseRoom(ctx) {
  const { scene, addBox, missionSystem, scratchZones, bouncyZones, refs, zoneLights } = ctx;

  const woodFloorMat = new THREE.MeshStandardMaterial({ map: createWoodPlankTexture(4, 4), roughness: 0.72 });
  const kitchenTileMat = new THREE.MeshStandardMaterial({ map: createKitchenTileTexture(3, 6), roughness: 0.45 });
  const bathTileMat = new THREE.MeshStandardMaterial({ map: createKitchenTileTexture(2, 3), color: 0xe6f2f5, roughness: 0.4 });
  const wallMat = new THREE.MeshStandardMaterial({ map: createWallpaperTexture(4, 1), roughness: 0.9 });
  const wallExtMat = new THREE.MeshStandardMaterial({ color: 0xefe3ce, roughness: 0.88 });
  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0xfbf5ea, roughness: 0.92 });
  const baseboardMat = new THREE.MeshStandardMaterial({ color: 0xf0e6d2, roughness: 0.65 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.65 });
  const medWoodMat = new THREE.MeshStandardMaterial({ color: 0x9b6b43, roughness: 0.68 });
  const lightWoodMat = new THREE.MeshStandardMaterial({ color: 0xcba174, roughness: 0.72 });
  const cabinetMat = new THREE.MeshStandardMaterial({ color: 0x8fa892, roughness: 0.6 });
  const countertopMat = new THREE.MeshStandardMaterial({ map: createCountertopTexture(2, 1), roughness: 0.34, metalness: 0.06 });
  const sofaMat = new THREE.MeshStandardMaterial({ map: createSofaFabricTexture(2.5, 1.5), roughness: 0.9 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xc4ccd4, roughness: 0.28, metalness: 0.8 });
  const fridgeMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f7, roughness: 0.28, metalness: 0.18 });
  const curtainMat = new THREE.MeshStandardMaterial({ color: 0xc86d51, roughness: 0.92 });
  const bedMat = new THREE.MeshStandardMaterial({ color: 0xe5989b, roughness: 0.85 });
  const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xfcfcfc, roughness: 0.22 });

  // Sol visuel RDC (salon + cuisine)
  const livingFloor = new THREE.Mesh(new THREE.PlaneGeometry(6.3, 8.0), woodFloorMat);
  livingFloor.rotation.x = -Math.PI / 2;
  livingFloor.position.set(-1.85, 0.002, 0);
  livingFloor.receiveShadow = true;
  scene.add(livingFloor);

  const kitchenFloor = new THREE.Mesh(new THREE.PlaneGeometry(3.7, 8.0), kitchenTileMat);
  kitchenFloor.rotation.x = -Math.PI / 2;
  kitchenFloor.position.set(3.15, 0.002, 0);
  kitchenFloor.receiveShadow = true;
  scene.add(kitchenFloor);

  // Tapis salon
  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 2.2),
    new THREE.MeshStandardMaterial({ map: createRugTexture(), roughness: 0.96 })
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(-2.6, 0.005, -0.5);
  rug.receiveShadow = true;
  scene.add(rug);

  // ------------------------------------------------------------------
  // MURS EXTÉRIEURS (RDC + ÉTAGE) avec ouvertures propres !
  // ------------------------------------------------------------------
  // Mur Nord (plein)
  addBox(0, 3.1, -4.08, 10.32, 6.2, 0.16, wallMat, { climbable: true, name: 'wall-house-north' });
  // Mur Est (plein)
  addBox(5.08, 3.1, 0, 0.16, 6.2, 8.32, wallMat, { climbable: true, name: 'wall-house-east' });

  // Mur Ouest (x = -5.08) avec PORTE OUVERTE vers le GARAGE (z ∈ [1.4, 2.75], y ∈ [0, 2.2])
  addBox(-5.08, 1.6, -1.3, 0.16, 3.2, 5.4, wallMat, { climbable: true, name: 'wall-house-west-n' });
  addBox(-5.08, 1.6, 3.375, 0.16, 3.2, 1.25, wallMat, { climbable: true, name: 'wall-house-west-s' });
  addBox(-5.08, 2.7, 2.075, 0.16, 1.0, 1.35, wallMat, { climbable: true, name: 'wall-house-west-top' });
  // Étage mur ouest plein
  addBox(-5.08, 4.7, 0, 0.16, 3.0, 8.32, wallMat, { climbable: true, name: 'wall-upstairs-west' });

  // Mur Sud RDC (z = 4.08) avec CHATIÈRE OUVERTE vers JARDIN (x ∈ [-0.85, 0.05], y ∈ [0, 0.92])
  addBox(-2.925, 1.6, 4.08, 4.15, 3.2, 0.16, wallMat, { climbable: true, name: 'wall-house-south-w' });
  addBox(2.525, 1.6, 4.08, 4.95, 3.2, 0.16, wallMat, { climbable: true, name: 'wall-house-south-e' });
  addBox(-0.4, 2.06, 4.08, 0.9, 2.28, 0.16, wallMat, { climbable: true, name: 'wall-house-south-top' });
  // Cadre visuel chatière (ouverture libre pour passer facilement)
  const flapGlass = new THREE.Mesh(
    new THREE.BoxGeometry(0.84, 0.14, 0.04),
    new THREE.MeshBasicMaterial({ color: 0xa5d8ff, transparent: true, opacity: 0.45 })
  );
  flapGlass.position.set(-0.4, 0.84, 4.16);
  const trimTop = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 0.22), darkWoodMat);
  trimTop.position.set(-0.4, 0.94, 4.08);
  const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.94, 0.22), darkWoodMat);
  trimL.position.set(-0.88, 0.47, 4.08);
  const trimR = trimL.clone(); trimR.position.x = 0.08;
  scene.add(trimTop, trimL, trimR, flapGlass);

  // Mur Sud Étage (z = 4.08) avec PORTE-FENÊTRE OUVERTE vers BALCON (x ∈ [1.75, 3.25], y ∈ [3.2, 5.2])
  addBox(-1.625, 4.7, 4.08, 6.75, 3.0, 0.16, wallMat, { climbable: true, name: 'wall-upstairs-south-w' });
  addBox(4.125, 4.7, 4.08, 1.75, 3.0, 0.16, wallMat, { climbable: true, name: 'wall-upstairs-south-e' });
  addBox(2.5, 5.7, 4.08, 1.5, 1.0, 0.16, wallMat, { climbable: true, name: 'wall-upstairs-south-top' });

  // Plafond étage
  const roofCeil = new THREE.Mesh(new THREE.PlaneGeometry(10.2, 8.2), ceilingMat);
  roofCeil.rotation.x = Math.PI / 2;
  roofCeil.position.set(0, 6.2, 0);
  scene.add(roofCeil);

  // Plinthes RDC
  const bn = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.14, 0.04), baseboardMat);
  bn.position.set(0, 0.07, -3.98);
  const be = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 8.0), baseboardMat);
  be.position.set(4.98, 0.07, 0);
  scene.add(bn, be);

  // Décorations murales
  function addPainting(x, y, z, rotY, variant, w = 0.9, h = 0.68) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.04), darkWoodMat));
    const art = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: createPaintingTexture(variant), roughness: 0.7 }));
    art.position.z = 0.022;
    g.add(art);
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    scene.add(g);
  }
  addPainting(-2.8, 2.0, -3.96, 0, 0, 0.95, 0.7);
  addPainting(3.6, 5.0, -3.96, 0, 1, 1.0, 0.72);

  // Suspension lumineuse Salon
  const lampCord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.6, 6), darkWoodMat);
  lampCord.position.set(-0.2, 2.9, -1.5);
  const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.24, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0xf6d594, side: THREE.DoubleSide }));
  lampShade.position.set(-0.2, 2.55, -1.5);
  scene.add(lampCord, lampShade);
  const houseLight = new THREE.PointLight(0xffdfb0, 2.2, 13, 1.5);
  houseLight.position.set(-0.2, 2.45, -1.5);
  scene.add(houseLight);
  zoneLights.house = houseLight;

  // Enseignes directionnelles discrètes
  const toGarageSign = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.26), new THREE.MeshStandardMaterial({ map: createSignTexture('← GARAGE') }));
  toGarageSign.position.set(-4.97, 2.42, 2.075);
  toGarageSign.rotation.y = Math.PI / 2;
  scene.add(toGarageSign);

  const toGardenSign = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.26), new THREE.MeshStandardMaterial({ map: createSignTexture('CHATIÈRE\nJARDIN / BOUCHERIE', '#2b4d2b', '#efffed', '#8ac926') }));
  toGardenSign.position.set(-0.4, 1.25, 3.96);
  toGardenSign.rotation.y = Math.PI;
  scene.add(toGardenSign);

  // Tableau de missions (12 bêtises)
  const boardMesh = missionSystem.createBoardMesh();
  boardMesh.position.set(-0.1, 1.62, -3.96);
  scene.add(boardMesh);

  // ------------------------------------------------------------------
  // RDC — SALON (Meubles tous grimpables !)
  // ------------------------------------------------------------------
  // Meuble TV + Télévision interactive
  addBox(-2.8, 0.28, -3.45, 2.05, 0.56, 0.65, darkWoodMat, { castShadow: true, climbable: true, name: 'tv-stand' });
  const tvBody = addBox(-2.8, 0.96, -3.55, 1.28, 0.76, 0.14, new THREE.MeshStandardMaterial({ color: 0x1e2126, roughness: 0.4 }), {
    castShadow: true, climbable: true, name: 'tv-unit',
  });
  refs.tvAnchor = new THREE.Vector3(-2.8, 0.98, -3.47);
  void tvBody;

  // Canapé grimpable & griffable
  addBox(-2.8, 0.23, 0.55, 2.15, 0.46, 0.96, sofaMat, { castShadow: true, climbable: true, name: 'sofa-seat' });
  addBox(-2.8, 0.69, 0.92, 2.15, 0.46, 0.22, sofaMat, { castShadow: true, climbable: true, name: 'sofa-back' });
  addBox(-3.77, 0.57, 0.53, 0.2, 0.22, 0.88, sofaMat, { castShadow: true, climbable: true, name: 'sofa-arm-l' });
  addBox(-1.83, 0.57, 0.53, 0.2, 0.22, 0.88, sofaMat, { castShadow: true, climbable: true, name: 'sofa-arm-r' });
  scratchZones.push({
    name: 'sofa',
    box: new THREE.Box3(new THREE.Vector3(-4.0, 0, -0.1), new THREE.Vector3(-1.6, 1.1, 1.2)),
  });

  // Table basse
  addBox(-2.8, 0.415, -1.25, 1.45, 0.05, 0.78, medWoodMat, { castShadow: true, climbable: true, name: 'coffee-table' });
  for (const [lx, lz] of [[-0.64, -0.31], [0.64, -0.31], [-0.64, 0.31], [0.64, 0.31]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.39, 0.07), darkWoodMat);
    leg.position.set(-2.8 + lx, 0.195, -1.25 + lz);
    scene.add(leg);
  }

  // Table d'appoint (avec le verre d'eau + dentier de Mamie)
  addBox(-1.25, 0.495, 0.55, 0.58, 0.05, 0.58, medWoodMat, { castShadow: true, climbable: true, name: 'side-table' });
  for (const [lx, lz] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.47, 0.05), darkWoodMat);
    leg.position.set(-1.25 + lx, 0.235, 0.55 + lz);
    scene.add(leg);
  }

  // Bibliothèque HAUTE grimpable (mur ouest, top 2.1m)
  const bsX = -4.62;
  const bsZ = -1.85;
  addBox(bsX, 1.05, bsZ - 0.85, 0.6, 2.1, 0.06, darkWoodMat, { climbable: true, name: 'bookshelf-side' });
  addBox(bsX, 1.05, bsZ + 0.85, 0.6, 2.1, 0.06, darkWoodMat, { climbable: true, name: 'bookshelf-side' });
  for (const sy of [0.5, 1.02, 1.54, 2.08]) {
    addBox(bsX, sy - 0.025, bsZ, 0.58, 0.05, 1.66, lightWoodMat, { climbable: true, name: `shelf-${sy}` });
  }

  // Rideaux grimpables (mur ouest près du canapé)
  addBox(-4.84, 1.25, 0.05, 0.14, 2.5, 0.95, curtainMat, { climbable: true, name: 'curtain' });

  // Bouton 3D Reset console
  addBox(1.48, 0.29, -3.55, 0.48, 0.58, 0.4, darkWoodMat, { castShadow: true, climbable: true, name: 'reset-pedestal' });
  refs.resetBtnAnchor = new THREE.Vector3(1.48, 0.61, -3.55);

  // ------------------------------------------------------------------
  // RDC — CUISINE (Comptoir L, Plaque 4 feux, Évier, Grille-pain, Frigo, Placards hauts)
  // ------------------------------------------------------------------
  addBox(4.52, 0.425, -0.88, 0.92, 0.85, 6.18, cabinetMat, { castShadow: true, climbable: true, name: 'counter-e-base' });
  addBox(4.5, 0.875, -0.88, 0.96, 0.05, 6.22, countertopMat, { castShadow: true, climbable: true, name: 'counter-e-top' });
  addBox(3.15, 0.425, -3.55, 1.85, 0.85, 0.8, cabinetMat, { castShadow: true, climbable: true, name: 'counter-n-base' });
  addBox(3.15, 0.875, -3.55, 1.9, 0.05, 0.84, countertopMat, { castShadow: true, climbable: true, name: 'counter-n-top' });

  // Placards hauts & étagère murale (tous grimpables !)
  addBox(4.68, 2.22, -1.75, 0.52, 0.72, 2.2, cabinetMat, { climbable: true, name: 'upper-cab-1' });
  addBox(4.68, 2.22, 0.65, 0.52, 0.72, 1.8, cabinetMat, { climbable: true, name: 'upper-cab-2' });
  addBox(3.0, 1.48, -3.76, 1.6, 0.05, 0.38, lightWoodMat, { climbable: true, name: 'kitchen-wall-shelf' });

  // Grand Réfrigérateur grimpable (top = 1.96m)
  addBox(4.52, 0.98, 2.95, 0.88, 1.96, 0.92, fridgeMat, { castShadow: true, climbable: true, name: 'fridge' });
  const fh1 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.48, 0.04), metalMat);
  fh1.position.set(4.06, 1.38, 2.65);
  const fh2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.35, 0.04), metalMat);
  fh2.position.set(4.06, 0.65, 2.65);
  scene.add(fh1, fh2);

  // Ancres des stations interactives cuisine
  refs.stoveAnchor = new THREE.Vector3(4.5, 0.91, -2.05);
  refs.kitchenFaucetAnchor = new THREE.Vector3(4.55, 0.91, -0.45);
  refs.toasterAnchor = new THREE.Vector3(4.5, 0.91, 0.52);

  // Planche à découper
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.022, 0.34), lightWoodMat);
  board.position.set(4.48, 0.911, 1.32);
  scene.add(board);

  // Table à manger + 2 chaises
  addBox(2.25, 0.755, 1.15, 1.3, 0.05, 0.92, lightWoodMat, { castShadow: true, climbable: true, name: 'dining-table' });
  for (const [lx, lz] of [[-0.56, -0.38], [0.56, -0.38], [-0.56, 0.38], [0.56, 0.38]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.73, 0.06), darkWoodMat);
    leg.position.set(2.25 + lx, 0.365, 1.15 + lz);
    scene.add(leg);
  }
  const addChair = (cx, cz, dirZ) => {
    addBox(cx, 0.44, cz, 0.44, 0.04, 0.44, medWoodMat, { castShadow: true, climbable: true, name: 'chair-seat' });
    addBox(cx, 0.68, cz + dirZ * 0.2, 0.44, 0.44, 0.04, medWoodMat, { climbable: true, name: 'chair-back' });
  };
  addChair(2.25, 0.25, -1);
  addChair(2.98, 1.15, 1);

  // ------------------------------------------------------------------
  // ESCALIER RÉEL + RAMBARDE GRIMPABLE (vers l'étage y = 3.2m)
  // Montée le long du mur sud-ouest : de (x=-0.95, y=0) vers (x=-4.55, y=3.2)
  // ------------------------------------------------------------------
  const numSteps = 12;
  const startX = -0.95;
  const endX = -4.55;
  const stepW = Math.abs(startX - endX) / numSteps;
  const stepH = 3.2 / numSteps;
  for (let i = 0; i < numSteps; i++) {
    const h = (i + 1) * stepH;
    const x = startX - (i + 0.5) * stepW;
    addBox(x, h / 2, 3.38, stepW + 0.02, h, 1.18, medWoodMat, {
      castShadow: false,
      climbable: true,
      name: `stair-${i}`,
    });
  }
  // Rambarde grimpable de l'escalier
  const stairRail = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.07, 0.08), darkWoodMat);
  stairRail.position.set(-2.75, 2.38, 2.82);
  stairRail.rotation.z = -Math.atan2(3.2, 3.6);
  scene.add(stairRail);
  addBox(-1.1, 0.48, 2.82, 0.08, 0.96, 0.08, darkWoodMat, { climbable: true, name: 'stair-post-b' });
  addBox(-2.75, 1.98, 2.82, 0.08, 0.96, 0.08, darkWoodMat, { climbable: true, name: 'stair-post-m' });

  // ------------------------------------------------------------------
  // ÉTAGE (y = 3.2m) — Mezzanine ouverte sur le salon + Salle de bain + Chambre/PC + Balcon
  // ------------------------------------------------------------------
  // Dalles de plancher avec TRÉMIE OUVERTE au centre-nord (pour sauter sur Mamie en bas !)
  // Zone Ouest (Salle de bain & palier escalier) : x ∈ [-5.0, -2.5], z ∈ [-4.0, 2.78]
  addBox(-3.75, 3.12, -0.61, 2.5, 0.16, 6.78, woodFloorMat, { climbable: true, name: 'floor-up-west' });
  // Palier haut devant l'escalier : x ∈ [-5.0, -4.55], z ∈ [2.78, 4.0]
  addBox(-4.78, 3.12, 3.39, 0.48, 0.16, 1.24, woodFloorMat, { climbable: true, name: 'floor-up-land' });
  // Bande Sud (Couloir + Bureau PC + Porte balcon) : x ∈ [-2.5, 5.0], z ∈ [1.1, 4.0]
  addBox(1.25, 3.12, 2.55, 7.5, 0.16, 2.9, woodFloorMat, { climbable: true, name: 'floor-up-south' });
  // Zone Est (Chambre) : x ∈ [2.0, 5.0], z ∈ [-4.0, 1.1]
  addBox(3.5, 3.12, -1.45, 3.0, 0.16, 5.1, woodFloorMat, { climbable: true, name: 'floor-up-east' });

  // Sol carrelé visuel salle de bain
  const bathFloorVis = new THREE.Mesh(new THREE.PlaneGeometry(2.48, 5.2), bathTileMat);
  bathFloorVis.rotation.x = -Math.PI / 2;
  bathFloorVis.position.set(-3.75, 3.205, -1.35);
  scene.add(bathFloorVis);

  // Rambardes grimpables autour de la mezzanine (on peut grimper dessus et sauter sur Mamie !)
  addBox(-0.25, 3.66, 1.1, 4.5, 0.92, 0.08, darkWoodMat, { climbable: true, name: 'railing-south', visible: false });
  const rBarS = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.07, 0.1), darkWoodMat);
  rBarS.position.set(-0.25, 4.08, 1.1);
  scene.add(rBarS);
  for (let bx = -2.4; bx <= 1.9; bx += 0.54) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.88, 0.05), lightWoodMat);
    p.position.set(bx, 3.64, 1.1);
    scene.add(p);
  }
  // Côté ouest mezzanine
  const rBarW = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 5.1), darkWoodMat);
  rBarW.position.set(-2.5, 4.08, -1.45);
  scene.add(rBarW);
  for (let bz = -3.8; bz <= 1.0; bz += 0.6) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.88, 0.05), lightWoodMat);
    p.position.set(-2.5, 3.64, bz);
    scene.add(p);
  }
  addBox(-2.5, 3.66, -1.45, 0.08, 0.92, 5.1, darkWoodMat, { climbable: true, name: 'railing-west', visible: false });
  // Côté est mezzanine
  const rBarE = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 5.1), darkWoodMat);
  rBarE.position.set(2.0, 4.08, -1.45);
  scene.add(rBarE);
  for (let bz = -3.8; bz <= 1.0; bz += 0.6) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.88, 0.05), lightWoodMat);
    p.position.set(2.0, 3.64, bz);
    scene.add(p);
  }
  addBox(2.0, 3.66, -1.45, 0.08, 0.92, 5.1, darkWoodMat, { climbable: true, name: 'railing-east', visible: false });

  // Lumière étage
  const upLight = new THREE.PointLight(0xfff0d6, 2.0, 12, 1.5);
  upLight.position.set(1.2, 5.65, 0.5);
  scene.add(upLight);
  zoneLights.upstairs = upLight;

  // --- SALLE DE BAIN (Ouest étage) ---
  // Lavabo + meuble + robinet
  addBox(-4.52, 3.62, -1.1, 0.72, 0.84, 1.25, cabinetMat, { climbable: true, name: 'bath-vanity' });
  const mirror = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.8), new THREE.MeshStandardMaterial({ color: 0xcbe8f6, roughness: 0.08, metalness: 0.85 }));
  mirror.position.set(-4.97, 4.72, -1.1);
  mirror.rotation.y = Math.PI / 2;
  scene.add(mirror);
  refs.bathFaucetAnchor = new THREE.Vector3(-4.55, 4.05, -1.1);

  // WC fonctionnel
  addBox(-4.48, 3.42, -2.95, 0.65, 0.44, 0.52, ceramicMat, { climbable: true, name: 'wc-base' });
  addBox(-4.76, 3.82, -2.95, 0.24, 0.78, 0.5, ceramicMat, { climbable: true, name: 'wc-tank' });
  refs.wcAnchor = new THREE.Vector3(-4.4, 3.66, -2.95);

  // Étagères hautes salle de bain
  addBox(-4.72, 4.82, 0.55, 0.46, 0.05, 1.25, lightWoodMat, { climbable: true, name: 'bath-shelf-1' });
  addBox(-4.72, 5.32, 0.55, 0.46, 0.05, 1.25, lightWoodMat, { climbable: true, name: 'bath-shelf-2' });

  // --- CHAMBRE & BUREAU PC (Est/Sud étage) ---
  // Lit rebondissant & griffable
  addBox(3.75, 3.48, -2.35, 1.65, 0.56, 2.05, bedMat, { climbable: true, name: 'bed' });
  addBox(3.75, 3.92, -3.32, 1.68, 0.72, 0.14, darkWoodMat, { climbable: true, name: 'headboard' });
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.36), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  pillow.position.set(3.45, 3.83, -2.98);
  const pillow2 = pillow.clone(); pillow2.position.x = 4.05;
  scene.add(pillow, pillow2);
  bouncyZones.push(new THREE.Box3(new THREE.Vector3(2.9, 3.65, -3.35), new THREE.Vector3(4.6, 4.15, -1.3)));
  scratchZones.push({
    name: 'bed',
    box: new THREE.Box3(new THREE.Vector3(2.85, 3.2, -3.4), new THREE.Vector3(4.65, 4.1, -1.25)),
  });

  // Table de chevet
  addBox(4.55, 3.49, -0.78, 0.52, 0.58, 0.52, medWoodMat, { climbable: true, name: 'nightstand' });

  // Grande Armoire grimpable (top = 5.35m)
  addBox(4.52, 4.28, 1.55, 0.86, 2.16, 1.55, darkWoodMat, { castShadow: true, climbable: true, name: 'wardrobe' });
  const wdLine = new THREE.Mesh(new THREE.BoxGeometry(0.02, 2.0, 0.03), metalMat);
  wdLine.position.set(4.08, 4.28, 1.55);
  scene.add(wdLine);

  // Commode à tiroirs interactifs
  addBox(2.55, 3.62, -3.6, 1.05, 0.84, 0.55, medWoodMat, { climbable: true, name: 'dresser' });
  refs.dresserAnchor = new THREE.Vector3(2.55, 3.62, -3.32);

  // Bureau PC allumé
  addBox(0.35, 3.93, 3.45, 1.6, 0.06, 0.78, lightWoodMat, { climbable: true, name: 'pc-desk' });
  for (const [lx, lz] of [[-0.72, -0.32], [0.72, -0.32], [-0.72, 0.32], [0.72, 0.32]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.06), darkWoodMat);
    leg.position.set(0.35 + lx, 3.56, 3.45 + lz);
    scene.add(leg);
  }
  refs.pcDeskAnchor = new THREE.Vector3(0.35, 3.96, 3.45);

  // Petit Balcon ouvert (permet de sauter directement dans le jardin !)
  addBox(2.5, 3.12, 4.82, 1.9, 0.16, 1.5, wallExtMat, { climbable: true, name: 'balcony-floor' });
  addBox(2.5, 3.55, 5.54, 1.9, 0.72, 0.08, metalMat, { climbable: true, name: 'balcony-rail-s' });
  addBox(1.58, 3.55, 4.82, 0.08, 0.72, 1.48, metalMat, { climbable: true, name: 'balcony-rail-w' });
  addBox(3.42, 3.55, 4.82, 0.08, 0.72, 1.48, metalMat, { climbable: true, name: 'balcony-rail-e' });
}
