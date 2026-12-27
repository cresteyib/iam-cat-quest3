import * as THREE from 'three';
import * as CANNON from 'cannon-es';

function createCatPawMesh(handedness = 'right') {
  const root = new THREE.Group();
  const sign = handedness === 'left' ? -1 : 1;

  const furMat = new THREE.MeshStandardMaterial({ color: 0xe68a2e, roughness: 0.85 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xb85b0c, roughness: 0.88 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfff5e6, roughness: 0.85 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0xf4a5b5, roughness: 0.65 });
  const clawMat = new THREE.MeshStandardMaterial({ color: 0xfefae8, roughness: 0.25 });

  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.22, 8), furMat);
  forearm.rotation.x = Math.PI / 2;
  forearm.position.set(0, -0.004, 0.12);
  root.add(forearm);

  for (let i = 0; i < 2; i++) {
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.046 + i * 0.004, 0.048 + i * 0.004, 0.022, 8), stripeMat);
    stripe.rotation.x = Math.PI / 2;
    stripe.position.set(0, 0.002, 0.085 + i * 0.06);
    root.add(stripe);
  }

  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 8), whiteMat);
  palm.scale.set(1.06, 0.72, 1.12);
  palm.position.set(0, -0.002, -0.01);
  root.add(palm);

  const mainPad = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), padMat);
  mainPad.scale.set(1.15, 0.42, 0.9);
  mainPad.position.set(0, -0.036, -0.004);
  root.add(mainPad);

  const clawGroup = new THREE.Group();
  const toeX = [-0.038, -0.013, 0.013, 0.038];
  for (let i = 0; i < 4; i++) {
    const tx = toeX[i] * sign;
    const tz = i === 0 || i === 3 ? -0.052 : -0.064;
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), whiteMat);
    toe.position.set(tx, -0.004, tz);
    const bean = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 5), padMat);
    bean.scale.set(1, 0.5, 1.1);
    bean.position.set(tx, -0.019, tz);
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.0048, 0.038, 5), clawMat);
    claw.position.set(tx, -0.006, tz - 0.016);
    claw.rotation.x = -Math.PI * 0.62;
    root.add(toe, bean);
    clawGroup.add(claw);
  }
  root.add(clawGroup);

  return { mesh: root, clawGroup };
}

function pulse(src, intensity, ms) {
  try { src?.gamepad?.hapticActuators?.[0]?.pulse?.(intensity, ms); } catch { /* ignore */ }
}

/**
 * Pattes de chat physiques V2 :
 * - Grip : saisir/lancer objets OU s'agripper aux surfaces climbable: true
 * - Trigger : griffes (sofa/lit) OU actionner l'outil tenu (Perceuse, Soufflette, Télécommande)
 * - Effet « Claque de Jambon » / Marteau / Poêle en frappant Mamie ou un boucher
 * - Toucher les boutons 3D (TV, plaque, WC, meuleuse, néon, reset) et le menu poignet
 */
export class PawSystem {
  constructor(renderer, camera, world, worldData, objectManager, stations, npcManager, audio, missionSystem, particles, onHeldChange) {
    this.renderer = renderer;
    this.camera = camera;
    this.world = world;
    this.worldData = worldData;
    this.objectManager = objectManager;
    this.stations = stations;
    this.npcManager = npcManager;
    this.audio = audio;
    this.missionSystem = missionSystem;
    this.particles = particles;
    this.onHeldChange = onHeldChange;
    this.wristMenu = null;

    this.lastScratchTime = 0;
    this.lastNpcSlapTime = 0;

    this.paws = {
      left: this._makePaw('left'),
      right: this._makePaw('right'),
    };

    this.pcGroup = new THREE.Group();
    this.camera.add(this.pcGroup);
    this.pcSwipeL = 0;
    this.pcSwipeR = 0;
    this.pcClaw = 0;
    this.pcHeldObj = null;
    this.pcWalkPhase = 0;
    this._attachToPC();

    this.grips = [renderer.xr.getControllerGrip(0), renderer.xr.getControllerGrip(1)];
    this.gripHand = [null, null];
    this.inputSources = [null, null];
    this.grips.forEach((g, idx) => {
      g.addEventListener('connected', (e) => {
        const hand = e.data?.handedness === 'left' ? 'left' : 'right';
        this.gripHand[idx] = hand;
        this.inputSources[idx] = e.data;
        const p = this.paws[hand];
        p.boundGripIdx = idx;
        p.hasLocalPrev = false;
        p.localVelBuf.length = 0;
        p.localVel.set(0, 0, 0);
        p.localDelta.set(0, 0, 0);
        if (this.renderer.xr.isPresenting) {
          this._attachToSceneForVR();
        }
      });
      g.addEventListener('disconnected', () => {
        const hand = this.gripHand[idx];
        if (hand) {
          this.releasePaw(hand);
          const p = this.paws[hand];
          p.boundGripIdx = -1;
          p.hasLocalPrev = false;
          p.isPlanted = false;
          p.prevPlanted = false;
          p.plantedGrace = 0;
          p.isNearClimb = false;
          p.gripPressed = false;
          p.localVelBuf.length = 0;
        }
        this.gripHand[idx] = null;
        this.inputSources[idx] = null;
      });
    });

    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._fwd = new THREE.Vector3();
    this._q1 = new THREE.Quaternion();
    this._flatQ = new THREE.Quaternion();
  }

