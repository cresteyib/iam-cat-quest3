import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createVaseTexture } from './textures.js';

/**
 * Pool léger de particules (zéro allocation pendant le gameplay VR).
 */
export class ParticleSystem {
  constructor(scene, maxCount = 80) {
    this.scene = scene;
    this.pool = [];
    const geo = new THREE.BoxGeometry(0.032, 0.032, 0.032);

    for (let i = 0; i < maxCount; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.pool.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 1,
        vel: new THREE.Vector3(),
        rotSpeed: new THREE.Vector3(),
        gravity: -6.5,
      });
    }
    this.cursor = 0;
  }

  _spawn(pos, vel, color, maxLife, scale, gravity = -6.5) {
    const p = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % this.pool.length;

    p.active = true;
    p.life = 0;
    p.maxLife = maxLife;
    p.gravity = gravity;
    p.mesh.visible = true;
    p.mesh.position.copy(pos);
    p.mesh.scale.setScalar(scale);
    p.mat.color.setHex(color);
    p.vel.copy(vel);
    p.rotSpeed.set(
      (Math.random() - 0.5) * 9,
      (Math.random() - 0.5) * 9,
      (Math.random() - 0.5) * 9
    );
  }

  spawnScratchFluff(pos) {
    const colors = [0xfff5e6, 0x99cfd4, 0xffd166, 0xf39c12];
    for (let i = 0; i < 12; i++) {
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 1.9,
        0.6 + Math.random() * 1.6,
        (Math.random() - 0.5) * 1.9
      );
      this._spawn(pos, vel, colors[i % colors.length], 0.45 + Math.random() * 0.25, 0.75 + Math.random() * 0.5, -3.5);
    }
  }

  spawnShatterBurst(pos, color = 0xfff1dc) {
    for (let i = 0; i < 14; i++) {
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 3.0,
        1.0 + Math.random() * 2.2,
        (Math.random() - 0.5) * 3.0
      );
      this._spawn(pos, vel, i % 3 === 0 ? color : 0xfdf8f0, 0.5 + Math.random() * 0.3, 0.65 + Math.random() * 0.7, -8.5);
    }
  }

  spawnConfetti(pos) {
    const colors = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0xff924c];
    for (let i = 0; i < 20; i++) {
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 3.2,
        1.5 + Math.random() * 2.5,
        (Math.random() - 0.5) * 3.2
      );
      this._spawn(pos, vel, colors[i % colors.length], 1.1 + Math.random() * 0.5, 1.1, -3.2);
    }
  }

  update(dt) {
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vel.y += p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.rotSpeed.x * dt;
      p.mesh.rotation.y += p.rotSpeed.y * dt;
      p.mesh.rotation.z += p.rotSpeed.z * dt;
      const t = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.01, t));
    }
  }
}

/**
 * Objets physiques interactifs, vases cassables en éclats et détection des missions.
 */
export class ObjectManager {
  constructor(scene, world, physicsMaterial, audio, missionSystem, particles) {
    this.scene = scene;
    this.world = world;
    this.physicsMaterial = physicsMaterial;
    this.audio = audio;
    this.missionSystem = missionSystem;
    this.particles = particles;

    this.objects = [];
    this.shards = [];
    this.maxShards = 45;
    this.pendingShatters = [];
    this.graceTimer = 1.0;

    this._initObjects();
  }

  _registerObject(spec) {
    const { type, mesh, body, initPos, initQuat, mass, breakable = false, shatterColor = 0xe8dfd1 } = spec;
    body.linearDamping = 0.15;
    body.angularDamping = 0.25;
    body.position.copy(initPos);
    if (initQuat) body.quaternion.copy(initQuat);

    const obj = {
      type,
      mesh,
      body,
      initPos: initPos.clone(),
      initQuat: initQuat ? initQuat.clone() : new CANNON.Quaternion(),
      origMass: mass,
      breakable,
      broken: false,
      held: false,
      droppedScored: false,
      fishStolen: false,
      shatterColor,
      lastSwatTime: 0,
      wasElevated: initPos.y > 0.35,
    };

    body.addEventListener('collide', (e) => {
      if (this.graceTimer > 0 || obj.held || obj.broken) return;
      const impact = Math.abs(e.contact.getImpactVelocityAlongNormal());
      const speed = body.velocity.length();

      if (obj.breakable && (impact > 2.2 || speed > 2.5)) {
        if (!this.pendingShatters.includes(obj)) {
          this.pendingShatters.push(obj);
        }
        return;
      }

      if (impact > 1.2) {
        this.audio.playThud(impact * 0.45);
      }
    });

    this.scene.add(mesh);
    this.world.addBody(body);
    this.objects.push(obj);
    return obj;
  }

