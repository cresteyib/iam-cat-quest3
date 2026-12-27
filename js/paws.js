import * as THREE from 'three';
import * as CANNON from 'cannon-es';

function createCatPawMesh(handedness = 'right') {
  const root = new THREE.Group();
  const sign = handedness === 'left' ? -1 : 1;

  const furMat = new THREE.MeshStandardMaterial({ color: 0xe68a2e, roughness: 0.85 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xb85b0c, roughness: 0.88 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfff5e6, roughness: 0.85 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0xf4a5b5, roughness: 0.65 });
  const clawMat = new THREE.MeshStandardMaterial({ color: 0xfefae8, roughness: 0.25, metalness: 0.08 });

  // Avant-bras poilu orienté vers l'utilisateur (+Z)
  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.22, 8), furMat);
  forearm.rotation.x = Math.PI / 2;
  forearm.position.set(0, -0.004, 0.12);
  forearm.castShadow = true;
  root.add(forearm);

  // Rayures tigrées
  for (let i = 0; i < 2; i++) {
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.045 + i * 0.004, 0.047 + i * 0.004, 0.022, 8), stripeMat);
    stripe.rotation.x = Math.PI / 2;
    stripe.position.set(0, 0.002, 0.085 + i * 0.06);
    root.add(stripe);
  }

  // Paume blanche toute douce
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 8), whiteMat);
  palm.scale.set(1.06, 0.72, 1.12);
  palm.position.set(0, -0.002, -0.01);
  palm.castShadow = true;
  root.add(palm);

  // Coussinets roses ("toe beans") sous la patte
  const mainPad = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), padMat);
  mainPad.scale.set(1.15, 0.42, 0.9);
  mainPad.position.set(0, -0.036, -0.004);
  root.add(mainPad);

  // 4 doigts + griffes rétractables
  const clawGroup = new THREE.Group();
  const toeX = [-0.038, -0.013, 0.013, 0.038];
  for (let i = 0; i < 4; i++) {
    const tx = toeX[i] * sign;
    const tz = i === 0 || i === 3 ? -0.052 : -0.064;
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), whiteMat);
    toe.position.set(tx, -0.004, tz);
    root.add(toe);

    const bean = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 5), padMat);
    bean.scale.set(1, 0.5, 1.1);
    bean.position.set(tx, -0.019, tz);
    root.add(bean);

    // Griffe ivoire incurvée
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.0048, 0.038, 5), clawMat);
    claw.position.set(tx, -0.006, tz - 0.016);
    claw.rotation.x = -Math.PI * 0.62;
    clawGroup.add(claw);
  }
  root.add(clawGroup);

  return { mesh: root, clawGroup };
}

function pulseHaptic(inputSource, intensity, durationMs) {
  try {
    const actuator = inputSource?.gamepad?.hapticActuators?.[0];
    if (actuator && typeof actuator.pulse === 'function') {
      actuator.pulse(intensity, durationMs);
    }
  } catch {
    // Ignore si le contrôleur ne supporte pas le retour haptique
  }
}

/**
 * Pattes de chat physiques (cinématiques + buffer de vélocité temps réel),
 * saisie/lancer au Grip, griffes/griffures au Trigger et mode PC de secours.
 */
export class PawSystem {
  constructor(renderer, scene, camera, world, objectManager, room, audio, missionSystem, particles, onResetRoom) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.world = world;
    this.objectManager = objectManager;
    this.room = room;
    this.audio = audio;
    this.missionSystem = missionSystem;
    this.particles = particles;
    this.onResetRoom = onResetRoom;

    this.lastScratchTime = 0;
    this.lastResetPressTime = 0;

    // État des 2 pattes
    this.paws = {
      left: this._createPawState('left'),
      right: this._createPawState('right'),
    };

    // Pose PC (attachée à la caméra tant que VR inactive)
    this.pcGroup = new THREE.Group();
    this.camera.add(this.pcGroup);
    this.pcSwipeLeft = 0;
    this.pcSwipeRight = 0;
    this.pcClawAmount = 0;
    this.pcHeldObj = null;
    this.pcWalkPhase = 0;
    this._attachPawsToPC();

    // Liaison des manettes Touch Plus (WebXR)
    this.grips = [
      renderer.xr.getControllerGrip(0),
      renderer.xr.getControllerGrip(1),
    ];
    this.gripHandedness = [null, null];
    this.inputSources = [null, null];