  _makePaw(hand) {
    const { mesh, clawGroup } = createCatPawMesh(hand);
    const body = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, shape: new CANNON.Sphere(0.075) });
    this.world.addBody(body);
    return {
      hand, mesh, clawGroup, body,
      boundGripIdx: -1,
      worldPos: new THREE.Vector3(),
      rawWorldPos: new THREE.Vector3(),
      worldQuat: new THREE.Quaternion(),
      localPos: new THREE.Vector3(),
      prevLocalPos: new THREE.Vector3(),
      localDelta: new THREE.Vector3(),
      localVel: new THREE.Vector3(),
      localVelBuf: [],
      hasLocalPrev: false,
      surfaceY: 0,
      isPlanted: false,
      prevPlanted: false,
      plantedGrace: 0,
      isNearClimb: false,
      currentVel: new THREE.Vector3(),
      heldObj: null,
      grabOffPos: new THREE.Vector3(),
      grabOffQuat: new THREE.Quaternion(),
      wasGrab: false,
      gripPressed: false,
      clawExtend: 0,
    };
  }

  _attachToPC() {
    this.pcGroup.add(this.paws.left.mesh, this.paws.right.mesh);
    this.paws.left.mesh.position.set(-0.22, -0.19, -0.34);
    this.paws.left.mesh.rotation.set(0.18, 0.14, -0.12);
    this.paws.right.mesh.position.set(0.22, -0.19, -0.34);
    this.paws.right.mesh.rotation.set(0.18, -0.14, 0.12);
  }

  _attachToSceneForVR() {
    const scene = this.camera.parent?.parent;
    if (!scene) return;
    scene.add(this.paws.left.mesh, this.paws.right.mesh);
  }

  _resetHandTracking() {
    for (const h of ['left', 'right']) {
      const p = this.paws[h];
      p.hasLocalPrev = false;
      p.localVelBuf.length = 0;
      p.localVel.set(0, 0, 0);
      p.localDelta.set(0, 0, 0);
      p.currentVel.set(0, 0, 0);
      p.isPlanted = false;
      p.prevPlanted = false;
      p.plantedGrace = 0;
      p.isNearClimb = false;
    }
  }

  onEnterVR() {
    this.releaseAll();
    this._resetHandTracking();
    this._attachToSceneForVR();
    if (this.wristMenu) this.wristMenu.setVisible(true);
  }

  onExitVR() {
    this.releaseAll();
    this._resetHandTracking();
    if (this.wristMenu) this.wristMenu.setVisible(false);
    this._attachToPC();
  }

  releasePaw(hand) {
    const p = this.paws[hand];
    if (!p?.heldObj) return;
    this.objectManager.releaseObject(p.heldObj, p.currentVel.clone().multiplyScalar(1.22), null);
    p.heldObj = null;
  }

  releaseAll() {
    this.releasePaw('left');
    this.releasePaw('right');
    if (this.pcHeldObj) {
      this.objectManager.releaseObject(this.pcHeldObj, new THREE.Vector3(), null);
      this.pcHeldObj = null;
      this.onHeldChange?.('');
    }
  }

  _activateTool(obj, worldPos, dir, inputSource, dt) {
    if (!obj?.toolType) return false;
    if (obj.toolType === 'drill') {
      if (obj.mesh.userData.chuck) obj.mesh.userData.chuck.rotation.y += dt * 35;
      this.audio.playDrill();
      if (inputSource) pulse(inputSource, 0.7, 35);
      // Propulser tout objet touché par la mèche
      for (const other of this.objectManager.objects) {
        if (other === obj || other.broken || other.held) continue;
        if (other.mesh.position.distanceTo(worldPos) < 0.45) {
          other.body.wakeUp();
          other.body.applyImpulse(new CANNON.Vec3(dir.x * 3.8, 1.5, dir.z * 3.8));
          if (other.breakable) this.objectManager.shatterObject(other);
        }
      }
      return true;
    }

    if (obj.toolType === 'blower') {
      this.audio.playAirBlast();
      this.particles.spawnAirCone(worldPos, dir);
      this.missionSystem.recordGarageTool();
      if (inputSource) pulse(inputSource, 0.45, 30);
      // Cône de force physique
      for (const other of this.objectManager.objects) {
        if (other === obj || other.broken || other.held) continue;
        const to = this._v2.copy(other.mesh.position).sub(worldPos);
        const dist = to.length();
        if (dist < 2.8 && to.normalize().dot(dir) > 0.72) {
          const f = (1 - dist / 2.8) * 3.2;
          other.body.wakeUp();
          other.body.applyImpulse(new CANNON.Vec3(dir.x * f, Math.max(0.25, dir.y * f), dir.z * f));
        }
      }
      return true;
    }

    if (obj.toolType === 'remote') {
      this.stations.zapTv(1);
      if (inputSource) pulse(inputSource, 0.35, 30);
      return true;
    }
    return false;
  }

  _checkScratch(pos, inputSource) {
    const now = performance.now();
    if (now - this.lastScratchTime < 340) return;
    for (const sz of this.worldData.scratchZones) {
      if (sz.box.containsPoint(pos)) {
        this.lastScratchTime = now;
        this.particles.spawnScratchFluff(pos);
        this.audio.playScratch();
        this.missionSystem.addChaos(20);
        if (inputSource) pulse(inputSource, 0.75, 65);
        return;
      }
    }
  }

  _checkNpcMelee(pawPos, pawVel, heldObj, inputSource) {
    const now = performance.now();
    if (now - this.lastNpcSlapTime < 450) return;
    const speed = pawVel.length();
    if (speed < 1.1 && !heldObj?.toolType) return;

    for (const npc of this.npcManager.npcs) {
      if (npc.state === 'ragdoll') continue;
      const center = npc.getWorldCenter();
      if (pawPos.distanceTo(center) < 0.85) {
        this.lastNpcSlapTime = now;
        const dir = pawVel.lengthSq() > 0.1 ? pawVel.clone().normalize() : this._fwd.clone();
        const weapon = heldObj?.toolType || null;
        this.npcManager.hitNpc(npc, dir, 0.65, weapon === 'ham' || weapon === 'hammer' ? 75 : 42, weapon, Math.max(2.0, speed));
        if (inputSource) pulse(inputSource, weapon === 'ham' ? 1.0 : 0.65, 110);
        return;
      }
    }
  }

  // ---------------- PC ACTIONS ----------------
  pcPrimaryAction() {
    this.pcSwipeR = 1.0;
    if (this.pcHeldObj) {
      this.camera.getWorldDirection(this._fwd);
      const v = this._fwd.clone().multiplyScalar(7.2);
      v.y += 1.65;
      this.objectManager.releaseObject(this.pcHeldObj, v, new THREE.Vector3(2, 3, 1));
      this.pcHeldObj = null;
      this.onHeldChange?.('');
      return;
    }

    const camPos = this.camera.getWorldPosition(this._v1);
    this.camera.getWorldDirection(this._fwd);

    // 1. Bouton 3D interactif
    const btn = this.stations.findLookedButton(camPos, this._fwd, 2.2);
    if (btn) {
      this.stations.pressButton(btn);
      return;
    }

    // 2. Saisir l'objet le plus proche devant le regard
    let best = null, bestScore = Infinity;
    for (const obj of this.objectManager.objects) {
      if (obj.broken || obj.held) continue;
      const dVec = this._v2.copy(obj.mesh.position).sub(camPos);
      const dist = dVec.length();
      if (dist > 1.85) continue;
      const dot = dVec.divideScalar(Math.max(dist, 0.001)).dot(this._fwd);
      if (dot < 0.72) continue;
      const score = dist / dot;
      if (score < bestScore) { bestScore = score; best = obj; }
    }
    if (best && this.objectManager.grabObject(best)) {
      this.pcHeldObj = best;
      this.onHeldChange?.(best.label);
    }
  }

  pcSecondaryAction() {
    this.pcSwipeL = 1.0;
    this.pcSwipeR = 0.85;
    this.pcClaw = 1.0;

    const camPos = this.camera.getWorldPosition(this._v1);
    this.camera.getWorldDirection(this._fwd);

    // Si on tient un outil (perceuse, soufflette, télécommande) -> l'utiliser !
    if (this.pcHeldObj && this._activateTool(this.pcHeldObj, camPos.clone().addScaledVector(this._fwd, 0.5), this._fwd, null, 0.12)) {
      return;
    }

    // Si on tient un jambon / marteau / poêle -> tenter de claquer un PNJ !
    if (this.pcHeldObj) {
      this._checkNpcMelee(camPos.clone().addScaledVector(this._fwd, 0.75), this._fwd.clone().multiplyScalar(5), this.pcHeldObj, null);
    }

    // Griffures canapé / lit
    this._checkScratch(camPos.clone().addScaledVector(this._fwd, 0.85), null);

    // Coup de patte sur objets & décrochage jambons
    for (const obj of this.objectManager.objects) {
      if (obj.broken || obj.held) continue;
      const to = this._v2.copy(obj.mesh.position).sub(camPos);
      const d = to.length();
      if (d < 1.55 && to.normalize().dot(this._fwd) > 0.65) {
        if (obj.hanging) {
          this.objectManager.detachHanging(obj, this._fwd.clone().multiplyScalar(2.4));
        } else {
          obj.body.wakeUp();
          obj.body.applyImpulse(new CANNON.Vec3(this._fwd.x * 2.8, 1.25, this._fwd.z * 2.8));
          if (obj.breakable && this.pcHeldObj?.toolType === 'hammer') {
            this.objectManager.shatterObject(obj);
          }
        }
      }
    }
  }

  getTargetedPrompt() {
    if (this.renderer.xr.isPresenting) return '';
    const camPos = this.camera.getWorldPosition(this._v1);
    this.camera.getWorldDirection(this._fwd);
    const btn = this.stations.findLookedButton(camPos, this._fwd, 2.2);
    if (btn) return `[Clic G] ${btn.label}`;
    if (!this.pcHeldObj) {
      for (const obj of this.objectManager.objects) {
        if (obj.broken || obj.held) continue;
        const dVec = this._v2.copy(obj.mesh.position).sub(camPos);
        const dist = dVec.length();
        if (dist < 1.75 && dVec.divideScalar(Math.max(dist, 0.001)).dot(this._fwd) > 0.86) {
          return `[Clic G] Prendre : ${obj.label}`;
        }
      }
    }
    return '';
  }

  /**
   * Échantillonne les manettes Touch Plus en espace STRICTEMENT LOCAL au rig,
   * avec mise à l'échelle ergonomique de la hauteur des mains (0.72) pour poser
   * naturellement les pattes sur le sol virtuel sans se casser le dos.
   */
  sampleVRHands(dt, player) {
    if (!this.renderer.xr.isPresenting) return;
    const isLocalSpace = player.referenceSpaceType === 'local';
    const refHead = player.calibratedHeadY ?? 1.55;

    for (const hand of ['left', 'right']) {
      const p = this.paws[hand];
      if (p.boundGripIdx < 0) continue;

      const g = this.grips[p.boundGripIdx];
      const src = this.inputSources[p.boundGripIdx];
      const gp = src?.gamepad;
      const grip = gp?.buttons?.[1]?.value ?? 0;
      p.gripPressed = grip > 0.55;

      // Hauteur ergonomique : mains relâchées -> pattes au sol virtuel (~0.035m)
      const adjLocalY = isLocalSpace
        ? g.position.y * 0.72
        : refHead + (g.position.y - refHead) * 0.72;

      p.localPos.set(g.position.x, adjLocalY, g.position.z);

      if (p.hasLocalPrev && dt > 0.0001) {
        p.localDelta.copy(p.localPos).sub(p.prevLocalPos);
        // Rejeter les sauts de tracking aberrants (> 35 cm en 1 frame)
        if (p.localDelta.lengthSq() > 0.12) {
          p.localDelta.set(0, 0, 0);
          p.localVelBuf.length = 0;
        }
        const inst = p.localDelta.clone().divideScalar(dt);
        p.localVelBuf.push(inst);
        if (p.localVelBuf.length > 3) p.localVelBuf.shift();
        p.localVel.set(0, 0, 0);
        for (const v of p.localVelBuf) p.localVel.add(v);
        p.localVel.divideScalar(p.localVelBuf.length);
      } else {
        p.localDelta.set(0, 0, 0);
        p.localVel.set(0, 0, 0);
      }
      p.prevLocalPos.copy(p.localPos);
      p.hasLocalPrev = true;

      // Position monde brute & contact avec le sol / meuble
      p.rawWorldPos.copy(p.localPos).applyMatrix4(player.rig.matrixWorld);
      p.surfaceY = player.getPawSupportSurfaceY(p.rawWorldPos.x, p.rawWorldPos.y, p.rawWorldPos.z);

      p.prevPlanted = p.isPlanted;
      p.isPlanted = p.rawWorldPos.y <= p.surfaceY + 0.11;
      if (p.isPlanted) p.plantedGrace = 0.1;
      else p.plantedGrace = Math.max(0, p.plantedGrace - dt);

      p.isNearClimb = player.isNearClimbableSurface(p.rawWorldPos.x, p.rawWorldPos.y, p.rawWorldPos.z, 0.18);
      p.worldQuat.copy(player.rig.quaternion).multiply(g.quaternion);
    }
  }

  update(dt, isMoving, player = null) {
    if (this.renderer.xr.isPresenting) {
      this._updateVR(dt, player);
    } else {
      this._updatePC(dt, isMoving);
    }
  }

  _updateVR(dt, player) {
    for (const hand of ['left', 'right']) {
      const p = this.paws[hand];
      if (p.boundGripIdx < 0) continue;

      const g = this.grips[p.boundGripIdx];
      // Re-projeter sur la matrice rig MISE À JOUR (zéro retard de 1 frame !)
      p.rawWorldPos.copy(p.localPos).applyMatrix4(player.rig.matrixWorld);
      p.surfaceY = player.getPawSupportSurfaceY(p.rawWorldPos.x, p.rawWorldPos.y, p.rawWorldPos.z);
      p.worldQuat.copy(player.rig.quaternion).multiply(g.quaternion);

      // Poser proprement la patte à plat sur la surface si elle s'enfonce
      const minPawY = p.surfaceY + 0.035;
      p.worldPos.set(p.rawWorldPos.x, Math.max(minPawY, p.rawWorldPos.y), p.rawWorldPos.z);
      p.mesh.position.copy(p.worldPos);
      if (p.isPlanted && !p.heldObj) {
        this._fwd.set(0, 0, -1).applyQuaternion(p.worldQuat);
        const yaw = Math.atan2(-this._fwd.x, -this._fwd.z);
        this._flatQ.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
        p.mesh.quaternion.copy(p.worldQuat).slerp(this._flatQ, 0.35);
      } else {
        p.mesh.quaternion.copy(p.worldQuat);
      }

      // Vélocité monde réelle pour lancers & baffes (sans boucle de rétroaction !)
      p.currentVel.copy(p.localVel).applyQuaternion(player.rig.quaternion);
      p.currentVel.x += player.velX;
      p.currentVel.y += player.velY;
      p.currentVel.z += player.velZ;

      p.body.position.set(p.worldPos.x, Math.max(0.04, p.worldPos.y), p.worldPos.z);
      p.body.quaternion.set(p.worldQuat.x, p.worldQuat.y, p.worldQuat.z, p.worldQuat.w);
      p.body.velocity.set(p.currentVel.x, p.currentVel.y, p.currentVel.z);

      const src = this.inputSources[p.boundGripIdx];
      const gp = src?.gamepad;
      const trig = gp?.buttons?.[0]?.value ?? 0;
      const grip = gp?.buttons?.[1]?.value ?? 0;
      p.gripPressed = grip > 0.55;

      // Griffes
      p.clawExtend = THREE.MathUtils.lerp(p.clawExtend, p.heldObj ? 0 : trig, Math.min(1, dt * 18));
      p.clawGroup.position.set(0, -0.002 * p.clawExtend, -0.022 * p.clawExtend);
      p.clawGroup.scale.setScalar(0.35 + p.clawExtend * 0.85);

      // Grip : saisir/lancer
      if (!p.wasGrab && grip > 0.55) {
        p.wasGrab = true;
        let closest = null, minD = 0.3;
        for (const obj of this.objectManager.objects) {
          if (obj.broken || obj.held) continue;
          const d = obj.mesh.position.distanceTo(p.worldPos);
          if (d < minD) { minD = d; closest = obj; }
        }
        if (closest && this.objectManager.grabObject(closest)) {
          p.heldObj = closest;
          const invQ = p.worldQuat.clone().invert();
          p.grabOffPos.copy(closest.mesh.position).sub(p.worldPos).applyQuaternion(invQ);
          p.grabOffQuat.copy(invQ).multiply(closest.mesh.quaternion);
          pulse(src, 0.45, 40);
        }
      } else if (p.wasGrab && grip < 0.45) {
        p.wasGrab = false;
        if (p.heldObj) this.releasePaw(hand);
      }

      if (p.heldObj) {
        const tPos = p.grabOffPos.clone().applyQuaternion(p.worldQuat).add(p.worldPos);
        const tQuat = p.worldQuat.clone().multiply(p.grabOffQuat);
        p.heldObj.body.position.set(tPos.x, tPos.y, tPos.z);
        p.heldObj.body.quaternion.set(tQuat.x, tQuat.y, tQuat.z, tQuat.w);

        if (trig > 0.5) {
          this._fwd.set(0, 0, -1).applyQuaternion(p.worldQuat);
          this._activateTool(p.heldObj, tPos, this._fwd, src, dt);
        }
      } else {
        // Balayage / coup de patte
        const spd = p.currentVel.length();
        if (spd > 0.65) {
          for (const obj of this.objectManager.objects) {
            if (obj.broken || obj.held) continue;
            if (obj.mesh.position.distanceTo(p.worldPos) < 0.2) {
              if (obj.hanging) {
                obj.swingVel += (Math.random() > 0.5 ? 1 : -1) * Math.min(8, spd * 2);
                if (spd > 1.45) this.objectManager.detachHanging(obj, p.currentVel.clone().multiplyScalar(0.9));
              } else {
                obj.body.wakeUp();
                obj.body.applyImpulse(new CANNON.Vec3(p.currentVel.x * 0.45, 0.35, p.currentVel.z * 0.45));
              }
            }
          }
        }
        if (trig > 0.5 && spd > 0.35) this._checkScratch(p.worldPos, src);
      }

      // Frappe sur NPC (jambon, marteau, poêle, patte rapide)
      this._checkNpcMelee(p.worldPos, p.currentVel, p.heldObj, src);

      // Boutons 3D (TV, plaque, WC, meuleuse, néon, reset)
      if (p.currentVel.length() > 0.14 || trig > 0.45) {
        if (this.stations.checkPawTouch(p.worldPos)) pulse(src, 0.35, 35);
      }
      // Mini-menu poignet gauche tapé par la patte droite
      if (hand === 'right' && this.wristMenu) {
        if (this.wristMenu.checkTap(p.worldPos)) pulse(src, 0.4, 40);
      }
    }
  }

  _updatePC(dt, isMoving) {
    if (isMoving) this.pcWalkPhase += dt * 9;
    const bobY = isMoving ? Math.sin(this.pcWalkPhase) * 0.015 : 0;
    this.pcSwipeL = Math.max(0, this.pcSwipeL - dt * 4.5);
    this.pcSwipeR = Math.max(0, this.pcSwipeR - dt * 4.5);
    this.pcClaw = Math.max(0, this.pcClaw - dt * 2.2);
    const sL = Math.sin(this.pcSwipeL * Math.PI);
    const sR = Math.sin(this.pcSwipeR * Math.PI);

    this.paws.left.mesh.position.set(-0.22 + sL * 0.07, -0.19 + bobY + sL * 0.05, -0.34 - sL * 0.16);
    this.paws.right.mesh.position.set(0.22 - sR * 0.06, -0.19 - bobY + sR * 0.05, -0.34 - sR * 0.18);

    ['left', 'right'].forEach((h) => {
      const p = this.paws[h];
      p.clawGroup.position.set(0, -0.002 * this.pcClaw, -0.022 * this.pcClaw);
      p.clawGroup.scale.setScalar(0.35 + this.pcClaw * 0.85);
      p.mesh.getWorldPosition(p.worldPos);
      p.body.position.set(p.worldPos.x, Math.max(0.04, p.worldPos.y), p.worldPos.z);
    });

    if (this.pcHeldObj) {
      this.camera.getWorldPosition(this._v1);
      this.camera.getWorldDirection(this._fwd);
      const hp = this._v1.addScaledVector(this._fwd, 0.56);
      hp.y -= 0.08;
      this.pcHeldObj.body.position.set(hp.x, hp.y, hp.z);
      this.pcHeldObj.body.velocity.set(0, 0, 0);
    }
  }
}
