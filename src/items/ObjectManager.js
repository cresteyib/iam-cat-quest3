import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createVaseTexture, createMarbledMeatTexture } from '../core/textures.js';
import { PaintSplatPool } from '../core/particles.js';

/**
 * Gestionnaire de tous les objets dynamiques du quartier :
 * - Vases/verres/flacons/bocal/lampes cassables (pool d'éclats InstancedMesh)
 * - Pots de peinture (taches persistantes au sol)
 * - Jambons & saucissons suspendus à des crochets (pendule physique décrochable)
 * - Outils (perceuse, soufflette, marteau, télécommande, poêle, casserole)
 * - Dentier 3D, steaks hachés, côtelettes, nains de jardin, boîtes de conserve, PC pushable
 */
export class ObjectManager {
  constructor(scene, world, physicsMaterial, audio, missionSystem, particles) {
    this.scene = scene;
    this.world = world;
    this.physicsMaterial = physicsMaterial;
    this.audio = audio;
    this.missionSystem = missionSystem;
    this.particles = particles;

    this.splats = new PaintSplatPool(scene, 16);
    this.objects = [];
    this.pendingShatters = [];
    this.graceTimer = 1.25;
    this.onAngerEvent = null;

    // Pool InstancedMesh unique pour tous les éclats (56 max -> 1 draw call Quest 3)
    this.maxShards = 56;
    const sGeo = new THREE.BoxGeometry(0.045, 0.025, 0.045);
    const sMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
    this.shardInstanced = new THREE.InstancedMesh(sGeo, sMat, this.maxShards);
    this.shardInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shardInstanced.frustumCulled = false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);
    this.shardBodies = [];
    for (let i = 0; i < this.maxShards; i++) {
      this.shardInstanced.setMatrixAt(i, zero);
      this.shardInstanced.setColorAt(i, white);
      const b = new CANNON.Body({
        mass: 0.05,
        material: this.physicsMaterial,
        shape: new CANNON.Box(new CANNON.Vec3(0.022, 0.012, 0.022)),
      });
      b.sleepSpeedLimit = 0.25;
      b.sleepTimeLimit = 0.8;
      this.shardBodies.push({ active: false, body: b });
    }
    this.shardInstanced.instanceMatrix.needsUpdate = true;
    this.shardInstanced.instanceColor.needsUpdate = true;
    scene.add(this.shardInstanced);
    this.shardCursor = 0;

    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();
    this.goldfishMesh = null;
    this.extraDentures = null;

