import * as THREE from 'three';
import {
  createGrassTexture,
  createAsphaltTexture,
  createBrickTexture,
  createButcherTileTexture,
  createCountertopTexture,
  createSignTexture,
  createAwningTexture,
} from '../core/textures.js';

/**
 * Extérieur (Jardin + Rue) & La Boucherie du quartier (z ∈ [4.0, 21.2]).
 */
export function buildExteriorAndButcher(ctx) {
  const { scene, addBox, refs, zoneLights } = ctx;

  const grassMat = new THREE.MeshStandardMaterial({ map: createGrassTexture(8, 5), roughness: 0.96 });
  const asphaltMat = new THREE.MeshStandardMaterial({ map: createAsphaltTexture(6, 2), roughness: 0.92 });
  const brickMat = new THREE.MeshStandardMaterial({ map: createBrickTexture(5, 1.2), roughness: 0.9 });
  const butcherTileMat = new THREE.MeshStandardMaterial({ map: createButcherTileTexture(4, 3), roughness: 0.4 });
  const butcherWallMat = new THREE.MeshStandardMaterial({ color: 0xf8f3f1, roughness: 0.72 });
  const counterMat = new THREE.MeshStandardMaterial({ map: createCountertopTexture(3, 1), roughness: 0.3, metalness: 0.08 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xc8d0d8, roughness: 0.25, metalness: 0.85 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f4e37, roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x4b8b3b, roughness: 0.85 });

  // Herbe jardin (z: 4..10.6)
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(28, 7.0), grassMat);
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(-1.5, 0.002, 7.1);
  grass.receiveShadow = true;
  scene.add(grass);

  // Allée béton depuis la porte du garage
  const drive = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 6.8), asphaltMat);
  drive.rotation.x = -Math.PI / 2;
  drive.position.set(-8.15, 0.005, 7.2);
  drive.receiveShadow = true;
  scene.add(drive);

  // Chemin vers la boucherie
  const path = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 6.6), new THREE.MeshStandardMaterial({ color: 0xd9cfc1, roughness: 0.9 }));
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.005, 7.3);
  path.receiveShadow = true;
  scene.add(path);

  // Rue asphaltée (z: 10.6..14.6)
  const street = new THREE.Mesh(new THREE.PlaneGeometry(30, 4.0), asphaltMat);
  street.rotation.x = -Math.PI / 2;
  street.position.set(-1.5, 0.003, 12.6);
  street.receiveShadow = true;
  scene.add(street);

  // Bandes passage piéton
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf4f4f0 });
  for (let x = -1.1; x <= 1.1; x += 0.55) {
    const st = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 2.4), stripeMat);
    st.rotation.x = -Math.PI / 2;
    st.position.set(x, 0.008, 12.6);
    scene.add(st);
  }

  // Murets de jardin grimpables (passage central large vers la rue)
  addBox(-3.9, 0.42, 10.45, 4.8, 0.84, 0.28, brickMat, { castShadow: true, climbable: true, name: 'garden-wall-w' });
  addBox(3.75, 0.42, 10.45, 4.5, 0.84, 0.28, brickMat, { castShadow: true, climbable: true, name: 'garden-wall-e' });
  addBox(-11.8, 0.55, 11.5, 0.3, 1.1, 16.0, brickMat, { climbable: true, name: 'boundary-w' });
  addBox(6.2, 0.55, 11.5, 0.3, 1.1, 16.0, brickMat, { climbable: true, name: 'boundary-e' });

  // Arbres low-poly dans le jardin
  const addTree = (tx, tz, sc = 1) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * sc, 0.26 * sc, 1.6 * sc, 7), trunkMat);
    trunk.position.set(tx, 0.8 * sc, tz);
    trunk.castShadow = true;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.15 * sc, 2.4 * sc, 7), leafMat);
    crown.position.set(tx, 2.4 * sc, tz);
    crown.castShadow = true;
    scene.add(trunk, crown);
  };
  addTree(4.3, 6.9, 1.05);
  addTree(-4.6, 8.2, 0.9);
  addTree(-10.8, 8.5, 1.0);

  // ------------------------------------------------------------------
  // LA BOUCHERIE DU QUARTIER (x ∈ [-4.5, 4.5], z ∈ [14.6, 21.2])
  // ------------------------------------------------------------------
  const bFloor = new THREE.Mesh(new THREE.PlaneGeometry(9.0, 6.6), butcherTileMat);
  bFloor.rotation.x = -Math.PI / 2;
  bFloor.position.set(0, 0.004, 17.9);
  bFloor.receiveShadow = true;
  scene.add(bFloor);

  // Façade ouverte au milieu (porte x ∈ [-2.0, 2.0])
  addBox(-3.3, 1.7, 14.65, 2.6, 3.4, 0.18, brickMat, { climbable: true, name: 'butcher-front-w' });
  addBox(3.3, 1.7, 14.65, 2.6, 3.4, 0.18, brickMat, { climbable: true, name: 'butcher-front-e' });
  addBox(0, 2.95, 14.65, 4.0, 0.9, 0.18, brickMat, { climbable: true, name: 'butcher-front-top' });
  // Murs latéraux & fond boucherie
  addBox(-4.58, 1.7, 17.9, 0.18, 3.4, 6.7, butcherWallMat, { climbable: true, name: 'butcher-west' });
  addBox(4.58, 1.7, 17.9, 0.18, 3.4, 6.7, butcherWallMat, { climbable: true, name: 'butcher-east' });
  addBox(0, 1.7, 21.25, 9.32, 3.4, 0.18, butcherWallMat, { climbable: true, name: 'butcher-back' });

  // Plafond boucherie
  const bCeil = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 6.7), butcherWallMat);
  bCeil.rotation.x = Math.PI / 2;
  bCeil.position.set(0, 3.4, 17.9);
  scene.add(bCeil);

  // Auvent rayé rouge & blanc + Enseigne
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.12, 1.15),
    new THREE.MeshStandardMaterial({ map: createAwningTexture(), roughness: 0.7 })
  );
  awning.position.set(0, 2.62, 14.1);
  awning.rotation.x = 0.25;
  scene.add(awning);

  const bSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 0.72),
    new THREE.MeshStandardMaterial({ map: createSignTexture('BOUCHERIE\nDU QUARTIER', '#8b1e24', '#fff7eb', '#ffd166') })
  );
  bSign.position.set(0, 3.05, 14.54);
  bSign.rotation.y = Math.PI;
  scene.add(bSign);

  const bLight = new THREE.PointLight(0xfff5e8, 2.4, 13, 1.4);
  bLight.position.set(0, 3.1, 17.6);
  scene.add(bLight);
  zoneLights.butcher = bLight;

  // Comptoir & vitrine boucherie (grimpable !)
  addBox(-0.5, 0.44, 17.9, 6.0, 0.88, 0.96, new THREE.MeshStandardMaterial({ color: 0xefefef, roughness: 0.35 }), {
    castShadow: true, climbable: true, name: 'butcher-counter-base',
  });
  addBox(-0.5, 0.9, 17.9, 6.1, 0.05, 1.02, counterMat, { castShadow: true, climbable: true, name: 'butcher-counter-top' });
  // Vitre basse avant (déco, laisse attraper les steaks par-dessus facilement)
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(5.9, 0.28, 0.03),
    new THREE.MeshStandardMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.28, roughness: 0.05 })
  );
  glass.position.set(-0.5, 1.06, 17.42);
  scene.add(glass);

  // Balance fonctionnelle sur le comptoir
  refs.scaleAnchor = new THREE.Vector3(-2.1, 0.925, 17.9);

  // Barre métallique à jambons & saucissons (au plafond derrière le comptoir)
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 6.8, 8), metalMat);
  rail.rotation.z = Math.PI / 2;
  rail.position.set(-0.4, 2.38, 19.6);
  scene.add(rail);
  for (const hx of [-3.6, 2.8]) {
    const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.02, 6), metalMat);
    hanger.position.set(hx, 2.89, 19.6);
    scene.add(hanger);
  }
  refs.meatRailY = 2.38;
  refs.meatRailZ = 19.6;

  // Étagère grimpable boucherie (pyramide de boîtes de conserve)
  addBox(3.92, 0.55, 18.2, 0.65, 0.05, 3.2, metalMat, { climbable: true, name: 'butcher-shelf-1' });
  addBox(3.92, 1.15, 18.2, 0.65, 0.05, 3.2, metalMat, { climbable: true, name: 'butcher-shelf-2' });
  addBox(3.92, 1.75, 18.2, 0.65, 0.05, 3.2, metalMat, { climbable: true, name: 'butcher-shelf-3' });
  addBox(3.92, 0.9, 16.6, 0.65, 1.8, 0.06, metalMat, { climbable: true, name: 'butcher-shelf-post' });
  addBox(3.92, 0.9, 19.8, 0.65, 1.8, 0.06, metalMat, { climbable: true, name: 'butcher-shelf-post' });
}
