import * as THREE from 'three';
import { RagdollNPC } from './RagdollNPC.js';

/**
 * IA & interactions de Mamie (jauge de colère + casserole DOOOONGGG + dentier éjectable)
 * et des 2 Bouchers (patrouille + claque de jambon).
 * Inclut une mise en veille / LOD lorsque le joueur est loin (> 15 m).
 */
export class NpcManager {
  constructor(scene, world, physicsMaterial, objectManager, audio, missionSystem, particles, onGrannyDongHit) {
    this.objectManager = objectManager;
    this.audio = audio;
    this.missionSystem = missionSystem;
    this.particles = particles;
    this.onGrannyDongHit = onGrannyDongHit;

    // Mamie (Salon & Cuisine)
    this.granny = new RagdollNPC(scene, world, physicsMaterial, {
      name: 'Mamie',
      isGranny: true,
      pos: new THREE.Vector3(0.4, 0, -1.8),
      shirtColor: 0x9b5de5,
      pantsColor: 0x5c4b66,
    });
    this.grannyAnger = 0;
    this.grannyCooldown = 0;
    this.grannyWaypoints = [
      new THREE.Vector3(-0.6, 0, -1.6),
      new THREE.Vector3(2.8, 0, -1.5),
      new THREE.Vector3(2.6, 0, 2.2),
      new THREE.Vector3(-0.5, 0, 0.8),
    ];
    this.grannyWp = 0;

    // 2 Bouchers (La Boucherie)
    this.butchers = [
      new RagdollNPC(scene, world, physicsMaterial, {
        name: 'Boucher Marcel',
        isGranny: false,
        pos: new THREE.Vector3(-1.4, 0, 19.1),
        shirtColor: 0x2b2d42,
        pantsColor: 0x3d405b,
      }),
      new RagdollNPC(scene, world, physicsMaterial, {
        name: 'Boucher René',
        isGranny: false,
        pos: new THREE.Vector3(1.4, 0, 16.4),
        shirtColor: 0x354f52,
        pantsColor: 0x2f3e46,
      }),
    ];
    this.butcherCooldown = [0, 0];
    this.butcherWps = [
      [new THREE.Vector3(-2.4, 0, 19.0), new THREE.Vector3(1.4, 0, 19.0)],
      [new THREE.Vector3(1.8, 0, 16.0), new THREE.Vector3(-1.6, 0, 16.0)],
    ];
    this.butcherWpIdx = [0, 0];

    this.npcs = [this.granny, ...this.butchers];
    this._tmp = new THREE.Vector3();
    this._tmp2 = new THREE.Vector3();
    this.hitCheckCounter = 0;
  }

  addGrannyAnger(amount, sourcePos = null) {
    if (sourcePos && sourcePos.z > 12) return; // Bêtises boucherie n'énervent pas Mamie
    this.grannyAnger = Math.min(100, this.grannyAnger + amount);
    if (this.grannyAnger >= 60 && this.granny.weaponMesh) {
      this.granny.hasWeapon = true;
      this.granny.weaponMesh.visible = true;
    }
  }

  /**
   * Appelé quand le chat saute directement sur un personnage (plaquage félin)
   * ou le frappe avec un objet tenu (jambon, marteau, casserole…).
   */
  hitNpc(npc, impactDir, hitHeightRatio, forceMag, weaponType = null, impactSpeed = 2.0) {
    if (npc.state === 'ragdoll') return;

    if (weaponType === 'ham') {
      this.audio.playHamSlap(impactSpeed);
      this.particles.spawnSlapImpact(npc.getWorldCenter());
      if (!npc.isGranny) this.missionSystem.recordButcherHamSlap();
    } else if (weaponType === 'pan' || weaponType === 'hammer') {
      this.audio.playMetalClank(1.2);
      this.particles.spawnSparks(npc.getWorldCenter(), impactDir);
    }

    this.audio.playNpcCry(npc.isGranny);
    npc.triggerRagdoll(impactDir, hitHeightRatio, forceMag);

    if (npc.isGranny) {
      if (weaponType === 'pounce') {
        this.missionSystem.recordTackleGranny();
      }
      if (hitHeightRatio > 0.72 && npc.dentureVis && npc.dentureVis.visible) {
        npc.dentureVis.visible = false;
        this.objectManager.spawnEjectedDentures(npc.getHeadWorldPos(), impactDir);
      }
      this.addGrannyAnger(28, npc.pos);
    }
  }

