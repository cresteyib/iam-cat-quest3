import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { buildHouseRoom } from './houseRoom.js';
import { buildGarageRoom } from './garageRoom.js';
import { buildExteriorAndButcher } from './exteriorButcher.js';

/**
 * Assemble le monde multi-pièces connecté (sans temps de chargement) :
 * - Maison de Mamie (RDC Salon/Cuisine + Étage Salle de bain/Chambre/PC/Balcon)
 * - Garage / Atelier (connecté à la maison et au jardin)
 * - Jardin & Rue + La Boucherie du quartier
 */
export function buildWorld(scene, world, physicsMaterial, missionSystem) {
  const ctx = {
    scene,
    world,
    physicsMaterial,
    missionSystem,
    staticColliders: [],
    scratchZones: [],
    bouncyZones: [],
    zoneLights: {},
    refs: {},
  };

  // Sol physique épais unique (Box) couvrant tout le quartier (évite le bug Plane/SAPBroadphase)
  const groundBody = new CANNON.Body({
    mass: 0,
    material: physicsMaterial,
    shape: new CANNON.Box(new CANNON.Vec3(18, 0.25, 18)),
  });
  groundBody.position.set(-1.5, -0.25, 9.0);
  world.addBody(groundBody);

  // Helper partagé Three.js + Cannon-es + CatPlayer staticColliders
  ctx.addBox = (x, y, z, w, h, d, material, opts = {}) => {
    const {
      climbable = true,
      solid = true,
      castShadow = false,
      receiveShadow = true,
      name = 'box',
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

    if (withPhysics && solid) {
      const body = new CANNON.Body({
        mass: 0,
        material: physicsMaterial,
        shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)),
      });
      body.position.set(x, y, z);
      world.addBody(body);
    }

    if (solid) {
      ctx.staticColliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y - h / 2,
        maxY: y + h / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        climbable,
        name,
      });
    }
    return mesh;
  };

  buildHouseRoom(ctx);
  buildGarageRoom(ctx);
  buildExteriorAndButcher(ctx);

  const teleports = {
    salon: new THREE.Vector3(-0.35, 0, -0.25),
    etage: new THREE.Vector3(-1.3, 3.22, 1.5),
    garage: new THREE.Vector3(-7.6, 0, 0.7),
    jardin: new THREE.Vector3(0.0, 0, 7.2),
    boucherie: new THREE.Vector3(0.0, 0, 15.8),
  };

  return {
    staticColliders: ctx.staticColliders,
    scratchZones: ctx.scratchZones,
    bouncyZones: ctx.bouncyZones,
    refs: ctx.refs,
    zoneLights: ctx.zoneLights,
    teleports,
    spawnPos: teleports.salon.clone(),
    getZoneName(x, y, z) {
      if (z >= 14.3) return 'Boucherie';
      if (z >= 4.0) return 'Jardin / Rue';
      if (x < -5.0) return 'Garage';
      if (y >= 2.85) return 'Étage';
      return x > 1.3 ? 'Cuisine' : 'Salon';
    },
  };
}