    this.grips.forEach((grip, idx) => {
      grip.addEventListener('connected', (event) => {
        const hand = event.data?.handedness === 'left' ? 'left' : 'right';
        this.gripHandedness[idx] = hand;
        this.inputSources[idx] = event.data;
        const paw = this.paws[hand];
        grip.add(paw.mesh);
        paw.mesh.position.set(0, 0, 0);
        paw.mesh.rotation.set(0, 0, 0);
        paw.boundGripIdx = idx;
      });
      grip.addEventListener('disconnected', () => {
        const hand = this.gripHandedness[idx];
        if (hand) {
          this.releasePaw(hand);
          this.paws[hand].boundGripIdx = -1;
        }
        this.gripHandedness[idx] = null;
        this.inputSources[idx] = null;
      });
    });

    // Vecteurs temporaires (zéro GC en boucle VR)
    this._tmpVec = new THREE.Vector3();
    this._tmpVec2 = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._tmpQuat2 = new THREE.Quaternion();
    this._forward = new THREE.Vector3();
    this._velSum = new THREE.Vector3();
    this._angSum = new THREE.Vector3();
  }

  _createPawState(handedness) {
    const { mesh, clawGroup } = createCatPawMesh(handedness);
    const body = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.KINEMATIC,
      shape: new CANNON.Sphere(0.075),
    });
    this.world.addBody(body);

    return {
      handedness,
      mesh,
      clawGroup,
      body,
      boundGripIdx: -1,
      prevPos: new THREE.Vector3(),
      prevQuat: new THREE.Quaternion(),
      hasPrev: false,
      velBuffer: [],
      angBuffer: [],
      currentVel: new THREE.Vector3(),
      currentAngVel: new THREE.Vector3(),
      heldObj: null,
      grabOffsetPos: new THREE.Vector3(),
      grabOffsetQuat: new THREE.Quaternion(),
      wasGrabbing: false,
      clawExtend: 0,
    };
  }

  _attachPawsToPC() {
    this.pcGroup.add(this.paws.left.mesh);
    this.pcGroup.add(this.paws.right.mesh);
    this.paws.left.mesh.position.set(-0.22, -0.19, -0.34);
    this.paws.left.mesh.rotation.set(0.18, 0.14, -0.12);
    this.paws.right.mesh.position.set(0.22, -0.19, -0.34);
    this.paws.right.mesh.rotation.set(0.18, -0.14, 0.12);
  }

  onEnterVR() {
    this.releaseAll();
    this.pcClawAmount = 0;
  }

  onExitVR() {
    this.releaseAll();
    this._attachPawsToPC();
  }

  releasePaw(hand) {
    const paw = this.paws[hand];
    if (!paw || !paw.heldObj) return;
    const throwVel = paw.currentVel.clone().multiplyScalar(1.25);
    this.objectManager.releaseObject(paw.heldObj, throwVel, paw.currentAngVel);
    paw.heldObj = null;
  }

  releaseAll() {
    this.releasePaw('left');
    this.releasePaw('right');
    if (this.pcHeldObj) {
      this.objectManager.releaseObject(this.pcHeldObj, new THREE.Vector3(), null);
      this.pcHeldObj = null;
    }
  }

  /**
   * Action PC clic gauche : lancer, appuyer sur bouton 3D, ou saisir objet.
   */
  pcPrimaryAction() {
    this.pcSwipeRight = 1.0;

    if (this.pcHeldObj) {
      this.camera.getWorldDirection(this._forward);
      const throwVel = this._forward.clone().multiplyScalar(6.5);
      throwVel.y += 1.6;
      this.objectManager.releaseObject(this.pcHeldObj, throwVel, new THREE.Vector3(3, 2, 1));
      this.pcHeldObj = null;
      return;
    }

    const camPos = this.camera.getWorldPosition(this._tmpVec);
    this.camera.getWorldDirection(this._forward);

    // Vérifier bouton 3D "Réinitialiser la pièce"
    const toBtn = this._tmpVec2.copy(this.room.resetButton.worldPos).sub(camPos);
    const btnDist = toBtn.length();
    if (btnDist < 1.85 && toBtn.normalize().dot(this._forward) > 0.85) {
      this._triggerResetButton(null);
      return;
    }

    // Saisir l'objet le plus proche devant le regard
    let best = null;
    let bestScore = Infinity;
    for (const obj of this.objectManager.objects) {
      if (obj.broken || obj.held) continue;
      const dVec = this._tmpVec2.set(
        obj.body.position.x - camPos.x,
        obj.body.position.y - camPos.y,
        obj.body.position.z - camPos.z
      );
      const dist = dVec.length();
      if (dist > 1.55) continue;
      const dot = dVec.divideScalar(Math.max(dist, 0.001)).dot(this._forward);
      if (dot < 0.7) continue;
      const score = dist / dot;
      if (score < bestScore) {
        bestScore = score;
        best = obj;
      }
    }

    if (best && this.objectManager.grabObject(best)) {
      this.pcHeldObj = best;
    }
  }

  /**
   * Action PC clic droit / touche F : sortir les griffes, griffer canapé ou coup de patte.
   */
  pcScratchAction() {
    this.pcSwipeLeft = 1.0;
    this.pcSwipeRight = 0.85;
    this.pcClawAmount = 1.0;

    const camPos = this.camera.getWorldPosition(this._tmpVec);
    this.camera.getWorldDirection(this._forward);

    // Vérifier si le canapé est juste devant nous
    const testPt = this._tmpVec2.copy(camPos).addScaledVector(this._forward, 0.85);
    const nearPt = this.room.sofaScratchBounds.clampPoint(testPt, new THREE.Vector3());
    if (nearPt.distanceTo(camPos) < 1.45) {
      this._triggerSofaScratch(nearPt, null);
    }

    // Coup de patte sur les objets devant la caméra
    for (const obj of this.objectManager.objects) {
      if (obj.broken || obj.held) continue;
      const objPos = new THREE.Vector3(obj.body.position.x, obj.body.position.y, obj.body.position.z);
      const toObj = objPos.clone().sub(camPos);
      const dist = toObj.length();
      if (dist < 1.35 && toObj.normalize().dot(this._forward) > 0.62) {
        const dir = this._forward.clone().multiplyScalar(2.4);
        dir.y = 1.15;
        obj.body.wakeUp();
        obj.body.applyImpulse(new CANNON.Vec3(dir.x, dir.y, dir.z));
      }
    }
  }

  _triggerSofaScratch(worldPos, inputSource) {
    const now = performance.now();
    if (now - this.lastScratchTime < 350) return;
    this.lastScratchTime = now;

    this.particles.spawnScratchFluff(worldPos);
    this.audio.playScratch();
    this.missionSystem.recordSofaScratch();
    if (inputSource) pulseHaptic(inputSource, 0.75, 70);
  }

  _triggerResetButton(inputSource) {
    const now = performance.now();
    if (now - this.lastResetPressTime < 1000) return;
    this.lastResetPressTime = now;

    this.room.resetButton.pressVisual();
    this.audio.playButtonPress();
    if (inputSource) pulseHaptic(inputSource, 0.8, 90);
    if (this.onResetRoom) this.onResetRoom();
  }

  _updateVelocity(paw, worldPos, worldQuat, dt) {
    if (!paw.hasPrev || dt <= 0.0001) {
      paw.prevPos.copy(worldPos);
      paw.prevQuat.copy(worldQuat);
      paw.hasPrev = true;
      return;
    }

    const instVel = this._tmpVec2.copy(worldPos).sub(paw.prevPos).divideScalar(dt);
    paw.velBuffer.push(instVel.clone());
    if (paw.velBuffer.length > 5) paw.velBuffer.shift();

    // Vélocité angulaire approximative
    const deltaQ = worldQuat.clone().multiply(paw.prevQuat.clone().invert());
    const angle = 2 * Math.acos(THREE.MathUtils.clamp(deltaQ.w, -1, 1));
    const instAng = new THREE.Vector3();
    if (angle > 0.001 && Math.abs(deltaQ.w) < 0.9999) {
      const s = Math.sqrt(1 - deltaQ.w * deltaQ.w);
      instAng.set(deltaQ.x / s, deltaQ.y / s, deltaQ.z / s).multiplyScalar(angle / dt);
    }
    paw.angBuffer.push(instAng);
    if (paw.angBuffer.length > 5) paw.angBuffer.shift();

    this._velSum.set(0, 0, 0);
    for (const v of paw.velBuffer) this._velSum.add(v);
    paw.currentVel.copy(this._velSum).divideScalar(paw.velBuffer.length);

    this._angSum.set(0, 0, 0);
    for (const a of paw.angBuffer) this._angSum.add(a);
    paw.currentAngVel.copy(this._angSum).divideScalar(paw.angBuffer.length);

    paw.prevPos.copy(worldPos);
    paw.prevQuat.copy(worldQuat);
  }

  _applySwatImpulse(paw, worldPos, inputSource) {
    if (paw.heldObj) return;
    const speed = paw.currentVel.length();
    if (speed < 0.65) return;

    const now = performance.now();
    for (const obj of this.objectManager.objects) {
      if (obj.broken || obj.held) continue;
      if (now - obj.lastSwatTime < 90) continue;

      const dx = obj.body.position.x - worldPos.x;
      const dy = obj.body.position.y - worldPos.y;
      const dz = obj.body.position.z - worldPos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 0.175) {
        obj.lastSwatTime = now;
        const factor = Math.min(2.6, 0.72 * speed * Math.max(0.28, obj.origMass));
        const dir = paw.currentVel.clone().normalize();
        dir.y = Math.max(dir.y, 0.18);
        obj.body.wakeUp();
        obj.body.applyImpulse(new CANNON.Vec3(dir.x * factor, dir.y * factor, dir.z * factor));
        if (inputSource) pulseHaptic(inputSource, 0.25, 25);
      }
    }
  }

  update(dt, isMoving = false) {
    const isVR = this.renderer.xr.isPresenting;

    if (isVR) {
      this._updateVR(dt);
    } else {
      this._updatePC(dt, isMoving);
    }
  }

  _updateVR(dt) {
    const hands = ['left', 'right'];
    for (const hand of hands) {
      const paw = this.paws[hand];
      const worldPos = this._tmpVec;
      const worldQuat = this._tmpQuat;

      if (paw.boundGripIdx >= 0) {
        const grip = this.grips[paw.boundGripIdx];
        grip.getWorldPosition(worldPos);
        grip.getWorldQuaternion(worldQuat);
      } else {
        paw.mesh.getWorldPosition(worldPos);
        paw.mesh.getWorldQuaternion(worldQuat);
      }

      // Sync corps physique cinématique (jamais sous le sol)
      paw.body.position.set(worldPos.x, Math.max(0.04, worldPos.y), worldPos.z);
      paw.body.quaternion.set(worldQuat.x, worldQuat.y, worldQuat.z, worldQuat.w);

      this._updateVelocity(paw, worldPos, worldQuat, dt);
      paw.body.velocity.set(paw.currentVel.x, paw.currentVel.y, paw.currentVel.z);

      const inputSource = paw.boundGripIdx >= 0 ? this.inputSources[paw.boundGripIdx] : null;
      const gp = inputSource?.gamepad;
      const triggerVal = gp?.buttons?.[0]?.value ?? 0;
      const gripVal = gp?.buttons?.[1]?.value ?? 0;

      // Griffes animées selon Trigger
      paw.clawExtend = THREE.MathUtils.lerp(paw.clawExtend, triggerVal, Math.min(1, dt * 18));
      paw.clawGroup.position.set(0, -0.002 * paw.clawExtend, -0.022 * paw.clawExtend);
      paw.clawGroup.scale.setScalar(0.35 + paw.clawExtend * 0.85);

      // Saisie & Lancer au Grip (avec hystérésis 0.55 / 0.45)
      if (!paw.wasGrabbing && gripVal > 0.55) {
        paw.wasGrabbing = true;
        let closest = null;
        let minDist = 0.28;
        for (const obj of this.objectManager.objects) {
          if (obj.broken || obj.held) continue;
          const d = Math.hypot(
            obj.body.position.x - worldPos.x,
            obj.body.position.y - worldPos.y,
            obj.body.position.z - worldPos.z
          );
          if (d < minDist) {
            minDist = d;
            closest = obj;
          }
        }
        if (closest && this.objectManager.grabObject(closest)) {
          paw.heldObj = closest;
          const invGripQ = worldQuat.clone().invert();
          paw.grabOffsetPos
            .set(closest.body.position.x, closest.body.position.y, closest.body.position.z)
            .sub(worldPos)
            .applyQuaternion(invGripQ);
          const objQ = new THREE.Quaternion(
            closest.body.quaternion.x,
            closest.body.quaternion.y,
            closest.body.quaternion.z,
            closest.body.quaternion.w
          );
          paw.grabOffsetQuat.copy(invGripQ).multiply(objQ);
          pulseHaptic(inputSource, 0.45, 40);
        }
      } else if (paw.wasGrabbing && gripVal < 0.45) {
        paw.wasGrabbing = false;
        if (paw.heldObj) {
          this.releasePaw(hand);
          pulseHaptic(inputSource, 0.2, 25);
        }
      }

      // Maintenir l'objet saisi dans la patte
      if (paw.heldObj) {
        const targetPos = paw.grabOffsetPos.clone().applyQuaternion(worldQuat).add(worldPos);
        const targetQuat = worldQuat.clone().multiply(paw.grabOffsetQuat);
        paw.heldObj.body.position.set(targetPos.x, targetPos.y, targetPos.z);
        paw.heldObj.body.quaternion.set(targetQuat.x, targetQuat.y, targetQuat.z, targetQuat.w);
      } else {
        // Balayage / coup de patte
        this._applySwatImpulse(paw, worldPos, inputSource);
      }

      // Griffures sur le canapé (Trigger > 0.5 + dans sofaScratchBounds + vitesse > 0.35 m/s)
      if (triggerVal > 0.5 && this.room.sofaScratchBounds.containsPoint(worldPos) && paw.currentVel.length() > 0.35) {
        this._triggerSofaScratch(worldPos, inputSource);
      }

      // Bouton 3D "Réinitialiser la pièce"
      const btnDist = worldPos.distanceTo(this.room.resetButton.worldPos);
      if (btnDist < this.room.resetButton.radius && (paw.currentVel.length() > 0.15 || triggerVal > 0.5)) {
        this._triggerResetButton(inputSource);
      }
    }
  }

  _updatePC(dt, isMoving) {
    if (isMoving) this.pcWalkPhase += dt * 9;
    const bobY = isMoving ? Math.sin(this.pcWalkPhase) * 0.015 : 0;
    const bobX = isMoving ? Math.cos(this.pcWalkPhase * 0.5) * 0.008 : 0;

    this.pcSwipeLeft = Math.max(0, this.pcSwipeLeft - dt * 4.5);
    this.pcSwipeRight = Math.max(0, this.pcSwipeRight - dt * 4.5);
    this.pcClawAmount = Math.max(0, this.pcClawAmount - dt * 2.2);

    const swipeL = Math.sin(this.pcSwipeLeft * Math.PI);
    const swipeR = Math.sin(this.pcSwipeRight * Math.PI);

    this.paws.left.mesh.position.set(-0.22 + bobX + swipeL * 0.07, -0.19 + bobY + swipeL * 0.05, -0.34 - swipeL * 0.16);
    this.paws.left.mesh.rotation.set(0.18 + swipeL * 0.45, 0.14, -0.12 - swipeL * 0.25);

    this.paws.right.mesh.position.set(0.22 + bobX - swipeR * 0.06, -0.19 - bobY + swipeR * 0.05, -0.34 - swipeR * 0.18);
    this.paws.right.mesh.rotation.set(0.18 + swipeR * 0.45, -0.14, 0.12 + swipeR * 0.25);

    // Griffes visibles lors de l'attaque PC
    ['left', 'right'].forEach((hand) => {
      const p = this.paws[hand];
      p.clawGroup.position.set(0, -0.002 * this.pcClawAmount, -0.022 * this.pcClawAmount);
      p.clawGroup.scale.setScalar(0.35 + this.pcClawAmount * 0.85);
      p.mesh.getWorldPosition(this._tmpVec);
      p.mesh.getWorldQuaternion(this._tmpQuat);
      p.body.position.set(this._tmpVec.x, Math.max(0.04, this._tmpVec.y), this._tmpVec.z);
      p.body.quaternion.set(this._tmpQuat.x, this._tmpQuat.y, this._tmpQuat.z, this._tmpQuat.w);
    });

    // Maintenir l'objet tenu devant la patte droite en mode PC
    if (this.pcHeldObj) {
      this.camera.getWorldPosition(this._tmpVec);
      this.camera.getWorldDirection(this._forward);
      const holdPos = this._tmpVec.addScaledVector(this._forward, 0.52);
      holdPos.y -= 0.08;
      this.pcHeldObj.body.position.set(holdPos.x, holdPos.y, holdPos.z);
      this.pcHeldObj.body.velocity.set(0, 0, 0);
    }
  }
}
