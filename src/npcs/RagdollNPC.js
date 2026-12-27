import * as THREE from 'three';
import * as CANNON from 'cannon-es';

/**
 * Personnage articulé 7 segments (tête, torse, bassin, bras G/D, jambes G/D).
 * - Marche / poursuite légère (hiérarchie 3D rapide Quest 3).
 * - Chute physique réaliste (ragdoll cannon-es avec 6 contraintes PointToPointConstraint)
 *   dès qu'un objet le percute ou que le chat lui saute dessus.
 * - Redressement progressif après 4.5 secondes au sol.
 */
export class RagdollNPC {
  constructor(scene, world, physicsMaterial, opts) {
    this.scene = scene;
    this.world = world;
    this.physicsMaterial = physicsMaterial;
    this.name = opts.name;
    this.isGranny = Boolean(opts.isGranny);
    this.homePos = opts.pos.clone();
    this.pos = opts.pos.clone();
    this.yaw = opts.yaw ?? 0;

    this.state = 'patrol'; // 'patrol' | 'chase' | 'ragdoll' | 'getup'
    this.ragdollTimer = 0;
    this.getupTimer = 0;
    this.walkPhase = Math.random() * 6;
    this.swingAnim = 0;
    this.hasWeapon = false;

    this.root = new THREE.Group();
    this.root.position.copy(this.pos);
    scene.add(this.root);

    this.parts = {}; // name -> { mesh, size, localOffset }
    this.ragdollBodies = {};
    this.ragdollConstraints = [];
    this.recoverFrom = {};

    this._buildVisuals(opts);
  }