    this._initAllObjects();
  }

  _register(spec) {
    const {
      type, label, mesh, body, pos, mass,
      breakable = null, cookable = false, flammable = false, metal = false,
      toolType = null, shatterColor = 0xe8dfd1, hookPos = null, isHighItem = false,
    } = spec;

    body.linearDamping = 0.16;
    body.angularDamping = 0.28;
    body.sleepSpeedLimit = 0.18;
    body.sleepTimeLimit = 0.65;
    body.position.set(pos.x, pos.y, pos.z);

    const obj = {
      type, label, mesh, body,
      initPos: new THREE.Vector3(pos.x, pos.y, pos.z),
      origMass: mass,
      breakable, cookable, flammable, metal, toolType, shatterColor,
      broken: false,
      held: false,
      isHighItem,
      highDropped: false,
      steakStolen: false,
      dentureStolen: false,
      cookProgress: 0,
      burnProgress: 0,
      lastSwatTime: 0,
      // Pendule physique pour jambons / saucissons
      hanging: Boolean(hookPos),
      hookPos: hookPos ? hookPos.clone() : null,
      swingAngle: (Math.random() - 0.5) * 0.15,
      swingVel: 0,
      swingAxisZ: Math.random() > 0.5,
      hookLen: hookPos ? Math.max(0.25, hookPos.y - pos.y) : 0.4,
      ropeLine: null,
    };

    if (hookPos) {
      const lineGeo = new THREE.CylinderGeometry(0.008, 0.008, obj.hookLen, 5);
      const lineMat = new THREE.MeshStandardMaterial({ color: 0xc8d0d8, metalness: 0.85, roughness: 0.25 });
      const rope = new THREE.Mesh(lineGeo, lineMat);
      rope.position.set(hookPos.x, hookPos.y - obj.hookLen / 2, hookPos.z);
      this.scene.add(rope);
      obj.ropeLine = rope;
      body.type = CANNON.Body.KINEMATIC;
      body.mass = 0;
      body.updateMassProperties();
    }

    body.addEventListener('collide', (e) => {
      if (this.graceTimer > 0 || obj.held || obj.broken || obj.hanging) return;
      const impact = Math.abs(e.contact.getImpactVelocityAlongNormal());
      const speed = body.velocity.length();

      if (obj.breakable && (impact > 2.15 || speed > 2.6)) {
        if (!this.pendingShatters.includes(obj)) this.pendingShatters.push(obj);
        return;
      }

      if (impact > 1.35) {
        if (obj.metal) this.audio.playMetalClank(impact * 0.4);
        else this.audio.playThud(impact * 0.35);
      }
    });

    mesh.position.set(pos.x, pos.y, pos.z);
    this.scene.add(mesh);
    this.world.addBody(body);
    this.objects.push(obj);
    return obj;
  }

  _vaseGeo() {
    if (!this.__vaseGeo) {
      const pts = [
        new THREE.Vector2(0, 0), new THREE.Vector2(0.065, 0),
        new THREE.Vector2(0.092, 0.085), new THREE.Vector2(0.084, 0.155),
        new THREE.Vector2(0.045, 0.215), new THREE.Vector2(0.062, 0.26),
        new THREE.Vector2(0.052, 0.26),
      ];
      this.__vaseGeo = new THREE.LatheGeometry(pts, 10);
      this.__vaseGeo.translate(0, -0.13, 0);
    }
    return this.__vaseGeo;
  }

  _makeDenturesMesh() {
    const g = new THREE.Group();
    const gumMat = new THREE.MeshStandardMaterial({ color: 0xe68497, roughness: 0.45 });
    const toothMat = new THREE.MeshStandardMaterial({ color: 0xfffef7, roughness: 0.25 });
    const upper = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.012, 6, 12, Math.PI), gumMat);
    upper.rotation.x = Math.PI / 2;
    upper.position.y = 0.012;
    const lower = upper.clone();
    lower.position.y = -0.012;
    g.add(upper, lower);
    for (let i = 0; i < 6; i++) {
      const a = 0.2 + (i / 5) * (Math.PI - 0.4);
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.016, 0.012), toothMat);
      t.position.set(Math.cos(a) * 0.042, 0.004, Math.sin(a) * 0.042);
      g.add(t);
    }
    return g;
  }

  _makeHamMesh() {
    const g = new THREE.Group();
    const meatMat = new THREE.MeshStandardMaterial({ map: createMarbledMeatTexture(0), roughness: 0.55 });
    const boneMat = new THREE.MeshStandardMaterial({ color: 0xf4ece1, roughness: 0.6 });
    const main = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), meatMat);
    main.scale.set(0.85, 1.38, 0.72);
    main.castShadow = true;
    const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.16, 7), boneMat);
    bone.position.y = 0.21;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 6), boneMat);
    knob.position.y = 0.29;
    g.add(main, bone, knob);
    return g;
  }

  _initAllObjects() {
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xdcf4ff, transparent: true, opacity: 0.68, roughness: 0.08 });
    const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xf8f5ef, roughness: 0.25 });

    // ==================== A. MAISON RDC ====================
    // 5 Vases cassables
    [
      { x: -2.4, y: 0.44 + 0.14, z: -1.18, p: 0, c: 0x2e6f95 },
      { x: -1.98, y: 0.56 + 0.14, z: -3.45, p: 1, c: 0xc1121f },
      { x: -4.6, y: 1.54 + 0.14, z: -1.55, p: 2, c: 0x588157, hi: true },
      { x: 4.48, y: 0.9 + 0.14, z: -3.15, p: 3, c: 0x7b2cbf },
      { x: 2.25, y: 0.78 + 0.14, z: 1.15, p: 4, c: 0x0284c7 },
    ].forEach((v) => {
      const mesh = new THREE.Mesh(this._vaseGeo(), new THREE.MeshStandardMaterial({ map: createVaseTexture(v.p), roughness: 0.28 }));
      mesh.castShadow = true;
      this._register({
        type: 'vase', label: 'Vase', mesh,
        body: new CANNON.Body({ mass: 0.6, material: this.physicsMaterial, shape: new CANNON.Cylinder(0.068, 0.075, 0.26, 8) }),
        pos: v, mass: 0.6, breakable: 'ceramic', shatterColor: v.c, isHighItem: Boolean(v.hi),
      });
    });

    // Télécommande TV
    {
      const g = new THREE.Group();
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.022, 0.17), new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.4 }));
      const pwr = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.008, 0.015), new THREE.MeshBasicMaterial({ color: 0xe63946 }));
      pwr.position.set(-0.01, 0.012, -0.055);
      g.add(s, pwr);
      this._register({
        type: 'remote', label: 'Télécommande TV', mesh: g,
        body: new CANNON.Body({ mass: 0.2, material: this.physicsMaterial, shape: new CANNON.Box(new CANNON.Vec3(0.028, 0.012, 0.085)) }),
        pos: { x: -3.05, y: 0.44 + 0.022, z: -1.32 }, mass: 0.2, toolType: 'remote',
      });
    }

    // Dentier de Mamie dans un verre d'eau (table d'appoint)
    {
      const dent = this._makeDenturesMesh();
      this._register({
        type: 'dentures', label: 'Dentier de Mamie', mesh: dent,
        body: new CANNON.Body({ mass: 0.16, material: this.physicsMaterial, shape: new CANNON.Box(new CANNON.Vec3(0.05, 0.028, 0.04)) }),
        pos: { x: -1.25, y: 0.52 + 0.042, z: 0.55 }, mass: 0.16,
      });
    }

    // Ustensiles cuisine : Poêle, Casserole, Poisson
    {
      const g = new THREE.Group();
      const panMat = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.4, metalness: 0.72 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.04, 10), panMat);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.2), new THREE.MeshStandardMaterial({ color: 0x6b4226 }));
      handle.position.set(0, 0.01, 0.19);
      g.add(base, handle);
      this._register({
        type: 'pan', label: 'Poêle', mesh: g,
        body: new CANNON.Body({ mass: 0.65, material: this.physicsMaterial, shape: new CANNON.Box(new CANNON.Vec3(0.12, 0.025, 0.18)) }),
        pos: { x: 4.5, y: 0.9 + 0.035, z: -1.55 }, mass: 0.65, metal: true, toolType: 'pan',
      });
    }
    {
      const g = new THREE.Group();
      const m = new THREE.MeshStandardMaterial({ color: 0xbac2c9, roughness: 0.22, metalness: 0.88 });
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.105, 0.11, 10), m);
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, 0.17), m);
      h.position.set(0, 0.03, 0.17);
      g.add(pot, h);
      this._register({
        type: 'saucepan', label: 'Casserole', mesh: g,
        body: new CANNON.Body({ mass: 0.75, material: this.physicsMaterial, shape: new CANNON.Cylinder(0.11, 0.105, 0.11, 8) }),
        pos: { x: 3.1, y: 0.9 + 0.068, z: -3.52 }, mass: 0.75, metal: true, toolType: 'pan',
      });
    }
    {
      const g = new THREE.Group();
      const fGeo = new THREE.SphereGeometry(0.06, 9, 7); fGeo.scale(0.6, 0.9, 2.2);
      const fb = new THREE.Mesh(fGeo, new THREE.MeshStandardMaterial({ color: 0x3b8ea5, roughness: 0.35 }));
      fb.rotation.z = Math.PI / 2;
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.08, 4), new THREE.MeshStandardMaterial({ color: 0x9bd1e5 }));
      tail.rotation.x = Math.PI / 2; tail.scale.set(1.2, 1, 0.32); tail.position.z = -0.145;
      g.add(fb, tail);
      this._register({
        type: 'fish', label: 'Poisson frais', mesh: g,
        body: new CANNON.Body({ mass: 0.38, material: this.physicsMaterial, shape: new CANNON.Box(new CANNON.Vec3(0.06, 0.038, 0.14)) }),
        pos: { x: 4.48, y: 0.922 + 0.05, z: 1.32 }, mass: 0.38, cookable: true,
      });
    }

    // Piles en hauteur (étagère murale cuisine, dessus frigo, bibliothèque) -> Mission #5 & #7
    const highBreakables = [
      { x: 2.55, y: 1.48 + 0.06, z: -3.76, kind: 'glass', c: 0x74c0fc },
      { x: 2.95, y: 1.48 + 0.06, z: -3.76, kind: 'ceramic', c: 0xf4a261 },
      { x: 3.35, y: 1.48 + 0.06, z: -3.76, kind: 'glass', c: 0x99e9f2 },
      { x: 4.45, y: 1.96 + 0.08, z: 2.75, kind: 'ceramic', c: 0xe76f51 },
      { x: 4.45, y: 1.96 + 0.08, z: 3.15, kind: 'glass', c: 0x69db7c },
      { x: -4.6, y: 2.08 + 0.08, z: -1.55, kind: 'ceramic', c: 0xffd166 },
      { x: -4.6, y: 2.08 + 0.08, z: -2.15, kind: 'glass', c: 0xd0bfff },
    ];
    for (const hb of highBreakables) {
      const m = new THREE.Mesh(
        hb.kind === 'glass' ? new THREE.CylinderGeometry(0.048, 0.042, 0.13, 8) : new THREE.CylinderGeometry(0.09, 0.07, 0.05, 10),
        hb.kind === 'glass' ? glassMat : new THREE.MeshStandardMaterial({ color: hb.c, roughness: 0.25 })
      );
      const h = hb.kind === 'glass' ? 0.13 : 0.05;
      this._register({
        type: hb.kind, label: hb.kind === 'glass' ? 'Verre / Bocal' : 'Assiette', mesh: m,
        body: new CANNON.Body({ mass: 0.26, material: this.physicsMaterial, shape: new CANNON.Cylinder(0.06, 0.06, h, 8) }),
        pos: { x: hb.x, y: hb.y + h / 2, z: hb.z }, mass: 0.26,
        breakable: hb.kind, shatterColor: hb.c, isHighItem: true,
      });
    }

    // Livres & Papier toilette (inflammables sur la plaque !)
    [
      { x: -4.6, y: 0.5 + 0.036, z: -2.15, c: 0x2a9d8f, hi: false },
      { x: -4.6, y: 1.02 + 0.036, z: -1.65, c: 0xd62828, hi: false },
      { x: 2.52, y: 0.78 + 0.036, z: 1.05, c: 0xb5179e, hi: false },
    ].forEach((b) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.048, 0.24), new THREE.MeshStandardMaterial({ color: b.c, roughness: 0.72 }));
      this._register({
        type: 'book', label: 'Livre', mesh,
        body: new CANNON.Body({ mass: 0.42, material: this.physicsMaterial, shape: new CANNON.Box(new CANNON.Vec3(0.09, 0.024, 0.12)) }),
        pos: b, mass: 0.42, flammable: true, isHighItem: b.hi,
      });
    });

    const addTP = (x, y, z) => {
      const g = new THREE.Group();
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.12, 10), ceramicMat);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.124, 8), new THREE.MeshStandardMaterial({ color: 0xa68966 }));
      g.add(roll, core);
      this._register({
        type: 'tp', label: 'Papier toilette', mesh: g,
        body: new CANNON.Body({ mass: 0.14, material: this.physicsMaterial, shape: new CANNON.Cylinder(0.062, 0.062, 0.12, 8) }),
        pos: { x, y, z }, mass: 0.14, flammable: true,
      });
    };
    addTP(1.98, 0.78 + 0.072, 1.38);
    addTP(-4.35, 4.04 + 0.072, -0.68); // Salle de bain

    // ==================== B. ÉTAGE ====================
    // 3 Flacons parfum verre (bord lavabo) + dentier de secours
    [-1.42, -1.15, -0.85].forEach((pz, i) => {
      const col = [0xff8fab, 0x90e0ef, 0xc77dff][i];
      const g = new THREE.Group();
      const bot = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 0.055), new THREE.MeshStandardMaterial({ color: col, transparent: true, opacity: 0.75, roughness: 0.1 }));
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.032, 8), new THREE.MeshStandardMaterial({ color: 0xffd166, metalness: 0.85 }));
      cap.position.y = 0.07;
      g.add(bot, cap);
      this._register({
        type: 'perfume', label: 'Flacon parfum', mesh: g,
        body: new CANNON.Body({ mass: 0.18, material: this.physicsMaterial, shape: new CANNON.Box(new CANNON.Vec3(0.03, 0.068, 0.03)) }),
        pos: { x: -4.28, y: 4.04 + 0.08, z: pz }, mass: 0.18, breakable: 'glass', shatterColor: col,
      });
    });

    // Bouteilles salle de bain en hauteur
    [-0.25, 0.45].forEach((sz, i) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.17, 8), glassMat);
      this._register({
        type: 'bottle', label: 'Flacon verre', mesh,
        body: new CANNON.Body({ mass: 0.22, material: this.physicsMaterial, shape: new CANNON.Cylinder(0.042, 0.042, 0.17, 8) }),
        pos: { x: -4.7, y: 4.82 + 0.1, z: sz + 0.35 }, mass: 0.22, breakable: 'glass', shatterColor: i ? 0x74c0fc : 0xa5d8ff, isHighItem: true,
      });
    });

    // Lampe de chevet cassable + Bocal à poisson rouge
    {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.14, 8), ceramicMat);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.13, 10), new THREE.MeshStandardMaterial({ color: 0xffe5b4 }));
      shade.position.y = 0.16;
      g.add(base, shade);
      this._register({
        type: 'lamp', label: 'Lampe de chevet', mesh: g,
        body: new CANNON.Body({ mass: 0.4, material: this.physicsMaterial, shape: new CANNON.Cylinder(0.08, 0.08, 0.25, 8) }),
        pos: { x: 4.55, y: 3.78 + 0.14, z: -0.78 }, mass: 0.4, breakable: 'ceramic', shatterColor: 0xffe5b4,
      });
    }
    {
      const g = new THREE.Group();
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), glassMat);
      const fish = new THREE.Mesh(new THREE.SphereGeometry(0.025, 7, 6), new THREE.MeshBasicMaterial({ color: 0xff6b00 }));
      fish.scale.set(1.5, 0.9, 0.7);
      this.goldfishMesh = fish;
      g.add(bowl, fish);
      this._register({
        type: 'fishbowl', label: 'Bocal à poisson rouge', mesh: g,
        body: new CANNON.Body({ mass: 0.55, material: this.physicsMaterial, shape: new CANNON.Sphere(0.11) }),
        pos: { x: 2.55, y: 4.04 + 0.125, z: -3.6 }, mass: 0.55, breakable: 'glass', shatterColor: 0xff8c42,
      });
    }

    // Cartons / Valises en haut de la grande armoire (y = 5.36)
    [1.15, 1.65, 2.05].forEach((az, i) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.24, 0.36),
        new THREE.MeshStandardMaterial({ color: [0xb98a5b, 0x8d3b32, 0x457b9d][i], roughness: 0.8 })
      );
      this._register({
        type: 'box', label: i === 0 ? 'Carton' : 'Valise', mesh: m,
        body: new CANNON.Body({ mass: 0.35, material: this.physicsMaterial, shape: new CANNON.Box(new CANNON.Vec3(0.16, 0.12, 0.18)) }),
        pos: { x: 4.48, y: 5.36 + 0.135, z: az }, mass: 0.35, flammable: true, isHighItem: true,
      });
    });

    // Souris & enceintes pushables sur le bureau PC
    [-0.18, 0.88].forEach((sx) => {
      const spk = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.1), new THREE.MeshStandardMaterial({ color: 0x22252a }));
      this._register({
        type: 'speaker', label: 'Enceinte PC', mesh: spk,
        body: new CANNON.Body({ mass: 0.24, material: this.physicsMaterial, shape: new CANNON.Box(new CANNON.Vec3(0.05, 0.08, 0.05)) }),
        pos: { x: sx, y: 3.96 + 0.092, z: 3.45 }, mass: 0.24,
      });
    });

    // ==================== C. GARAGE / ATELIER ====================
    // Perceuse / Visseuse
    {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.22), new THREE.MeshStandardMaterial({ color: 0xffbe0b, roughness: 0.4 }));
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.13, 0.06), new THREE.MeshStandardMaterial({ color: 0x22252a }));
      grip.position.set(0, -0.09, 0.05);
      const chuck = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.028, 0.11, 8), new THREE.MeshStandardMaterial({ color: 0xc8d0d8, metalness: 0.9 }));
      chuck.rotation.x = Math.PI / 2;
      chuck.position.set(0, 0.01, -0.15);
      g.add(body, grip, chuck);
      g.userData.chuck = chuck;
      this._register({
        type: 'drill', label: 'Perceuse', mesh: g,
        body: new CANNON.Body({ mass: 0.55, material: this.physicsMaterial, shape: new CANNON.Box(new CANNON.Vec3(0.06, 0.1, 0.15)) }),
        pos: { x: -7.1, y: 0.88 + 0.11, z: -3.22 }, mass: 0.55, metal: true, toolType: 'drill',
      });
    }

    // Soufflette / Compresseur d'air
    {
      const g = new THREE.Group();
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.2, 8), new THREE.MeshStandardMaterial({ color: 0x00b4d8, metalness: 0.6 }));
      tank.rotation.x = Math.PI / 2;
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.016, 0.14, 6), new THREE.MeshStandardMaterial({ color: 0xd0d6dc, metalness: 0.9 }));
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.z = -0.16;
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.05), new THREE.MeshStandardMaterial({ color: 0xe63946 }));
      handle.position.set(0, -0.06, 0.04);
      g.add(tank, nozzle, handle);
      this._register({
        type: 'blower', label: 'Soufflette d’air', mesh: g,
        body: new CANNON.Body({ mass: 0.42, material: this.physicsMaterial, shape: new CANNON.Box(new CANNON.Vec3(0.05, 0.08, 0.14)) }),
        pos: { x: -7.75, y: 0.88 + 0.095, z: -3.22 }, mass: 0.42, metal: true, toolType: 'blower',
      });
    }

    // Marteau (explose tout d'un coup !)
    {
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.28, 7), new THREE.MeshStandardMaterial({ color: 0xa47148 }));
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.13), new THREE.MeshStandardMaterial({ color: 0x5c6770, metalness: 0.85 }));
      head.position.y = 0.12;
      g.add(shaft, head);
      this._register({
        type: 'hammer', label: 'Marteau', mesh: g,
        body: new CANNON.Body({ mass: 0.65, material: this.physicsMaterial, shape: new CANNON.Box(new CANNON.Vec3(0.04, 0.15, 0.07)) }),
        pos: { x: -8.35, y: 0.88 + 0.16, z: -3.22 }, mass: 0.65, metal: true, toolType: 'hammer',
      });
    }

    // 2 Clés métalliques (étincelles sur la meuleuse !)
    [-6.65, -8.85].forEach((kx) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.018, 0.22), new THREE.MeshStandardMaterial({ color: 0xd0d6dc, metalness: 0.9, roughness: 0.25 }));
      this._register({
        type: 'wrench', label: 'Clé métallique', mesh: m,
        body: new CANNON.Body({ mass: 0.32, material: this.physicsMaterial, shape: new CANNON.Box(new CANNON.Vec3(0.02, 0.012, 0.11)) }),
        pos: { x: kx, y: 0.88 + 0.025, z: -3.15 }, mass: 0.32, metal: true,
      });
    });

    // 5 Pots de peinture sur les étagères métalliques hautes (taches persistantes !)
    [
      { z: -1.45, y: 1.75, c: 0xe63946 },
      { z: -0.65, y: 1.75, c: 0x1982c4 },
      { z: 0.25, y: 1.15, c: 0xffca3a },
      { z: 0.95, y: 1.75, c: 0x52b788 },
      { z: -0.15, y: 2.35, c: 0x9d4edd },
    ].forEach((pc) => {
      const g = new THREE.Group();
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.2, 10), new THREE.MeshStandardMaterial({ color: 0xb0b8c0, metalness: 0.72, roughness: 0.3 }));
      const label = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.1, 10), new THREE.MeshStandardMaterial({ color: pc.c }));
      g.add(can, label);
      this._register({
        type: 'paintcan', label: 'Pot de peinture', mesh: g,
        body: new CANNON.Body({ mass: 0.6, material: this.physicsMaterial, shape: new CANNON.Cylinder(0.095, 0.095, 0.2, 8) }),
        pos: { x: -11.02, y: pc.y + 0.115, z: pc.z }, mass: 0.6, breakable: 'paint', shatterColor: pc.c, isHighItem: true,
      });
    });

    // Tour de cartons légers au garage
    for (let i = 0; i < 4; i++) {
      const sz = 0.38 - i * 0.025;
      const m = new THREE.Mesh(new THREE.BoxGeometry(sz, 0.28, sz), new THREE.MeshStandardMaterial({ color: 0xc29362, roughness: 0.85 }));
      this._register({
        type: 'cardboard', label: 'Carton', mesh: m,
        body: new CANNON.Body({ mass: 0.22, material: this.physicsMaterial, shape: new CANNON.Box(new CANNON.Vec3(sz / 2, 0.14, sz / 2)) }),
        pos: { x: -6.4, y: 0.15 + i * 0.295, z: -1.1 }, mass: 0.22, flammable: true,
      });
    }

    // ==================== D. JARDIN & BOUCHERIE ====================
    // 3 Nains de jardin cassables
    [
      { x: 2.3, z: 6.2 },
      { x: -2.4, z: 6.8 },
      { x: 3.1, z: 8.6 },
    ].forEach((gp) => {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.26, 8), new THREE.MeshStandardMaterial({ color: 0x264653 }));
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 7), new THREE.MeshStandardMaterial({ color: 0xf4c2a1 }));
      head.position.y = 0.19;
      const beard = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.16, 6), ceramicMat);
      beard.rotation.x = Math.PI; beard.position.set(0, 0.11, 0.06);
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.26, 7), new THREE.MeshStandardMaterial({ color: 0xe63946 }));
      hat.position.y = 0.36;
      g.add(base, head, beard, hat);
      this._register({
        type: 'gnome', label: 'Nain de jardin', mesh: g,
        body: new CANNON.Body({ mass: 0.65, material: this.physicsMaterial, shape: new CANNON.Cylinder(0.11, 0.12, 0.45, 8) }),
        pos: { x: gp.x, y: 0.24, z: gp.z }, mass: 0.65, breakable: 'gnome', shatterColor: 0xe63946,
      });
    });

    // 2 Poubelles renversables
    [{ x: -5.4, z: 5.5 }, { x: 4.5, z: 5.4 }].forEach((tp) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.56, 10), new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.6 }));
      this._register({
        type: 'trashcan', label: 'Poubelle', mesh: m,
        body: new CANNON.Body({ mass: 0.85, material: this.physicsMaterial, shape: new CANNON.Cylinder(0.22, 0.19, 0.56, 8) }),
        pos: { x: tp.x, y: 0.3, z: tp.z }, mass: 0.85,
      });
    });

    // 4 Gros Jambons suspendus à la barre de la Boucherie (CLAQUE DE JAMBON !)
    [-2.4, -1.0, 0.4, 1.8].forEach((hx) => {
      const ham = this._makeHamMesh();
      this._register({
        type: 'ham', label: 'Gros jambon', mesh: ham,
        body: new CANNON.Body({ mass: 0.85, material: this.physicsMaterial, shape: new CANNON.Cylinder(0.12, 0.12, 0.36, 8) }),
        pos: { x: hx, y: 1.72, z: 19.6 }, mass: 0.85, toolType: 'ham', cookable: true,
        hookPos: new THREE.Vector3(hx, 2.38, 19.6),
      });
    });

    // 3 Barquettes de steaks hachés (volables & cuisinables sur la plaque de Mamie !)
    [-0.75, 0.05, 0.85].forEach((sx) => {
      const g = new THREE.Group();
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.18), new THREE.MeshStandardMaterial({ color: 0x111827 }));
      const steak = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.03, 10), new THREE.MeshStandardMaterial({ map: createMarbledMeatTexture(1), roughness: 0.6 }));
      steak.position.y = 0.025;
      g.add(tray, steak);
      this._register({
        type: 'steak', label: 'Steak haché', mesh: g,
        body: new CANNON.Body({ mass: 0.3, material: this.physicsMaterial, shape: new CANNON.Box(new CANNON.Vec3(0.12, 0.03, 0.09)) }),
        pos: { x: sx, y: 0.925 + 0.042, z: 17.85 }, mass: 0.3, cookable: true,
      });
    });

    // Pyramide de boîtes de conserve sur l'étagère boucherie
    const canMat = new THREE.MeshStandardMaterial({ color: 0xc9d1d9, metalness: 0.82, roughness: 0.25 });
    for (let i = 0; i < 6; i++) {
      const row = i < 3 ? 0 : i < 5 ? 1 : 2;
      const col = i < 3 ? i - 1 : i < 5 ? i - 3.5 : 0;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.13, 8), canMat);
      this._register({
        type: 'can', label: 'Boîte conserve', mesh: m,
        body: new CANNON.Body({ mass: 0.22, material: this.physicsMaterial, shape: new CANNON.Cylinder(0.055, 0.055, 0.13, 8) }),
        pos: { x: 3.92, y: 1.15 + 0.075 + row * 0.14, z: 18.2 + col * 0.14 }, mass: 0.22, metal: true, isHighItem: true,
      });
    }
  }

  spawnEjectedDentures(worldPos, dir) {
    if (this.extraDentures && !this.extraDentures.broken) {
      this.extraDentures.body.position.set(worldPos.x, worldPos.y, worldPos.z);
      this.extraDentures.body.velocity.set(dir.x * 2.5, 2.2, dir.z * 2.5);
      this.extraDentures.body.wakeUp();
      return;
    }
    const mesh = this._makeDenturesMesh();
    const obj = this._register({
      type: 'dentures', label: 'Dentier de Mamie !', mesh,
      body: new CANNON.Body({ mass: 0.16, material: this.physicsMaterial, shape: new CANNON.Box(new CANNON.Vec3(0.05, 0.028, 0.04)) }),
      pos: { x: worldPos.x, y: worldPos.y, z: worldPos.z }, mass: 0.16,
    });
    obj.body.velocity.set(dir.x * 2.5, 2.2, dir.z * 2.5);
    this.extraDentures = obj;
  }

  detachHanging(obj, impulseVel = null) {
    if (!obj.hanging) return;
    obj.hanging = false;
    if (obj.ropeLine) obj.ropeLine.visible = false;
    obj.body.type = CANNON.Body.DYNAMIC;
    obj.body.mass = obj.origMass;
    obj.body.updateMassProperties();
    obj.body.wakeUp();
    if (impulseVel) obj.body.velocity.set(impulseVel.x, impulseVel.y, impulseVel.z);
  }

  shatterObject(obj) {
    if (obj.broken || !obj.breakable) return;
    obj.broken = true;
    const pos = new THREE.Vector3(obj.body.position.x, obj.body.position.y, obj.body.position.z);
    obj.mesh.visible = false;
    this.world.removeBody(obj.body);

    if (obj.breakable === 'paint') {
      this.audio.playMetalClank(1.0);
      this.particles.spawnPaintBurst(pos, obj.shatterColor);
      this.splats.spawnSplat(pos, obj.shatterColor);
      this.missionSystem.recordPaintCanBurst();
    } else if (obj.breakable === 'gnome') {
      this.audio.playGlassBreak();
      this.particles.spawnShatterBurst(pos, obj.shatterColor);
      this.missionSystem.recordGnomeBroken();
    } else {
      this.audio.playGlassBreak();
      this.particles.spawnShatterBurst(pos, obj.shatterColor);
      this.missionSystem.recordGlassBroken();
    }
    if (this.onAngerEvent) this.onAngerEvent(16, pos);

    // 7 éclats depuis le pool InstancedMesh
    for (let i = 0; i < 7; i++) {
      const idx = this.shardCursor;
      this.shardCursor = (this.shardCursor + 1) % this.maxShards;
      const slot = this.shardBodies[idx];
      if (!slot.active) {
        slot.active = true;
        this.world.addBody(slot.body);
      }
      slot.body.position.set(
        pos.x + (Math.random() - 0.5) * 0.12,
        Math.max(0.06, pos.y + (Math.random() - 0.5) * 0.1),
        pos.z + (Math.random() - 0.5) * 0.12
      );
      slot.body.velocity.set((Math.random() - 0.5) * 3.2, 1.0 + Math.random() * 2.0, (Math.random() - 0.5) * 3.2);
      slot.body.angularVelocity.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
      slot.body.wakeUp();
      this._color.setHex(obj.shatterColor);
      this.shardInstanced.setColorAt(idx, this._color);
    }
    this.shardInstanced.instanceColor.needsUpdate = true;
  }

  grabObject(obj) {
    if (!obj || obj.broken || obj.held) return false;
    if (obj.hanging) this.detachHanging(obj);
    obj.held = true;
    obj.body.type = CANNON.Body.KINEMATIC;
    obj.body.mass = 0;
    obj.body.updateMassProperties();
    obj.body.collisionResponse = false;
    obj.body.velocity.set(0, 0, 0);
    obj.body.angularVelocity.set(0, 0, 0);
    obj.body.wakeUp();

    if (obj.type === 'dentures' && !obj.dentureStolen) {
      obj.dentureStolen = true;
      this.missionSystem.recordDenturesStolen();
    }
    if (obj.type === 'steak' && !obj.steakStolen) {
      obj.steakStolen = true;
      this.missionSystem.recordSteakStolen();
    }
    if (this.onAngerEvent) this.onAngerEvent(8, obj.mesh.position);
    this.missionSystem.addChaos(10);
    this.audio.playGrab();
    return true;
  }

  releaseObject(obj, linearVel, angularVel = null) {
    if (!obj || obj.broken) return;
    obj.held = false;
    obj.body.type = CANNON.Body.DYNAMIC;
    obj.body.mass = obj.origMass;
    obj.body.updateMassProperties();
    obj.body.collisionResponse = true;
    obj.body.wakeUp();
    if (linearVel) {
      const c = linearVel.clone();
      if (c.length() > 13) c.setLength(13);
      obj.body.velocity.set(c.x, c.y, c.z);
    }
    if (angularVel) {
      obj.body.angularVelocity.set(
        THREE.MathUtils.clamp(angularVel.x, -14, 14),
        THREE.MathUtils.clamp(angularVel.y, -14, 14),
        THREE.MathUtils.clamp(angularVel.z, -14, 14)
      );
    }
    this.audio.playThrow();
  }

  updatePostStep(dt, timeSec) {
    if (this.graceTimer > 0) this.graceTimer = Math.max(0, this.graceTimer - dt);

    while (this.pendingShatters.length > 0) {
      this.shatterObject(this.pendingShatters.pop());
    }

    // Animation du petit poisson rouge dans le bocal
    if (this.goldfishMesh) {
      this.goldfishMesh.position.set(Math.cos(timeSec * 2.1) * 0.045, Math.sin(timeSec * 3.0) * 0.015, Math.sin(timeSec * 2.1) * 0.045);
      this.goldfishMesh.rotation.y = -timeSec * 2.1;
    }

    for (let i = 0; i < this.objects.length; i++) {
      const obj = this.objects[i];
      if (obj.broken) continue;

      if (obj.hanging) {
        // Pendule physique amorti pour jambons suspendus
        const acc = -9.5 * Math.sin(obj.swingAngle) - obj.swingVel * 1.4;
        obj.swingVel += acc * dt;
        obj.swingAngle += obj.swingVel * dt;
        const dx = obj.swingAxisZ ? 0 : Math.sin(obj.swingAngle) * obj.hookLen;
        const dz = obj.swingAxisZ ? Math.sin(obj.swingAngle) * obj.hookLen : 0;
        const py = obj.hookPos.y - Math.cos(obj.swingAngle) * obj.hookLen;
        obj.body.position.set(obj.hookPos.x + dx, py, obj.hookPos.z + dz);
        obj.mesh.position.set(obj.hookPos.x + dx, py, obj.hookPos.z + dz);
        obj.mesh.rotation.set(obj.swingAxisZ ? -obj.swingAngle : 0, 0, obj.swingAxisZ ? 0 : obj.swingAngle);
        if (obj.ropeLine) {
          obj.ropeLine.position.set(obj.hookPos.x + dx * 0.5, obj.hookPos.y - Math.cos(obj.swingAngle) * obj.hookLen * 0.5, obj.hookPos.z + dz * 0.5);
          obj.ropeLine.rotation.set(obj.swingAxisZ ? -obj.swingAngle : 0, 0, obj.swingAxisZ ? 0 : obj.swingAngle);
        }
        continue;
      }

      const p = obj.body.position;
      const q = obj.body.quaternion;
      obj.mesh.position.set(p.x, p.y, p.z);
      obj.mesh.quaternion.set(q.x, q.y, q.z, q.w);

      // Sécurité anti-tunnel hors monde
      if (p.y < -1.0) {
        obj.body.position.set(obj.initPos.x, obj.initPos.y, obj.initPos.z);
        obj.body.velocity.set(0, 0, 0);
      }

      // Chute depuis un meuble haut (Mission #5)
      if (this.graceTimer <= 0 && !obj.held && obj.isHighItem && !obj.highDropped) {
        if (obj.initPos.y - p.y > 0.92) {
          obj.highDropped = true;
          this.missionSystem.recordHighDrop();
        }
      }
    }

    // Sync InstancedMesh des éclats
    let anyShard = false;
    for (let i = 0; i < this.maxShards; i++) {
      const slot = this.shardBodies[i];
      if (!slot.active) continue;
      anyShard = true;
      this._dummy.position.set(slot.body.position.x, slot.body.position.y, slot.body.position.z);
      this._dummy.quaternion.set(slot.body.quaternion.x, slot.body.quaternion.y, slot.body.quaternion.z, slot.body.quaternion.w);
      this._dummy.scale.setScalar(1);
      this._dummy.updateMatrix();
      this.shardInstanced.setMatrixAt(i, this._dummy.matrix);
    }
    if (anyShard) this.shardInstanced.instanceMatrix.needsUpdate = true;
  }

  resetAll() {
    this.pendingShatters.length = 0;
    this.graceTimer = 1.25;
    this.splats.reset();

    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.maxShards; i++) {
      const slot = this.shardBodies[i];
      if (slot.active) {
        this.world.removeBody(slot.body);
        slot.active = false;
      }
      this.shardInstanced.setMatrixAt(i, zero);
    }
    this.shardInstanced.instanceMatrix.needsUpdate = true;

    for (const obj of this.objects) {
      obj.held = false;
      obj.highDropped = false;
      obj.steakStolen = false;
      obj.dentureStolen = false;
      obj.cookProgress = 0;
      obj.burnProgress = 0;
      if (obj.broken) {
        obj.broken = false;
        obj.mesh.visible = true;
        this.world.addBody(obj.body);
      }
      if (obj.hookPos) {
        obj.hanging = true;
        obj.swingAngle = 0;
        obj.swingVel = 0;
        if (obj.ropeLine) obj.ropeLine.visible = true;
        obj.body.type = CANNON.Body.KINEMATIC;
        obj.body.mass = 0;
        obj.body.updateMassProperties();
      } else {
        obj.body.type = CANNON.Body.DYNAMIC;
        obj.body.mass = obj.origMass;
        obj.body.updateMassProperties();
        obj.body.collisionResponse = true;
      }
      obj.body.position.set(obj.initPos.x, obj.initPos.y, obj.initPos.z);
      obj.body.quaternion.set(0, 0, 0, 1);
      obj.body.velocity.set(0, 0, 0);
      obj.body.angularVelocity.set(0, 0, 0);
      obj.body.wakeUp();
      obj.mesh.position.copy(obj.initPos);
      obj.mesh.rotation.set(0, 0, 0);
    }
  }
}