  _updatePatrol(npc, wpList, wpIdx, speed, dt) {
    const target = wpList[wpIdx];
    const dx = target.x - npc.pos.x;
    const dz = target.z - npc.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.28) {
      return { wpIdx: (wpIdx + 1) % wpList.length, speed: 0 };
    }
    const step = Math.min(d, speed * dt);
    npc.pos.x += (dx / d) * step;
    npc.pos.z += (dz / d) * step;
    npc.yaw = Math.atan2(dx, dz);
    return { wpIdx, speed };
  }

  _updateChase(npc, targetPos, speed, dt) {
    const dx = targetPos.x - npc.pos.x;
    const dz = targetPos.z - npc.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.85) return { dist: d, speed: 0 };
    const step = Math.min(d, speed * dt);
    npc.pos.x += (dx / d) * step;
    npc.pos.z += (dz / d) * step;
    npc.yaw = Math.atan2(dx, dz);
    return { dist: d, speed };
  }

  update(dt, playerWorldPos, playerFeetY, playerVelY, onPlayerTackleBounce) {
    this.hitCheckCounter++;

    // ---------------- MAMIE ----------------
    const gDistToPlayer = playerWorldPos.distanceTo(this.granny.pos);
    const grannyActive = gDistToPlayer < 16 || this.granny.state === 'ragdoll';

    if (grannyActive) {
      this.grannyCooldown = Math.max(0, this.grannyCooldown - dt);
      if (this.grannyAnger > 0 && this.granny.state !== 'chase') {
        this.grannyAnger = Math.max(0, this.grannyAnger - dt * 1.1);
      }

      // Mise à jour barre de colère flottante
      if (this.granny.angerFill && this.granny.angerBg) {
        const ratio = Math.max(0.02, this.grannyAnger / 100);
        this.granny.angerFill.scale.x = ratio;
        this.granny.angerFill.position.x = -(1 - ratio) * 0.28;
        this.granny.angerFill.material.color.setHex(this.grannyAnger >= 60 ? 0xe63946 : 0xffbe0b);
        this.granny.angerBg.lookAt(playerWorldPos.x, this.granny.getHeadWorldPos().y + 0.42, playerWorldPos.z);
      }

      let gSpeed = 0;
      if (this.granny.state === 'patrol' || this.granny.state === 'chase') {
        const inHouse = playerWorldPos.z < 4.5 && playerWorldPos.x > -5.2;
        if (this.grannyAnger >= 60 && inHouse) {
          this.granny.state = 'chase';
          this.granny.hasWeapon = true;
          if (this.granny.weaponMesh) this.granny.weaponMesh.visible = true;
          const res = this._updateChase(this.granny, playerWorldPos, 1.95, dt);
          gSpeed = res.speed;
          // Coup de casserole "DOOOONGGG !"
          if (res.dist < 1.15 && playerFeetY < 1.2 && this.grannyCooldown <= 0) {
            this.grannyCooldown = 2.6;
            this.granny.swingAnim = 1.0;
            this.audio.playSaucepanDong();
            this.missionSystem.recordGrannyDong();
            const knockDir = new THREE.Vector3(
              playerWorldPos.x - this.granny.pos.x,
              0.45,
              playerWorldPos.z - this.granny.pos.z
            ).normalize();
            this.onGrannyDongHit?.(knockDir);
          }
        } else {
          this.granny.state = 'patrol';
          const res = this._updatePatrol(this.granny, this.grannyWaypoints, this.grannyWp, 0.95, dt);
          this.grannyWp = res.wpIdx;
          gSpeed = res.speed;
        }
      }
      this.granny.updateVisuals(dt, gSpeed);
    }

    // ---------------- 2 BOUCHERS ----------------
    const playerInButcher = playerWorldPos.z > 13.5;
    this.butchers.forEach((b, idx) => {
      const dist = playerWorldPos.distanceTo(b.pos);
      if (dist > 17 && b.state !== 'ragdoll') return; // LOD veille

      this.butcherCooldown[idx] = Math.max(0, this.butcherCooldown[idx] - dt);
      let spd = 0;
      if (b.state === 'patrol' || b.state === 'chase') {
        const stolenMeat = this.missionSystem.butcherFlags.steak;
        const chase = playerInButcher && (playerWorldPos.z > 17.5 || playerFeetY > 0.7 || stolenMeat);
        if (chase) {
          b.state = 'chase';
          const res = this._updateChase(b, playerWorldPos, 1.8, dt);
          spd = res.speed;
          if (res.dist < 1.05 && this.butcherCooldown[idx] <= 0) {
            this.butcherCooldown[idx] = 2.0;
            b.swingAnim = 1.0;
            this.audio.playThud(1.1);
            const push = new THREE.Vector3(playerWorldPos.x - b.pos.x, 0.3, playerWorldPos.z - b.pos.z).normalize();
            this.onGrannyDongHit?.(push, false);
          }
        } else {
          b.state = 'patrol';
          const res = this._updatePatrol(b, this.butcherWps[idx], this.butcherWpIdx[idx], 0.9, dt);
          this.butcherWpIdx[idx] = res.wpIdx;
          spd = res.speed;
        }
      }
      b.updateVisuals(dt, spd);
    });

    // ---------------- PLAQUAGE FÉLIN (Sauter sur Mamie / Bouchers) ----------------
    for (const npc of this.npcs) {
      if (npc.state === 'ragdoll') continue;
      const dx = playerWorldPos.x - npc.pos.x;
      const dz = playerWorldPos.z - npc.pos.z;
      const horiz = Math.hypot(dx, dz);
      const isAirborne = playerFeetY > 0.35 && playerVelY < 1.5;
      if (isAirborne && horiz < 0.72 && playerFeetY < 2.25) {
        const dir = this._tmp.set(npc.pos.x - playerWorldPos.x, -0.1, npc.pos.z - playerWorldPos.z);
        if (dir.lengthSq() < 0.01) dir.set(0, 0, -1);
        this.hitNpc(npc, dir, playerFeetY > 1.25 ? 0.85 : 0.55, 62, 'pounce', 4.0);
        onPlayerTackleBounce?.();
      }
    }

    // ---------------- IMPACT D'OBJETS LANCÉS SUR LES NPC ----------------
    if (this.hitCheckCounter % 2 === 0) {
      for (const obj of this.objectManager.objects) {
        if (obj.broken || obj.held || obj.hanging) continue;
        const speed = obj.body.velocity.length();
        if (speed < 2.2) continue;
        this._tmp2.set(obj.body.position.x, obj.body.position.y, obj.body.position.z);
        for (const npc of this.npcs) {
          if (npc.state === 'ragdoll') continue;
          const center = npc.getWorldCenter();
          if (Math.hypot(this._tmp2.x - center.x, this._tmp2.z - center.z) < 0.56 &&
              this._tmp2.y > npc.pos.y + 0.15 && this._tmp2.y < npc.pos.y + 1.95) {
            const hRatio = THREE.MathUtils.clamp((this._tmp2.y - npc.pos.y) / 1.85, 0, 1);
            const dir = new THREE.Vector3(obj.body.velocity.x, obj.body.velocity.y, obj.body.velocity.z);
            this.hitNpc(npc, dir, hRatio, 46 + speed * 7, obj.toolType, speed);
            if (obj.breakable) this.objectManager.shatterObject(obj);
            break;
          }
        }
      }
    }
  }

  reset() {
    this.grannyAnger = 0;
    this.grannyCooldown = 0;
    this.grannyWp = 0;
    this.butcherCooldown = [0, 0];
    this.butcherWpIdx = [0, 0];
    for (const npc of this.npcs) npc.reset();
  }
}
