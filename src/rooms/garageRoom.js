import * as THREE from 'three';
import { createConcreteTexture, createBrickTexture, createSignTexture } from '../core/textures.js';

/**
 * Garage / Atelier (x ∈ [-11.5, -5.0], z ∈ [-3.8, 3.8], y ∈ [0, 3.2]).
 * Connecté à la maison (porte est) et au jardin/rue (grande porte sud ouverte).
 */
export function buildGarageRoom(ctx) {
  const { scene, addBox, refs, zoneLights } = ctx;

  const concreteMat = new THREE.MeshStandardMaterial({ map: createConcreteTexture(4, 4), roughness: 0.85 });
  const brickMat = new THREE.MeshStandardMaterial({ map: createBrickTexture(4, 2), roughness: 0.9 });
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x8d6346, roughness: 0.76 });
  const metalShelfMat = new THREE.MeshStandardMaterial({ color: 0x5c6770, roughness: 0.45, metalness: 0.65 });
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0xd0d4d8, roughness: 0.9 });

  // Sol béton visuel
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 7.6), concreteMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(-8.25, 0.002, 0);
  floor.receiveShadow = true;
  scene.add(floor);

  // Murs garage (partage le mur ouest de la maison à x = -5.08)
  addBox(-8.25, 1.6, -3.88, 6.66, 3.2, 0.16, brickMat, { climbable: true, name: 'wall-garage-n' });
  addBox(-11.58, 1.6, 0, 0.16, 3.2, 7.9, brickMat, { climbable: true, name: 'wall-garage-w' });
  // Mur sud avec grande porte de garage ouverte (x ∈ [-9.8, -6.5])
  addBox(-10.69, 1.6, 3.88, 1.78, 3.2, 0.16, brickMat, { climbable: true, name: 'wall-garage-sw' });
  addBox(-5.79, 1.6, 3.88, 1.42, 3.2, 0.16, brickMat, { climbable: true, name: 'wall-garage-se' });
  addBox(-8.15, 2.75, 3.88, 3.3, 0.9, 0.16, brickMat, { climbable: true, name: 'wall-garage-stop' });

  // Porte de garage relevée au plafond (visuel)
  const doorUp = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.08, 1.9), metalShelfMat);
  doorUp.position.set(-8.15, 2.55, 2.85);
  scene.add(doorUp);

  // Plafond & néon contrôlable par interrupteur
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 7.8), ceilMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(-8.25, 3.2, 0);
  scene.add(ceil);

  const neonMat = new THREE.MeshBasicMaterial({ color: 0xeefbff });
  const neonTube = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.16), neonMat);
  neonTube.position.set(-8.25, 3.12, -0.4);
  scene.add(neonTube);

  const gLight = new THREE.PointLight(0xdff6ff, 2.4, 12, 1.4);
  gLight.position.set(-8.25, 2.9, -0.4);
  scene.add(gLight);
  zoneLights.garage = gLight;
  refs.garageNeon = { light: gLight, mat: neonMat, on: true };

  // Enseigne atelier
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.42), new THREE.MeshStandardMaterial({ map: createSignTexture('GARAGE / ATELIER', '#263238', '#ffd166', '#4cc9f0') }));
  sign.position.set(-8.25, 2.18, -3.77);
  scene.add(sign);

  // Interrupteur néon mural (près de la porte maison)
  refs.garageSwitchAnchor = new THREE.Vector3(-5.22, 1.05, 1.05);

  // Établi robuste & grimpable (top = 0.88m)
  addBox(-8.5, 0.85, -3.22, 4.6, 0.06, 0.96, benchMat, { castShadow: true, climbable: true, name: 'workbench-top' });
  addBox(-10.55, 0.41, -3.22, 0.14, 0.82, 0.86, metalShelfMat, { climbable: true, name: 'workbench-leg' });
  addBox(-6.45, 0.41, -3.22, 0.14, 0.82, 0.86, metalShelfMat, { climbable: true, name: 'workbench-leg' });
  refs.grinderAnchor = new THREE.Vector3(-9.7, 0.88, -3.22);

  // Étagères métalliques HAUTES grimpables (pots de peinture !)
  const shX = -11.05;
  addBox(shX, 1.25, -2.05, 0.62, 2.5, 0.06, metalShelfMat, { climbable: true, name: 'gshelf-post' });
  addBox(shX, 1.25, 1.85, 0.62, 2.5, 0.06, metalShelfMat, { climbable: true, name: 'gshelf-post' });
  for (const sy of [0.55, 1.15, 1.75, 2.35]) {
    addBox(shX, sy - 0.025, -0.1, 0.62, 0.05, 3.85, metalShelfMat, { climbable: true, name: `gshelf-${sy}` });
  }

  // Petit escabeau / marche-pied près des étagères
  addBox(-9.8, 0.25, 0.5, 0.55, 0.5, 0.55, benchMat, { climbable: true, name: 'step-stool' });
}