  _initObjects() {
    // ----------------------------------------------------------------
    // 5 VASES CASSABLES (LatheGeometry low-poly + textures procédurales)
    // ----------------------------------------------------------------
    const vasePoints = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.068, 0.0),
      new THREE.Vector2(0.095, 0.09),
      new THREE.Vector2(0.088, 0.16),
      new THREE.Vector2(0.048, 0.22),
      new THREE.Vector2(0.065, 0.27),
      new THREE.Vector2(0.056, 0.27),
    ];
    const vaseGeo = new THREE.LatheGeometry(vasePoints, 10);
    vaseGeo.translate(0, -0.135, 0);

    const vaseSpawns = [
      { x: -2.02, y: 0.44 + 0.135 + 0.008, z: -0.24, p: 0, c: 0x2e6f95 }, // Table basse
      { x: -1.72, y: 0.52 + 0.135 + 0.008, z: -3.02, p: 1, c: 0xc1121f }, // Meuble TV
      { x: -3.60, y: 0.90 + 0.135 + 0.008, z: -0.82, p: 2, c: 0x588157 }, // Étagère
      { x: 3.25, y: 0.90 + 0.135 + 0.008, z: -1.62, p: 3, c: 0x7b2cbf },  // Comptoir cuisine
      { x: 1.45, y: 0.78 + 0.135 + 0.008, z: 1.42, p: 4, c: 0x0284c7 },   // Table à manger
    ];

    for (const v of vaseSpawns) {
      const mat = new THREE.MeshStandardMaterial({
        map: createVaseTexture(v.p),
        roughness: 0.28,
        metalness: 0.08,
      });
      const mesh = new THREE.Mesh(vaseGeo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const body = new CANNON.Body({
        mass: 0.65,
        material: this.physicsMaterial,
        shape: new CANNON.Cylinder(0.068, 0.078, 0.27, 8),
      });
      this._registerObject({
        type: 'vase',
        mesh,
        body,
        initPos: new CANNON.Vec3(v.x, v.y, v.z),
        mass: 0.65,
        breakable: true,
        shatterColor: v.c,
      });
    }

    // ----------------------------------------------------------------
    // TÉLÉCOMMANDE TV (sur table basse)
    // ----------------------------------------------------------------
    {
      const g = new THREE.Group();
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.022, 0.175),
        new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.45 })
      );
      slab.castShadow = true;
      g.add(slab);
      const powerBtn = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, 0.008, 0.016),
        new THREE.MeshBasicMaterial({ color: 0xe63946 })
      );
      powerBtn.position.set(-0.012, 0.012, -0.06);
      g.add(powerBtn);
      const btnColors = [0x4cc9f0, 0xf7b801, 0x70e000];
      for (let i = 0; i < 6; i++) {
        const b = new THREE.Mesh(
          new THREE.BoxGeometry(0.012, 0.007, 0.012),
          new THREE.MeshBasicMaterial({ color: i < 3 ? btnColors[i] : 0xdde2e8 })
        );
        b.position.set((i % 2 === 0 ? -1 : 1) * 0.012, 0.012, -0.02 + Math.floor(i / 2) * 0.028);
        g.add(b);
      }

      const body = new CANNON.Body({
        mass: 0.22,
        material: this.physicsMaterial,
        shape: new CANNON.Box(new CANNON.Vec3(0.028, 0.012, 0.088)),
      });
      this._registerObject({
        type: 'remote',
        mesh: g,
        body,
        initPos: new CANNON.Vec3(-2.55, 0.44 + 0.012 + 0.008, -0.42),
        mass: 0.22,
      });
    }

    // ----------------------------------------------------------------
    // POISSON DE MAMIE (posé sur la planche à découper du comptoir)
    // ----------------------------------------------------------------
    {
      const g = new THREE.Group();
      const fishMat = new THREE.MeshStandardMaterial({ color: 0x3b8ea5, roughness: 0.35, metalness: 0.25 });
      const bellyMat = new THREE.MeshStandardMaterial({ color: 0x9bd1e5, roughness: 0.35 });
      const bodyGeo = new THREE.SphereGeometry(0.06, 10, 8);
      bodyGeo.scale(0.65, 0.95, 2.35);
      const fishBody = new THREE.Mesh(bodyGeo, fishMat);
      fishBody.rotation.z = Math.PI / 2; // posé à plat sur la planche
      fishBody.castShadow = true;
      g.add(fishBody);

      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.09, 4), bellyMat);
      tail.rotation.x = Math.PI / 2;
      tail.scale.set(1.2, 1, 0.32);
      tail.position.set(0, 0, -0.155);
      tail.castShadow = true;
      g.add(tail);

      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const pupilMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 6), eyeMat);
      eye.position.set(0.025, 0.032, 0.088);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.007, 6, 6), pupilMat);
      pupil.position.set(0.028, 0.04, 0.092);
      g.add(eye, pupil);

      const body = new CANNON.Body({
        mass: 0.4,
        material: this.physicsMaterial,
        shape: new CANNON.Box(new CANNON.Vec3(0.065, 0.04, 0.15)),
      });
      this._registerObject({
        type: 'fish',
        mesh: g,
        body,
        initPos: new CANNON.Vec3(3.25, 0.922 + 0.04 + 0.008, -0.25),
        mass: 0.4,
      });
    }

    // ----------------------------------------------------------------
    // 3 TASSES
    // ----------------------------------------------------------------
    const mugSpecs = [
      { x: -2.72, y: 0.44 + 0.052 + 0.008, z: -0.18, color: 0xf4a261 },
      { x: 1.15, y: 0.78 + 0.052 + 0.008, z: 1.62, color: 0xe76f51 },
      { x: 3.12, y: 0.90 + 0.052 + 0.008, z: -1.15, color: 0x457b9d },
    ];
    for (const ms of mugSpecs) {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: ms.color, roughness: 0.35 });
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.04, 0.104, 10), mat);
      cup.castShadow = true;
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.007, 6, 10), mat);
      handle.position.set(0.045, 0, 0);
      const coffee = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.036, 0.01, 10),
        new THREE.MeshBasicMaterial({ color: 0x3d2414 })
      );
      coffee.position.y = 0.049;
      g.add(cup, handle, coffee);

      const body = new CANNON.Body({
        mass: 0.28,
        material: this.physicsMaterial,
        shape: new CANNON.Cylinder(0.046, 0.044, 0.104, 8),
      });
      this._registerObject({
        type: 'mug',
        mesh: g,
        body,
        initPos: new CANNON.Vec3(ms.x, ms.y, ms.z),
        mass: 0.28,
      });
    }

    // ----------------------------------------------------------------
    // 4 LIVRES
    // ----------------------------------------------------------------
    const bookSpecs = [
      { x: -2.02, y: 0.52 + 0.024 + 0.008, z: -3.02, color: 0xb5179e },
      { x: -3.60, y: 0.45 + 0.024 + 0.008, z: -1.25, color: 0x2a9d8f },
      { x: -3.60, y: 0.90 + 0.024 + 0.008, z: -1.22, color: 0xe9c46a },
      { x: 1.72, y: 0.78 + 0.024 + 0.008, z: 1.25, color: 0xd62828 },
    ];
    for (const bs of bookSpecs) {
      const g = new THREE.Group();
      const cover = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.048, 0.24),
        new THREE.MeshStandardMaterial({ color: bs.color, roughness: 0.72 })
      );
      cover.castShadow = true;
      const pages = new THREE.Mesh(
        new THREE.BoxGeometry(0.165, 0.036, 0.228),
        new THREE.MeshStandardMaterial({ color: 0xf7efe1, roughness: 0.9 })
      );
      pages.position.x = 0.01;
      g.add(cover, pages);

      const body = new CANNON.Body({
        mass: 0.45,
        material: this.physicsMaterial,
        shape: new CANNON.Box(new CANNON.Vec3(0.09, 0.024, 0.12)),
      });
      this._registerObject({
        type: 'book',
        mesh: g,
        body,
        initPos: new CANNON.Vec3(bs.x, bs.y, bs.z),
        mass: 0.45,
      });
    }

    // ----------------------------------------------------------------
    // 2 POTS DE FLEURS
    // ----------------------------------------------------------------
    const plantSpecs = [
      { x: -0.95, y: 0.50 + 0.09 + 0.008, z: 1.35 },
      { x: 3.42, y: 0.90 + 0.09 + 0.008, z: 1.32 },
    ];
    for (const ps of plantSpecs) {
      const g = new THREE.Group();
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.088, 0.065, 0.18, 10),
        new THREE.MeshStandardMaterial({ color: 0xc26d4a, roughness: 0.8 })
      );
      pot.castShadow = true;
      const soil = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 0.02, 8),
        new THREE.MeshStandardMaterial({ color: 0x422e21, roughness: 0.95 })
      );
      soil.position.y = 0.085;
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x4f9d5a, roughness: 0.65 });
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 5), leafMat);
        leaf.position.set(Math.cos(ang) * 0.045, 0.15, Math.sin(ang) * 0.045);
        leaf.rotation.set(Math.sin(ang) * 0.55, 0, -Math.cos(ang) * 0.55);
        leaf.castShadow = true;
        g.add(leaf);
      }
      g.add(pot, soil);

      const body = new CANNON.Body({
        mass: 0.72,
        material: this.physicsMaterial,
        shape: new CANNON.Cylinder(0.088, 0.068, 0.18, 8),
      });
      this._registerObject({
        type: 'plant',
        mesh: g,
        body,
        initPos: new CANNON.Vec3(ps.x, ps.y, ps.z),
        mass: 0.72,
      });
    }

    // ----------------------------------------------------------------
    // 3 ROULEAUX DE PAPIER TOILETTE
    // ----------------------------------------------------------------
    const tpSpecs = [
      { x: -3.55, y: 0.45 + 0.06 + 0.008, z: -0.68 },
      { x: -3.55, y: 0.57 + 0.06 + 0.012, z: -0.68 },
      { x: 1.72, y: 0.78 + 0.06 + 0.008, z: 1.62 },
    ];
    for (const tp of tpSpecs) {
      const g = new THREE.Group();
      const roll = new THREE.Mesh(
        new THREE.CylinderGeometry(0.062, 0.062, 0.12, 12),
        new THREE.MeshStandardMaterial({ color: 0xfbfbfb, roughness: 0.92 })
      );
      roll.castShadow = true;
      const core = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.124, 8),
        new THREE.MeshStandardMaterial({ color: 0xa68966, roughness: 0.9 })
      );
      const flap = new THREE.Mesh(
        new THREE.BoxGeometry(0.004, 0.115, 0.07),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 })
      );
      flap.position.set(0.064, 0, 0.032);
      g.add(roll, core, flap);

      const body = new CANNON.Body({
        mass: 0.14,
        material: this.physicsMaterial,
        shape: new CANNON.Cylinder(0.062, 0.062, 0.12, 8),
      });
      this._registerObject({
        type: 'tp',
        mesh: g,
        body,
        initPos: new CANNON.Vec3(tp.x, tp.y, tp.z),
        mass: 0.14,
      });
    }
  }

  _shatterVase(obj) {
    if (obj.broken) return;
    obj.broken = true;
    const pos = new THREE.Vector3(obj.body.position.x, obj.body.position.y, obj.body.position.z);

    obj.mesh.visible = false;
    this.world.removeBody(obj.body);

    this.audio.playGlassBreak();
    this.particles.spawnShatterBurst(pos, obj.shatterColor);
    this.missionSystem.recordVaseBroken();

    // 8 éclats physiques céramiques (limité à maxShards pour Quest 3)
    const shardMat = new THREE.MeshStandardMaterial({
      color: obj.shatterColor,
      roughness: 0.3,
      metalness: 0.1,
    });
    for (let i = 0; i < 8; i++) {
      if (this.shards.length >= this.maxShards) {
        const old = this.shards.shift();
        this.scene.remove(old.mesh);
        this.world.removeBody(old.body);
      }
      const w = 0.035 + Math.random() * 0.045;
      const h = 0.015 + Math.random() * 0.025;
      const d = 0.03 + Math.random() * 0.045;
      const sMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), shardMat);
      sMesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.1,
        Math.max(0.05, pos.y + (Math.random() - 0.5) * 0.1),
        pos.z + (Math.random() - 0.5) * 0.1
      );
      const sBody = new CANNON.Body({
        mass: 0.06,
        material: this.physicsMaterial,
        shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)),
      });
      sBody.position.set(sMesh.position.x, sMesh.position.y, sMesh.position.z);
      sBody.velocity.set(
        (Math.random() - 0.5) * 3.4,
        1.1 + Math.random() * 2.1,
        (Math.random() - 0.5) * 3.4
      );
      sBody.angularVelocity.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14
      );
      sBody.linearDamping = 0.15;
      sBody.angularDamping = 0.2;
      this.scene.add(sMesh);
      this.world.addBody(sBody);
      this.shards.push({ mesh: sMesh, body: sBody });
    }
  }

  grabObject(obj) {
    if (!obj || obj.broken || obj.held) return false;
    obj.held = true;
    obj.body.type = CANNON.Body.KINEMATIC;
    obj.body.mass = 0;
    obj.body.updateMassProperties();
    obj.body.collisionResponse = false;
    obj.body.velocity.set(0, 0, 0);
    obj.body.angularVelocity.set(0, 0, 0);
    obj.body.wakeUp();
    if (obj.type === 'fish') obj.fishStolen = true;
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
      const clamped = linearVel.clone();
      if (clamped.length() > 12) clamped.setLength(12);
      obj.body.velocity.set(clamped.x, clamped.y, clamped.z);
    }
    if (angularVel) {
      obj.body.angularVelocity.set(
        THREE.MathUtils.clamp(angularVel.x, -15, 15),
        THREE.MathUtils.clamp(angularVel.y, -15, 15),
        THREE.MathUtils.clamp(angularVel.z, -15, 15)
      );
    }
    this.audio.playThrow();
  }

  updatePostStep(dt) {
    if (this.graceTimer > 0) {
      this.graceTimer = Math.max(0, this.graceTimer - dt);
    }

    // Exécuter les casses de vases hors callback collide
    while (this.pendingShatters.length > 0) {
      const vase = this.pendingShatters.pop();
      this._shatterVase(vase);
    }

    // Synchroniser les objets & vérifier les objectifs
    for (let i = 0; i < this.objects.length; i++) {
      const obj = this.objects[i];
      if (obj.broken) continue;

      const p = obj.body.position;
      const q = obj.body.quaternion;
      obj.mesh.position.set(p.x, p.y, p.z);
      obj.mesh.quaternion.set(q.x, q.y, q.z, q.w);

      // Sécurité anti-tunnel hors pièce
      if (p.y < -0.5) {
        obj.body.position.set(obj.initPos.x, obj.initPos.y, obj.initPos.z);
        obj.body.velocity.set(0, 0, 0);
      }

      if (this.graceTimer <= 0 && !obj.held) {
        // Points bonus chaos quand un objet surélevé tombe par terre
        if (obj.wasElevated && !obj.droppedScored && p.y < 0.2) {
          obj.droppedScored = true;
          this.missionSystem.addChaos(30);
        }

        // Mission 2 : télécommande au sol
        if (obj.type === 'remote' && p.y < 0.16) {
          this.missionSystem.recordRemoteDropped();
        }

        // Mission 5 : poisson volé et jeté par terre
        if (obj.type === 'fish') {
          if (p.x < 2.65 || p.y < 0.85) {
            obj.fishStolen = true;
          }
          if (obj.fishStolen && p.y < 0.22) {
            this.missionSystem.recordFishDropped();
          }
        }
      }
    }

    // Synchroniser les éclats
    for (let i = 0; i < this.shards.length; i++) {
      const s = this.shards[i];
      s.mesh.position.set(s.body.position.x, s.body.position.y, s.body.position.z);
      s.mesh.quaternion.set(s.body.quaternion.x, s.body.quaternion.y, s.body.quaternion.z, s.body.quaternion.w);
    }
  }

  resetAll() {
    this.pendingShatters.length = 0;
    this.graceTimer = 1.0;

    // Retirer tous les éclats
    for (const s of this.shards) {
      this.scene.remove(s.mesh);
      this.world.removeBody(s.body);
    }
    this.shards.length = 0;

    // Restaurer chaque objet
    for (const obj of this.objects) {
      obj.held = false;
      obj.droppedScored = false;
      obj.fishStolen = false;
      if (obj.broken) {
        obj.broken = false;
        obj.mesh.visible = true;
        this.world.addBody(obj.body);
      }
      obj.body.type = CANNON.Body.DYNAMIC;
      obj.body.mass = obj.origMass;
      obj.body.updateMassProperties();
      obj.body.collisionResponse = true;
      obj.body.position.copy(obj.initPos);
      obj.body.quaternion.copy(obj.initQuat);
      obj.body.velocity.set(0, 0, 0);
      obj.body.angularVelocity.set(0, 0, 0);
      obj.body.wakeUp();
      obj.mesh.position.set(obj.initPos.x, obj.initPos.y, obj.initPos.z);
      obj.mesh.quaternion.set(obj.initQuat.x, obj.initQuat.y, obj.initQuat.z, obj.initQuat.w);
    }
  }
}
