import * as THREE from 'three';

/**
 * Système de particules ultra-léger sur InstancedMesh unique (1 seul draw call Quest 3).
 */
export class ParticleSystem {
  constructor(scene, camera, maxCount = 240) {
    this.camera = camera;
    this.maxCount = maxCount;
    const geo = new THREE.BoxGeometry(0.032, 0.032, 0.032);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, maxCount);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);
    this.items = [];
    for (let i = 0; i < maxCount; i++) {
      this.mesh.setMatrixAt(i, zero);
      this.mesh.setColorAt(i, white);
      this.items.push({
        active: false,
        life: 0,
        maxLife: 1,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        scale: 1,
        gravity: -6.5,
      });
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
    scene.add(this.mesh);

    this.cursor = 0;
    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();
    this._camPos = new THREE.Vector3();
  }

  _spawn(pos, vel, hexColor, maxLife, scale = 1, gravity = -6.5) {
    this.camera.getWorldPosition(this._camPos);
    if (this._camPos.distanceToSquared(pos) > 324) return; // cull > 18m

    const idx = this.cursor;
    const p = this.items[idx];
    this.cursor = (this.cursor + 1) % this.maxCount;
    p.active = true;
    p.life = 0;
    p.maxLife = maxLife;
    p.pos.copy(pos);
    p.vel.copy(vel);
    p.rot.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    p.rotVel.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
    p.scale = scale;
    p.gravity = gravity;

    this._color.setHex(hexColor);
    this.mesh.setColorAt(idx, this._color);
    this.mesh.instanceColor.needsUpdate = true;
  }

  spawnScratchFluff(pos) {
    const c = [0xfff5e6, 0x99cfd4, 0xffd166, 0xf39c12];
    for (let i = 0; i < 10; i++) {
      this._spawn(pos, new THREE.Vector3((Math.random() - 0.5) * 2, 0.7 + Math.random() * 1.4, (Math.random() - 0.5) * 2), c[i % c.length], 0.55, 0.85, -3.2);
    }
  }

  spawnShatterBurst(pos, color = 0xfff1dc) {
    for (let i = 0; i < 14; i++) {
      this._spawn(pos, new THREE.Vector3((Math.random() - 0.5) * 3.2, 1.0 + Math.random() * 2.2, (Math.random() - 0.5) * 3.2), i % 2 === 0 ? color : 0xfdf8f0, 0.6, 0.9, -8.5);
    }
  }

  spawnSparks(pos, dir = null) {
    const c = [0xfff3b0, 0xffbe0b, 0xfb5607];
    for (let i = 0; i < 5; i++) {
      const v = new THREE.Vector3((Math.random() - 0.5) * 3.5, 0.6 + Math.random() * 2.4, (Math.random() - 0.5) * 3.5);
      if (dir) v.addScaledVector(dir, 2.2);
      this._spawn(pos, v, c[i % c.length], 0.28 + Math.random() * 0.15, 0.55, -7.5);
    }
  }

  spawnWaterDrop(pos) {
    this._spawn(
      new THREE.Vector3(pos.x + (Math.random() - 0.5) * 0.03, pos.y, pos.z + (Math.random() - 0.5) * 0.03),
      new THREE.Vector3((Math.random() - 0.5) * 0.2, -0.4, (Math.random() - 0.5) * 0.2),
      0x74c0fc,
      0.48,
      0.7,
      -8.5
    );
  }

  spawnSteam(pos) {
    this._spawn(
      new THREE.Vector3(pos.x + (Math.random() - 0.5) * 0.12, pos.y + 0.05, pos.z + (Math.random() - 0.5) * 0.12),
      new THREE.Vector3((Math.random() - 0.5) * 0.25, 0.65 + Math.random() * 0.35, (Math.random() - 0.5) * 0.25),
      0xf1f3f5,
      0.75,
      1.35,
      0.4
    );
  }

  spawnBlackSmoke(pos) {
    this._spawn(
      new THREE.Vector3(pos.x + (Math.random() - 0.5) * 0.14, pos.y + 0.08, pos.z + (Math.random() - 0.5) * 0.14),
      new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.9 + Math.random() * 0.5, (Math.random() - 0.5) * 0.3),
      0x2b2d42,
      0.9,
      1.7,
      0.6
    );
  }

  spawnFlame(pos) {
    const c = [0xff6b00, 0xffc300, 0xe63946];
    this._spawn(
      new THREE.Vector3(pos.x + (Math.random() - 0.5) * 0.12, pos.y + 0.06, pos.z + (Math.random() - 0.5) * 0.12),
      new THREE.Vector3((Math.random() - 0.5) * 0.35, 1.1 + Math.random() * 0.6, (Math.random() - 0.5) * 0.35),
      c[Math.floor(Math.random() * c.length)],
      0.32,
      1.25,
      0.8
    );
  }

  spawnAirCone(pos, dir) {
    for (let i = 0; i < 3; i++) {
      const v = dir.clone().multiplyScalar(5.5 + Math.random() * 2.5);
      v.x += (Math.random() - 0.5) * 1.4;
      v.y += (Math.random() - 0.5) * 1.4;
      v.z += (Math.random() - 0.5) * 1.4;
      this._spawn(pos, v, 0xe3fafc, 0.32, 0.65, 0);
    }
  }

  spawnPaintBurst(pos, color) {
    for (let i = 0; i < 18; i++) {
      this._spawn(pos, new THREE.Vector3((Math.random() - 0.5) * 3.8, 0.8 + Math.random() * 2.5, (Math.random() - 0.5) * 3.8), color, 0.65, 1.25, -8.0);
    }
  }

  spawnSlapImpact(pos) {
    const c = [0xff5d8f, 0xfff3b0, 0xffffff, 0xff9f1c];
    for (let i = 0; i < 14; i++) {
      this._spawn(pos, new THREE.Vector3((Math.random() - 0.5) * 3.6, 0.5 + Math.random() * 2.2, (Math.random() - 0.5) * 3.6), c[i % c.length], 0.42, 1.2, -5.0);
    }
  }

  spawnConfetti(pos) {
    const c = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0xff924c];
    for (let i = 0; i < 24; i++) {
      this._spawn(pos, new THREE.Vector3((Math.random() - 0.5) * 3.6, 1.6 + Math.random() * 2.8, (Math.random() - 0.5) * 3.6), c[i % c.length], 1.2, 1.15, -3.2);
    }
  }

  update(dt) {
    let dirty = false;
    for (let i = 0; i < this.maxCount; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      dirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this._dummy.scale.set(0, 0, 0);
        this._dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this._dummy.matrix);
        continue;
      }
      p.vel.y += p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.rot.x += p.rotVel.x * dt;
      p.rot.y += p.rotVel.y * dt;
      p.rot.z += p.rotVel.z * dt;
      const s = p.scale * (1 - p.life / p.maxLife);
      this._dummy.position.copy(p.pos);
      this._dummy.rotation.copy(p.rot);
      this._dummy.scale.setScalar(Math.max(0.01, s));
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this._dummy.matrix);
    }
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/**
 * Pool de taches de peinture persistantes au sol du garage.
 */
export class PaintSplatPool {
  constructor(scene, maxSplats = 16) {
    this.pool = [];
    this.cursor = 0;
    const geo = new THREE.CircleGeometry(0.46, 12);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < maxSplats; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xff0000,
        roughness: 0.25,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.receiveShadow = true;
      scene.add(mesh);
      this.pool.push({ mesh, mat });
    }
  }

  spawnSplat(pos, hexColor) {
    const s = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % this.pool.length;
    s.mat.color.setHex(hexColor);
    const floorY = pos.y > 2.8 ? 3.208 : 0.009;
    s.mesh.position.set(pos.x, floorY, pos.z);
    s.mesh.scale.set(0.85 + Math.random() * 0.65, 1, 0.85 + Math.random() * 0.65);
    s.mesh.rotation.y = Math.random() * Math.PI * 2;
    s.mesh.visible = true;
  }

  reset() {
    for (const s of this.pool) s.mesh.visible = false;
  }
}
