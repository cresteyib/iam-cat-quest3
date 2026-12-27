import * as THREE from 'three';
import * as CANNON from 'cannon-es';

const CAT_EYE_HEIGHT = 0.45;
const CAT_RADIUS = 0.22;
const CAT_HEAD_CLEARANCE = 0.42;
const STEP_UP_HEIGHT = 0.30; // Monte naturellement les escaliers de 0.267m !
const JUMP_VELOCITY = 5.75;
const GRAVITY = -12.6;
const MOVE_SPEED = 2.8;
const SNAP_ANGLE = Math.PI / 4; // 45°

/**
 * Contrôleur de joueur "Chat" V2 :
 * - Locomotion aux bras (façon "I Am Cat" / "Gorilla Tag") par défaut en VR
 * - Saut d'impulsion des 2 mains vers le bas
 * - Escalade libre de toute surface marquée climbable: true (Grip/poussée en VR, Espace en PC)
 * - Lit rebondissant (bouncyZones) + rebond sur plaquage félin
 * - Secours Stick gauche / Stick droit 45° / Bouton A / Bouton B & Y Miauler
 */
export class CatPlayer {
  constructor(renderer, scene, camera, world, worldData, audio) {
    this.renderer = renderer;
    this.camera = camera;
    this.worldData = worldData;
    this.audio = audio;

    this.rig = new THREE.Group();
    this.rig.add(camera);
    this.rig.add(renderer.xr.getController(0));
    this.rig.add(renderer.xr.getController(1));
    this.rig.add(renderer.xr.getControllerGrip(0));
    this.rig.add(renderer.xr.getControllerGrip(1));
    scene.add(this.rig);

    this.torsoBody = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.KINEMATIC,
      shape: new CANNON.Cylinder(0.18, 0.18, 0.36, 8),
    });
    world.addBody(this.torsoBody);

    this.feetY = 0;
    this.velX = 0;
    this.velY = 0;
    this.velZ = 0;
    this.grounded = true;
    this.coyoteTimer = 0;
    this.jumpBuffer = 0;
    this.isMoving = false;
    this.isClimbing = false;

    this.referenceSpaceType = 'local-floor';
    this.calibratedHeadY = null;
    this.snapReady = true;
    this.prevA = false;
    this.prevMeow = false;
    this.prevStickClick = false;
    this.inputSources = [null, null];

    [0, 1].forEach((idx) => {
      const c = renderer.xr.getController(idx);
      c.addEventListener('connected', (e) => { this.inputSources[idx] = e.data; });
      c.addEventListener('disconnected', () => { this.inputSources[idx] = null; });
    });

    this.pcYaw = 0;
    this.pcPitch = -0.04;
    this.keys = new Set();

    // Suivi vélocité bras (Gorilla locomotion)
    this.climbAnchor = { left: null, right: null };
    this.prevHandY = { left: null, right: null };
    this.jumpCooldown = 0;

    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._move = new THREE.Vector3();
    this._headWorld = new THREE.Vector3();

    this.resetPosition();
  }

  resetPosition() {
    this.teleportTo('salon');
    this.pcYaw = 0;
    this.pcPitch = -0.04;
    if (!this.renderer.xr.isPresenting) {
      this.rig.rotation.set(0, 0, 0);
      this.camera.position.set(0, CAT_EYE_HEIGHT, 0);
      this.camera.rotation.set(this.pcPitch, 0, 0, 'YXZ');
    } else {
      this.calibratedHeadY = null;
    }
  }

  setReferenceSpaceType(type) {
    this.referenceSpaceType = type === 'local' ? 'local' : 'local-floor';
    this.calibratedHeadY = null;
  }

  teleportTo(zoneName) {
    const dest = this.worldData.teleports[zoneName] || this.worldData.spawnPos;
    this.feetY = dest.y;
    this.velX = 0;
    this.velY = 0;
    this.velZ = 0;
    this.grounded = true;
    this.rig.position.set(dest.x, dest.y, dest.z);
    if (this.renderer.xr.isPresenting) {
      if (this.referenceSpaceType === 'local') {
        this.rig.position.y = this.feetY + CAT_EYE_HEIGHT;
      } else {
        const refHead = this.calibratedHeadY ?? 1.55;
        this.rig.position.y = this.feetY + (CAT_EYE_HEIGHT - refHead);
      }
    }
  }

  onEnterVR() {
    this.calibratedHeadY = null;
    this.rig.rotation.set(0, 0, 0);
  }

  onExitVR() {
    this.rig.rotation.set(0, this.pcYaw, 0);
    this.camera.position.set(0, CAT_EYE_HEIGHT, 0);
    this.camera.rotation.set(this.pcPitch, 0, 0, 'YXZ');
    this.rig.position.y = this.feetY;
  }

  triggerMeow(pulseVR = true) {
    this.audio.playMeow();
    if (pulseVR && this.renderer.xr.isPresenting) {
      for (const src of this.inputSources) {
        try { src?.gamepad?.hapticActuators?.[0]?.pulse?.(0.6, 110); } catch { /* ignore */ }
      }
    }
  }

  applyKnockback(dir, power = 4.6, up = 2.8) {
    this.velX = dir.x * power;
    this.velZ = dir.z * power;
    this.velY = up;
    this.grounded = false;
  }

  applyBounce(upVel = 7.4) {
    this.velY = upVel;
    this.grounded = false;
    this.audio.playJump();
  }

  requestJump() {
    this.jumpBuffer = 0.14;
  }

  addLookDelta(dx, dy) {
    if (this.renderer.xr.isPresenting) return;
    this.pcYaw -= dx * 0.0024;
    this.pcPitch = THREE.MathUtils.clamp(this.pcPitch - dy * 0.0024, -1.28, 1.28);
    this.rig.rotation.y = this.pcYaw;
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.pcPitch, 0, 0);
  }

  getWorldFeetPos() {
    const xz = this._getWorldXZ();
    return new THREE.Vector3(xz.x, this.feetY, xz.z);
  }

  _getWorldXZ() {
    if (this.renderer.xr.isPresenting) {
      this.camera.getWorldPosition(this._headWorld);
      return { x: this._headWorld.x, z: this._headWorld.z };
    }
    return { x: this.rig.position.x, z: this.rig.position.z };
  }

  _isNearClimbableSurface(x, feetY, z, margin = 0.36) {
    const cols = this.worldData.staticColliders;
    for (let i = 0; i < cols.length; i++) {
      const b = cols[i];
      if (!b.climbable) continue;
      if (b.maxY < feetY + 0.32 || b.minY > feetY + 1.05) continue;
      if (x >= b.minX - margin && x <= b.maxX + margin && z >= b.minZ - margin && z <= b.maxZ + margin) {
        return true;
      }
    }
    return false;
  }

  getPawSupportSurfaceY(x, rawY, z) {
    let bestY = 0;
    const pad = 0.09;
    const cols = this.worldData.staticColliders;
    for (let i = 0; i < cols.length; i++) {
      const b = cols[i];
      if (b.name.startsWith('wall-') && b.maxY > 2.5) continue;
      if (x >= b.minX - pad && x <= b.maxX + pad && z >= b.minZ - pad && z <= b.maxZ + pad) {
        if (b.maxY <= rawY + 0.24 && b.maxY > bestY) {
          bestY = b.maxY;
        }
      }
    }
    return bestY;
  }

  isNearClimbableSurface(x, y, z, margin = 0.18) {
    const cols = this.worldData.staticColliders;
    for (let i = 0; i < cols.length; i++) {
      const b = cols[i];
      if (!b.climbable) continue;
      if (
        x >= b.minX - margin && x <= b.maxX + margin &&
        y >= b.minY - margin && y <= b.maxY + margin &&
        z >= b.minZ - margin && z <= b.maxZ + margin
      ) {
        return true;
      }
    }
    return false;
  }

  _resolveHorizontal(x, z, feetY) {
    let rx = x;
    let rz = z;
    const minY = feetY + STEP_UP_HEIGHT;
    const maxY = feetY + CAT_HEAD_CLEARANCE;
    const cols = this.worldData.staticColliders;

    for (let i = 0; i < cols.length; i++) {
      const b = cols[i];
      if (b.maxY <= minY || b.minY >= maxY) continue;
      const cx = THREE.MathUtils.clamp(rx, b.minX, b.maxX);
      const cz = THREE.MathUtils.clamp(rz, b.minZ, b.maxZ);
      const dx = rx - cx;
      const dz = rz - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq < CAT_RADIUS * CAT_RADIUS) {
        if (dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          rx += (dx / d) * (CAT_RADIUS - d);
          rz += (dz / d) * (CAT_RADIUS - d);
        } else {
          const pL = rx - b.minX, pR = b.maxX - rx, pN = rz - b.minZ, pS = b.maxZ - rz;
          const m = Math.min(pL, pR, pN, pS);
          if (m === pL) rx = b.minX - CAT_RADIUS;
          else if (m === pR) rx = b.maxX + CAT_RADIUS;
          else if (m === pN) rz = b.minZ - CAT_RADIUS;
          else rz = b.maxZ + CAT_RADIUS;
        }
      }
    }
    // Limites extérieures du quartier
    rx = THREE.MathUtils.clamp(rx, -11.4, 5.8);
    rz = THREE.MathUtils.clamp(rz, -3.75, 20.9);
    return { x: rx, z: rz };
  }

  _findGroundY(x, z, feetY) {
    let bestY = 0;
    const probeR = CAT_RADIUS * 0.72;
    const cols = this.worldData.staticColliders;
    for (let i = 0; i < cols.length; i++) {
      const b = cols[i];
      if (b.name.startsWith('wall-') && b.maxY > 2.5) continue;
      if (x + probeR > b.minX && x - probeR < b.maxX && z + probeR > b.minZ && z - probeR < b.maxZ) {
        if (b.maxY <= feetY + STEP_UP_HEIGHT + 0.08 && b.maxY > bestY) {
          bestY = b.maxY;
        }
      }
    }
    return bestY;
  }

  _snapTurnAroundHead(angle) {
    this.camera.getWorldPosition(this._headWorld);
    const hx = this._headWorld.x, hz = this._headWorld.z;
    const dx = this.rig.position.x - hx, dz = this.rig.position.z - hz;
    const c = Math.cos(angle), s = Math.sin(angle);
    this.rig.position.x = hx + dx * c - dz * s;
    this.rig.position.z = hz + dx * s + dz * c;
    this.rig.rotation.y += angle;
  }

  /**
   * Locomotion VR réaliste façon "I Am Cat" / "Gorilla Tag" basée sur le déplacement
   * STRICTEMENT LOCAL des mains dans le rig (zéro boucle de rétroaction, zéro marche toute seule !).
   * - Poser les pattes au sol/meuble et pousser pour avancer dans le sens opposé.
   * - Grip près d'un meuble climbable pour grimper et s'y hisser.
   * - Pousser fort vers le bas avec les 2 mains AU SOL pour sauter.
   */
  applyVRHandLocomotion(pawStates, dt) {
    if (!this.renderer.xr.isPresenting) return;
    this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);
    this.pawPushX = 0;
    this.pawPushZ = 0;

    if (this.xrWarmupTimer > 0) {
      this.xrWarmupTimer = Math.max(0, this.xrWarmupTimer - dt);
      this.wasClimbingHand.left = false;
      this.wasClimbingHand.right = false;
      return;
    }

    let climbDeltaX = 0;
    let climbDeltaY = 0;
    let climbDeltaZ = 0;
    let climbingCount = 0;

    let pushX = 0;
    let pushZ = 0;
    let pushVelX = 0;
    let pushVelZ = 0;
    let plantedCount = 0;
    let movingAnyPaw = false;

    for (const hand of ['left', 'right']) {
      const ps = pawStates[hand];
      if (!ps || ps.boundGripIdx < 0 || !ps.hasLocalPrev) continue;

      // Convertir le delta et la vélocité LOCALS par l'orientation du rig SEULEMENT (pas sa translation !)
      this._handDeltaWorld.copy(ps.localDelta).applyQuaternion(this.rig.quaternion);
      this._handVelWorld.copy(ps.localVel).applyQuaternion(this.rig.quaternion);

      const src = ps.boundGripIdx >= 0 ? this.inputSources[ps.boundGripIdx] : null;
      // Petit bruit de pas + haptique quand une patte touche le sol
      if (!ps.prevPlanted && ps.isPlanted && !ps.heldObj) {
        this.audio.playPawStep(true);
        try { src?.gamepad?.hapticActuators?.[0]?.pulse?.(0.12, 14); } catch { /* ignore */ }
      }

      // A. Escalade libre avec Grip (patte vide + surface climbable à portée)
      const wantsClimb = ps.gripPressed && !ps.heldObj && ps.isNearClimb;
      if (wantsClimb) {
        climbingCount++;
        climbDeltaX -= this._handDeltaWorld.x * 1.1;
        climbDeltaY -= this._handDeltaWorld.y * 1.15;
        climbDeltaZ -= this._handDeltaWorld.z * 1.1;
        this.wasClimbingHand[hand] = true;
      } else {
        // Petite impulsion vers le haut / avant quand on lâche une prise en tirant vers le bas
        if (this.wasClimbingHand[hand] && this._handVelWorld.y < -0.9) {
          this.velY = THREE.MathUtils.clamp(-this._handVelWorld.y * 2.1, 2.5, 5.2);
          this.camera.getWorldDirection(this._forward);
          this._forward.y = 0;
          if (this._forward.lengthSq() > 1e-4) this._forward.normalize();
          this.velX += this._forward.x * 1.35;
          this.velZ += this._forward.z * 1.35;
          this.grounded = false;
          this.audio.playJump();
        }
        this.wasClimbingHand[hand] = false;
      }

      // B. Poussée réaliste au sol / sur un meuble (uniquement si la patte est POSÉE sur la surface !)
      if (!wantsClimb && !ps.heldObj && ps.isPlanted) {
        const horizSpeed = Math.hypot(this._handVelWorld.x, this._handVelWorld.z);
        if (horizSpeed > 0.08) {
          pushX += -this._handDeltaWorld.x;
          pushZ += -this._handDeltaWorld.z;
          pushVelX += -this._handVelWorld.x;
          pushVelZ += -this._handVelWorld.z;
          plantedCount++;
          movingAnyPaw = true;
        }
      }
    }

    if (climbingCount > 0) {
      this.isClimbing = true;
      this.velY = 0;
      this.velX = 0;
      this.velZ = 0;
      this.grounded = false;
      const inv = 1 / climbingCount;
      this.feetY = Math.max(0, this.feetY + THREE.MathUtils.clamp(climbDeltaY * inv, -0.18, 0.18));
      this.pawPushX = THREE.MathUtils.clamp(climbDeltaX * inv, -0.16, 0.16);
      this.pawPushZ = THREE.MathUtils.clamp(climbDeltaZ * inv, -0.16, 0.16);
      this.isMoving = true;
      return;
    }

    this.isClimbing = false;

    // Traction au sol proportionnelle (arrêt net dès qu'on arrête de pousser)
    if (plantedCount > 0) {
      const traction = 1.38 / plantedCount;
      this.pawPushX = THREE.MathUtils.clamp(pushX * traction, -0.18, 0.18);
      this.pawPushZ = THREE.MathUtils.clamp(pushZ * traction, -0.18, 0.18);
      const carryX = THREE.MathUtils.clamp((pushVelX / plantedCount) * 0.55, -2.8, 2.8);
      const carryZ = THREE.MathUtils.clamp((pushVelZ / plantedCount) * 0.55, -2.8, 2.8);
      this.velX = THREE.MathUtils.lerp(this.velX, carryX, 0.45);
      this.velZ = THREE.MathUtils.lerp(this.velZ, carryZ, 0.45);
      this.isMoving = movingAnyPaw;
    } else {
      this.isMoving = false;
    }

    // C. Saut délibéré en poussant FORT vers le bas avec les DEUX mains AU SOL (zéro saut involontaire !)
    const pL = pawStates.left;
    const pR = pawStates.right;
    const bothConnected = pL?.boundGripIdx >= 0 && pR?.boundGripIdx >= 0 && pL.hasLocalPrev && pR.hasLocalPrev;
    const bothGroundedRecently = bothConnected && (pL.isPlanted || pL.plantedGrace > 0) && (pR.isPlanted || pR.plantedGrace > 0);
    if (
      this.grounded &&
      this.jumpCooldown <= 0 &&
      bothGroundedRecently &&
      !pL.heldObj &&
      !pR.heldObj &&
      pL.localVel.y < -1.15 &&
      pR.localVel.y < -1.15
    ) {
      this.jumpCooldown = 0.55;
      const avgDown = (-pL.localVel.y + -pR.localVel.y) * 0.5;
      this.velY = THREE.MathUtils.clamp(avgDown * 2.1, 4.3, 6.1);
      const avgHX = (pL.localVel.x + pR.localVel.x) * 0.5;
      const avgHZ = (pL.localVel.z + pR.localVel.z) * 0.5;
      this._handVelWorld.set(-avgHX, 0, -avgHZ).applyQuaternion(this.rig.quaternion);
      this.velX = THREE.MathUtils.clamp(this._handVelWorld.x * 0.75, -3.2, 3.2);
      this.velZ = THREE.MathUtils.clamp(this._handVelWorld.z * 0.75, -3.2, 3.2);
      this.grounded = false;
      this.audio.playJump();
      for (const src of this.inputSources) {
        try { src?.gamepad?.hapticActuators?.[0]?.pulse?.(0.35, 40); } catch { /* ignore */ }
      }
    }
  }

  update(dt, pcActive) {
    const isVR = this.renderer.xr.isPresenting;
    let moveX = 0, moveY = 0;
    let rightSrc = null;

    if (isVR) {
      if (this.calibratedHeadY === null && this.camera.position.y > 0.35) {
        this.calibratedHeadY = THREE.MathUtils.clamp(this.camera.position.y, 0.7, 2.2);
      }

      let leftSrc = null;
      for (const src of this.inputSources) {
        if (!src) continue;
        if (src.handedness === 'left') leftSrc = src;
        if (src.handedness === 'right') rightSrc = src;
      }

      // Stick gauche VOLONTAIREMENT désactivé en VR (déplacement réaliste uniquement aux mains !)

      // Stick droit -> Snap Turn 45° confortable (zone morte large)
      if (rightSrc?.gamepad?.axes?.length >= 3) {
        const rx = rightSrc.gamepad.axes[2];
        if (this.snapReady && Math.abs(rx) > 0.72) {
          this.snapReady = false;
          this._snapTurnAroundHead(rx > 0 ? -SNAP_ANGLE : SNAP_ANGLE);
        } else if (!this.snapReady && Math.abs(rx) < 0.3) {
          this.snapReady = true;
        }
      }

      const aPressed = Boolean(rightSrc?.gamepad?.buttons?.[4]?.pressed);
      if (aPressed && !this.prevA) this.requestJump();
      this.prevA = aPressed;

      const meowPressed = Boolean(rightSrc?.gamepad?.buttons?.[5]?.pressed || leftSrc?.gamepad?.buttons?.[5]?.pressed);
      if (meowPressed && !this.prevMeow) this.triggerMeow(true);
      this.prevMeow = meowPressed;

      const stickClick = Boolean(leftSrc?.gamepad?.buttons?.[3]?.pressed || rightSrc?.gamepad?.buttons?.[3]?.pressed);
      if (stickClick && !this.prevStickClick && this.camera.position.y > 0.35) {
        this.calibratedHeadY = THREE.MathUtils.clamp(this.camera.position.y, 0.7, 2.2);
      }
      this.prevStickClick = stickClick;
    } else if (pcActive) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
      const len = Math.hypot(moveX, moveY);
      if (len > 1) { moveX /= len; moveY /= len; }

      // Escalade PC : maintenir Espace près d'un meuble climbable
      const xz = this._getWorldXZ();
      if (this.keys.has('Space') && this._isNearClimbableSurface(xz.x, this.feetY, xz.z, 0.42)) {
        this.isClimbing = true;
        this.velY = 2.9;
        this.grounded = false;
      } else {
        this.isClimbing = false;
      }
    }

    // Déplacement horizontal (PC clavier OU poussée mains VR + élan court)
    this._move.set(0, 0, 0);
    if (!isVR && (moveX !== 0 || moveY !== 0)) {
      this.camera.getWorldDirection(this._forward);
      this._forward.y = 0;
      if (this._forward.lengthSq() > 1e-5) this._forward.normalize();
      else this._forward.set(0, 0, -1);
      this._right.crossVectors(this._forward, THREE.Object3D.DEFAULT_UP).normalize();
      this._move.addScaledVector(this._forward, -moveY * MOVE_SPEED * dt);
      this._move.addScaledVector(this._right, moveX * MOVE_SPEED * dt);
      this.isMoving = true;
    } else if (!isVR) {
      this.isMoving = false;
    }

    if (isVR) {
      this._move.x += this.pawPushX;
      this._move.z += this.pawPushZ;
      this.pawPushX = 0;
      this.pawPushZ = 0;
    }

    // Appliquer aussi la vélocité horizontale (saut / élan / knockback) avec friction nette au sol
    this._move.x += this.velX * dt;
    this._move.z += this.velZ * dt;
    const damp = this.grounded ? Math.min(1, dt * 9.5) : Math.min(1, dt * 1.4);
    this.velX = THREE.MathUtils.lerp(this.velX, 0, damp);
    this.velZ = THREE.MathUtils.lerp(this.velZ, 0, damp);
    if (this.grounded && Math.abs(this.velX) < 0.02) this.velX = 0;
    if (this.grounded && Math.abs(this.velZ) < 0.02) this.velZ = 0;

    const posBefore = this._getWorldXZ();
    const res = this._resolveHorizontal(posBefore.x + this._move.x, posBefore.z + this._move.z, this.feetY);
    this.rig.position.x += res.x - posBefore.x;
    this.rig.position.z += res.z - posBefore.z;

    // Saut avec coyote time & jump buffer (Bouton A / Espace PC)
    if (this.grounded) this.coyoteTimer = 0.12;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    if (this.jumpBuffer > 0) this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);

    if (this.jumpBuffer > 0 && this.coyoteTimer > 0) {
      this.velY = JUMP_VELOCITY;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBuffer = 0;
      this.audio.playJump();
      if (isVR && rightSrc) {
        try { rightSrc.gamepad?.hapticActuators?.[0]?.pulse?.(0.3, 35); } catch { /* ignore */ }
      }
    }

    // Gravité & atterrissage
    const impactVelY = this.velY;
    if (!this.isClimbing) this.velY += GRAVITY * dt;
    this.feetY += this.velY * dt;

    const groundY = this._findGroundY(res.x, res.z, this.feetY);
    if (this.feetY <= groundY) {
      this.feetY = groundY;
      this.velY = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    // Lit rebondissant à l'étage (uniquement à l'atterrissage d'un saut, jamais en boucle infinie !)
    if (this.grounded && impactVelY < -1.8) {
      const feetVec = new THREE.Vector3(res.x, this.feetY, res.z);
      for (const bz of this.worldData.bouncyZones) {
        if (bz.containsPoint(feetVec)) {
          this.applyBounce(7.0);
          break;
        }
      }
    }

    // Appliquer la hauteur de chat dynamique
    if (isVR) {
      if (this.referenceSpaceType === 'local') {
        this.rig.position.y = this.feetY + CAT_EYE_HEIGHT;
      } else {
        const refHead = this.calibratedHeadY ?? 1.55;
        this.rig.position.y = this.feetY + (CAT_EYE_HEIGHT - refHead);
      }
    } else {
      this.rig.position.y = this.feetY;
    }

    this.torsoBody.position.set(res.x, this.feetY + 0.22, res.z);
  }
}