  _addPart(key, geo, mat, localOffset, halfExtents, mass) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.position.copy(localOffset);
    this.root.add(mesh);
    this.parts[key] = { mesh, localOffset: localOffset.clone(), halfExtents, mass };
    return mesh;
  }

  _buildVisuals(opts) {
    const skinMat = new THREE.MeshStandardMaterial({ color: this.isGranny ? 0xf3cfb6 : 0xebc0a1, roughness: 0.75 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: opts.shirtColor, roughness: 0.85 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: opts.pantsColor, roughness: 0.88 });
    const apronMat = new THREE.MeshStandardMaterial({ color: 0xfbfbfb, roughness: 0.85 });
    const hairMat = new THREE.MeshStandardMaterial({ color: this.isGranny ? 0xbec5cc : 0x4a3525, roughness: 0.9 });

    // Bassin, Torse, Tête, Bras G/D, Jambes G/D
    this._addPart('pelvis', new THREE.BoxGeometry(0.36, 0.22, 0.22), pantsMat, new THREE.Vector3(0, 0.86, 0), [0.18, 0.11, 0.11], 14);
    const torso = this._addPart('torso', new THREE.BoxGeometry(0.42, 0.52, 0.24), shirtMat, new THREE.Vector3(0, 1.24, 0), [0.21, 0.26, 0.12], 24);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.04), apronMat);
    apron.position.set(0, -0.04, 0.13);
    torso.add(apron);

    const head = this._addPart('head', new THREE.SphereGeometry(0.18, 10, 8), skinMat, new THREE.Vector3(0, 1.68, 0), [0.17, 0.17, 0.17], 7);
    // Yeux & visage
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1a1a1a });
    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), eyeMat); eL.position.set(-0.06, 0.03, 0.155);
    const eR = eL.clone(); eR.position.x = 0.06;
    head.add(eL, eR);

    if (this.isGranny) {
      // Chignon gris + lunettes + dentier visible
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), hairMat);
      bun.position.set(0, 0.14, -0.14);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.185, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), hairMat);
      hair.position.y = 0.02;
      const glasses = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.04), new THREE.MeshStandardMaterial({ color: 0x333333 }));
      glasses.position.set(0, 0.03, 0.165);
      const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.035, 0.02), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      mouth.position.set(0, -0.075, 0.165);
      head.add(bun, hair, glasses, mouth);
      this.dentureVis = mouth;

      // Barre de colère flottante au-dessus de Mamie
      this.angerBg = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.1), new THREE.MeshBasicMaterial({ color: 0x1a1a1a, side: THREE.DoubleSide }));
      this.angerBg.position.set(0, 0.42, 0);
      this.angerFill = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.065), new THREE.MeshBasicMaterial({ color: 0xffbe0b, side: THREE.DoubleSide }));
      this.angerFill.position.set(0, 0, 0.005);
      this.angerBg.add(this.angerFill);
      head.add(this.angerBg);
    } else {
      // Toque de boucher + moustache
      const toque = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.24, 9), apronMat);
      toque.position.y = 0.22;
      const stache = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.038, 0.04), hairMat);
      stache.position.set(0, -0.045, 0.165);
      const bow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.04), new THREE.MeshBasicMaterial({ color: 0xc1121f }));
      bow.position.set(0, 0.22, 0.14);
      head.add(toque, stache);
      torso.add(bow);
    }

    this._addPart('armL', new THREE.BoxGeometry(0.14, 0.5, 0.14), shirtMat, new THREE.Vector3(-0.3, 1.22, 0), [0.07, 0.25, 0.07], 4);
    const armR = this._addPart('armR', new THREE.BoxGeometry(0.14, 0.5, 0.14), shirtMat, new THREE.Vector3(0.3, 1.22, 0), [0.07, 0.25, 0.07], 4);

    // Arme main droite : Casserole (Mamie) ou Torchon (Boucher)
    if (this.isGranny) {
      const wg = new THREE.Group();
      const m = new THREE.MeshStandardMaterial({ color: 0xbac2c9, metalness: 0.88, roughness: 0.2 });
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.13, 10), m);
      pot.rotation.x = Math.PI / 2; pot.position.set(0, -0.34, 0.22);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.26), m);
      handle.position.set(0, -0.25, 0.08);
      wg.add(pot, handle);
      wg.visible = false;
      armR.add(wg);
      this.weaponMesh = wg;
    } else {
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.2), new THREE.MeshStandardMaterial({ color: 0xe63946 }));
      cloth.position.set(0, -0.32, 0.1);
      armR.add(cloth);
      this.weaponMesh = cloth;
    }

    this._addPart('legL', new THREE.BoxGeometry(0.16, 0.72, 0.16), pantsMat, new THREE.Vector3(-0.11, 0.38, 0), [0.08, 0.36, 0.08], 9);
    this._addPart('legR', new THREE.BoxGeometry(0.16, 0.72, 0.16), pantsMat, new THREE.Vector3(0.11, 0.38, 0), [0.08, 0.36, 0.08], 9);
  }

  getWorldCenter() {
    if (this.state === 'ragdoll' && this.ragdollBodies.torso) {
      const p = this.ragdollBodies.torso.position;
      return new THREE.Vector3(p.x, p.y, p.z);
    }
    return new THREE.Vector3(this.pos.x, this.pos.y + 1.05, this.pos.z);
  }

  getHeadWorldPos() {
    const v = new THREE.Vector3();
    this.parts.head.mesh.getWorldPosition(v);
    return v;
  }

  triggerRagdoll(impactDir, hitHeightRatio = 0.6, forceMag = 55) {
    if (this.state === 'ragdoll') return;
    this.state = 'ragdoll';
    this.ragdollTimer = 4.6;

    // Capturer les poses monde actuelles et détacher temporairement dans scene
    const worldPos = {};
    const worldQuat = {};
    for (const [k, part] of Object.entries(this.parts)) {
      worldPos[k] = new THREE.Vector3();
      worldQuat[k] = new THREE.Quaternion();
      part.mesh.getWorldPosition(worldPos[k]);
      part.mesh.getWorldQuaternion(worldQuat[k]);
      this.scene.add(part.mesh);
      part.mesh.position.copy(worldPos[k]);
      part.mesh.quaternion.copy(worldQuat[k]);

      const b = new CANNON.Body({
        mass: part.mass,
        material: this.physicsMaterial,
        shape: new CANNON.Box(new CANNON.Vec3(part.halfExtents[0], part.halfExtents[1], part.halfExtents[2])),
      });
      b.position.set(worldPos[k].x, Math.max(part.halfExtents[1] + 0.02, worldPos[k].y), worldPos[k].z);
      b.quaternion.set(worldQuat[k].x, worldQuat[k].y, worldQuat[k].z, worldQuat[k].w);
      b.linearDamping = 0.25;
      b.angularDamping = 0.55;
      this.world.addBody(b);
      this.ragdollBodies[k] = b;
    }

    // 6 contraintes articulées (tête, bras, jambes, torse, bassin)
    const link = (a, b, pa, pb) => {
      const c = new CANNON.PointToPointConstraint(
        this.ragdollBodies[a], new CANNON.Vec3(pa[0], pa[1], pa[2]),
        this.ragdollBodies[b], new CANNON.Vec3(pb[0], pb[1], pb[2])
      );
      this.world.addConstraint(c);
      this.ragdollConstraints.push(c);
    };
    link('torso', 'pelvis', [0, -0.26, 0], [0, 0.12, 0]);
    link('torso', 'head', [0, 0.27, 0], [0, -0.17, 0]);
    link('torso', 'armL', [-0.24, 0.2, 0], [0, 0.22, 0]);
    link('torso', 'armR', [0.24, 0.2, 0], [0, 0.22, 0]);
    link('pelvis', 'legL', [-0.11, -0.1, 0], [0, 0.34, 0]);
    link('pelvis', 'legR', [0.11, -0.1, 0], [0, 0.34, 0]);

    // Impulsion réaliste selon la zone d'impact
    const dir = impactDir.clone().normalize();
    const targetKey = hitHeightRatio > 0.78 ? 'head' : hitHeightRatio < 0.35 ? 'legL' : 'torso';
    const imp = new CANNON.Vec3(dir.x * forceMag, Math.max(0.18, dir.y) * forceMag * 0.65, dir.z * forceMag);
    this.ragdollBodies[targetKey].applyImpulse(imp);
    this.ragdollBodies.torso.applyImpulse(new CANNON.Vec3(dir.x * forceMag * 0.5, 4, dir.z * forceMag * 0.5));
    if (hitHeightRatio > 0.78) {
      this.ragdollBodies.head.applyImpulse(new CANNON.Vec3(dir.x * 22, 10, dir.z * 22));
    }
  }

  _endRagdollToGetup() {
    // Recaler la position racine sur le torse tombé (sans traverser les murs)
    const tp = this.ragdollBodies.torso?.position;
    if (tp) {
      this.pos.x = THREE.MathUtils.clamp(tp.x, this.homePos.x - 4.5, this.homePos.x + 4.5);
      this.pos.z = THREE.MathUtils.clamp(tp.z, this.homePos.z - 4.5, this.homePos.z + 4.5);
    }

    for (const c of this.ragdollConstraints) this.world.removeConstraint(c);
    this.ragdollConstraints.length = 0;

    for (const [k, part] of Object.entries(this.parts)) {
      const b = this.ragdollBodies[k];
      if (b) this.world.removeBody(b);
      this.root.add(part.mesh);
      // Enregistrer la pose locale actuelle pour un redressement fluide
      const inv = this.root.position;
      this.recoverFrom[k] = {
        pos: new THREE.Vector3(part.mesh.position.x - inv.x, part.mesh.position.y - inv.y, part.mesh.position.z - inv.z),
        quat: part.mesh.quaternion.clone(),
      };
    }
    this.root.position.copy(this.pos);
    this.root.rotation.set(0, this.yaw, 0);
    this.ragdollBodies = {};
    this.state = 'getup';
    this.getupTimer = 0.75;
  }

  updateVisuals(dt, speed = 0) {
    if (this.state === 'ragdoll') {
      this.ragdollTimer -= dt;
      for (const [k, part] of Object.entries(this.parts)) {
        const b = this.ragdollBodies[k];
        if (!b) continue;
        part.mesh.position.set(b.position.x, b.position.y, b.position.z);
        part.mesh.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
      }
      if (this.ragdollTimer <= 0) this._endRagdollToGetup();
      return;
    }

    if (this.state === 'getup') {
      this.getupTimer -= dt;
      const t = 1 - Math.max(0, this.getupTimer / 0.75);
      for (const [k, part] of Object.entries(this.parts)) {
        const rf = this.recoverFrom[k];
        if (rf) {
          part.mesh.position.lerpVectors(rf.pos, part.localOffset, t);
          part.mesh.quaternion.slerpQuaternions(rf.quat, new THREE.Quaternion(), t);
        }
      }
      if (this.getupTimer <= 0) this.state = 'patrol';
      return;
    }

    // Marche / poursuite légère
    this.root.position.copy(this.pos);
    this.root.rotation.set(0, this.yaw, 0);

    if (speed > 0.08) this.walkPhase += dt * (4.2 + speed * 2.5);
    const sw = speed > 0.08 ? Math.sin(this.walkPhase) * 0.48 : 0;

    this.parts.legL.mesh.rotation.x = sw;
    this.parts.legR.mesh.rotation.x = -sw;
    this.parts.armL.mesh.rotation.x = -sw * 0.85;
    this.swingAnim = Math.max(0, this.swingAnim - dt * 3.5);
    this.parts.armR.mesh.rotation.x = this.hasWeapon
      ? -1.35 + Math.sin(this.swingAnim * Math.PI) * 1.9
      : sw * 0.85;
  }

  reset() {
    if (this.state === 'ragdoll') {
      for (const c of this.ragdollConstraints) this.world.removeConstraint(c);
      this.ragdollConstraints.length = 0;
      for (const [k, part] of Object.entries(this.parts)) {
        if (this.ragdollBodies[k]) this.world.removeBody(this.ragdollBodies[k]);
        this.root.add(part.mesh);
      }
      this.ragdollBodies = {};
    }
    this.pos.copy(this.homePos);
    this.yaw = 0;
    this.state = 'patrol';
    this.hasWeapon = false;
    if (this.weaponMesh && this.isGranny) this.weaponMesh.visible = false;
    if (this.dentureVis) this.dentureVis.visible = true;
    for (const part of Object.values(this.parts)) {
      part.mesh.position.copy(part.localOffset);
      part.mesh.rotation.set(0, 0, 0);
    }
    this.root.position.copy(this.pos);
  }
}
