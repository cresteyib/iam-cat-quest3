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
   * Appelé depuis PawSystem pour la locomotion Gorilla (balancement bras + escalade Grip).
   */
  applyVRHandLocomotion(pawStates, dt) {
    if (!this.renderer.xr.isPresenting) return;
    this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);

    let climbDeltaY = 0;
    let climbMoveX = 0;
    let climbMoveZ = 0;
    let climbingNow = false;
    let downSpeedSum = 0;

    for (const hand of ['left', 'right']) {
      const ps = pawStates[hand];
      const worldPos = ps.worldPos;
      const isNearClimb = this._isNearClimbableSurface(worldPos.x, this.feetY, worldPos.z, 0.34);

      // Escalade libre avec Grip (quand la patte ne tient pas d'objet)
      if (ps.gripPressed && !ps.heldObj && isNearClimb) {
        climbingNow = true;
        if (this.climbAnchor[hand]) {
          climbDeltaY += (this.climbAnchor[hand].y - worldPos.y) * 1.15;
          climbMoveX += (this.climbAnchor[hand].x - worldPos.x) * 0.9;
          climbMoveZ += (this.climbAnchor[hand].z - worldPos.z) * 0.9;
        }
        this.climbAnchor[hand] = worldPos.clone();
      } else {
        this.climbAnchor[hand] = null;
      }

      // Locomotion aux bras (balancement alterné / poussée Gorilla)
      if (this.prevHandY[hand] !== null) {
        const dy = worldPos.y - this.prevHandY[hand];
        if (dy < 0) downSpeedSum += -dy / Math.max(dt, 0.008);
      }
      this.prevHandY[hand] = worldPos.y;

      // Poussée vers l'arrière en bas -> avancer dans la direction du regard
      const swingSpeed = ps.currentVel.length();
      if (!climbingNow && this.grounded && swingSpeed > 0.85 && worldPos.y < this.feetY + 0.72) {
        this.camera.getWorldDirection(this._forward);
        this._forward.y = 0;
        if (this._forward.lengthSq() > 1e-4) this._forward.normalize();
        const push = Math.min(0.95, swingSpeed * 0.36);
        this.rig.position.x += this._forward.x * push * dt * 2.2;
        this.rig.position.z += this._forward.z * push * dt * 2.2;
      }
    }

    if (climbingNow) {
      this.isClimbing = true;
      this.velY = 0;
      this.feetY = Math.max(0, this.feetY + climbDeltaY);
      this.rig.position.x += climbMoveX;
      this.rig.position.z += climbMoveZ;
      this.grounded = false;
    } else {
      this.isClimbing = false;
      // Saut d'impulsion avec les 2 mains vers le bas
      if (this.grounded && this.jumpCooldown <= 0 && downSpeedSum > 2.9) {
        this.jumpCooldown = 0.45;
        this.velY = JUMP_VELOCITY * 0.95;
        this.camera.getWorldDirection(this._forward);
        this._forward.y = 0;
        if (this._forward.lengthSq() > 1e-4) this._forward.normalize();
        this.velX += this._forward.x * 2.1;
        this.velZ += this._forward.z * 2.1;
        this.grounded = false;
        this.audio.playJump();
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

      if (leftSrc?.gamepad?.axes?.length >= 4) {
        if (Math.abs(leftSrc.gamepad.axes[2]) > 0.15) moveX = leftSrc.gamepad.axes[2];
        if (Math.abs(leftSrc.gamepad.axes[3]) > 0.15) moveY = leftSrc.gamepad.axes[3];
      }
      if (rightSrc?.gamepad?.axes?.length >= 3) {
        const rx = rightSrc.gamepad.axes[2];
        if (this.snapReady && Math.abs(rx) > 0.65) {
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

    // Déplacement fluide orienté selon le regard
    this._move.set(0, 0, 0);
    if (moveX !== 0 || moveY !== 0) {
      this.camera.getWorldDirection(this._forward);
      this._forward.y = 0;
      if (this._forward.lengthSq() > 1e-5) this._forward.normalize();
      else this._forward.set(0, 0, -1);
      this._right.crossVectors(this._forward, THREE.Object3D.DEFAULT_UP).normalize();
      this._move.addScaledVector(this._forward, -moveY * MOVE_SPEED * dt);
      this._move.addScaledVector(this._right, moveX * MOVE_SPEED * dt);
      this.isMoving = true;
    } else {
      this.isMoving = false;
    }

    // Appliquer aussi la vélocité horizontale (saut impulsion / knockback)
    this._move.x += this.velX * dt;
    this._move.z += this.velZ * dt;
    this.velX = THREE.MathUtils.lerp(this.velX, 0, Math.min(1, dt * 4.5));
    this.velZ = THREE.MathUtils.lerp(this.velZ, 0, Math.min(1, dt * 4.5));

    const posBefore = this._getWorldXZ();
    const res = this._resolveHorizontal(posBefore.x + this._move.x, posBefore.z + this._move.z, this.feetY);
    this.rig.position.x += res.x - posBefore.x;
    this.rig.position.z += res.z - posBefore.z;

    // Saut avec coyote time & jump buffer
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

    // Lit rebondissant à l'étage
    const feetVec = new THREE.Vector3(res.x, this.feetY, res.z);
    for (const bz of this.worldData.bouncyZones) {
      if (this.grounded && bz.containsPoint(feetVec)) {
        this.applyBounce(7.2);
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
