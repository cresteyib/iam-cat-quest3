import * as THREE from 'three';
import * as CANNON from 'cannon-es';

const CAT_EYE_HEIGHT = 0.45;
const CAT_RADIUS = 0.2;
const CAT_HEAD_CLEARANCE = 0.42;
const STEP_UP_HEIGHT = 0.14;
const JUMP_VELOCITY = 5.6;
const GRAVITY = -12.5;
const MOVE_SPEED = 2.4;
const SNAP_ANGLE = Math.PI / 4; // 45°

/**
 * Contrôleur de joueur "Chat" :
 * - Caméra à hauteur de chat (~0,45 m du sol) dynamique quand on grimpe.
 * - Calibrage automatique VR (local-floor) + clic stick pour recalibrer.
 * - Mapping Quest 3 Touch Plus complet + secours clavier ZQSD/WASD & souris.
 */
export class CatPlayer {
  constructor(renderer, scene, camera, world, staticColliders, counterZone, spawnPos, audio, missionSystem) {
    this.renderer = renderer;
    this.camera = camera;
    this.staticColliders = staticColliders;
    this.counterZone = counterZone;
    this.spawnPos = spawnPos.clone();
    this.audio = audio;
    this.missionSystem = missionSystem;

    this.rig = new THREE.Group();
    this.rig.add(camera);
    this.rig.add(renderer.xr.getController(0));
    this.rig.add(renderer.xr.getController(1));
    this.rig.add(renderer.xr.getControllerGrip(0));
    this.rig.add(renderer.xr.getControllerGrip(1));
    scene.add(this.rig);

    // Corps physique torse (cinématique) pour repousser les objets au sol
    this.torsoBody = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.KINEMATIC,
      shape: new CANNON.Cylinder(0.18, 0.18, 0.36, 8),
    });
    world.addBody(this.torsoBody);

    // État physique du chat
    this.feetY = 0;
    this.velY = 0;
    this.grounded = true;
    this.coyoteTimer = 0;
    this.jumpBuffer = 0;
    this.isMoving = false;

    // État VR
    this.calibratedHeadY = null;
    this.snapReady = true;
    this.prevA = false;
    this.prevMeow = false;
    this.prevStickClick = false;
    this.inputSources = [null, null];

    [0, 1].forEach((idx) => {
      const c = renderer.xr.getController(idx);
      c.addEventListener('connected', (e) => {
        this.inputSources[idx] = e.data;
      });
      c.addEventListener('disconnected', () => {
        this.inputSources[idx] = null;
      });
    });

    // État PC
    this.pcYaw = 0;
    this.pcPitch = -0.05;
    this.keys = new Set();

    // Vecteurs temporaires
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._move = new THREE.Vector3();
    this._headWorld = new THREE.Vector3();

    this.resetPosition();
  }

  resetPosition() {
    this.feetY = 0;
    this.velY = 0;
    this.grounded = true;
    this.coyoteTimer = 0;
    this.jumpBuffer = 0;
    this.pcYaw = 0;
    this.pcPitch = -0.04;
    this.rig.position.set(this.spawnPos.x, 0, this.spawnPos.z);
    this.rig.rotation.set(0, 0, 0);
    if (!this.renderer.xr.isPresenting) {
      this.camera.position.set(0, CAT_EYE_HEIGHT, 0);
      this.camera.rotation.set(this.pcPitch, 0, 0, 'YXZ');
    } else {
      this.calibratedHeadY = null;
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
        try {
          src?.gamepad?.hapticActuators?.[0]?.pulse?.(0.6, 110);
        } catch {
          // ignore
        }
      }
    }
  }

  requestJump() {
    this.jumpBuffer = 0.12;
  }

  addLookDelta(dx, dy) {
    if (this.renderer.xr.isPresenting) return;
    this.pcYaw -= dx * 0.0024;
    this.pcPitch = THREE.MathUtils.clamp(this.pcPitch - dy * 0.0024, -1.25, 1.25);
    this.rig.rotation.y = this.pcYaw;
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.pcPitch, 0, 0);
  }

  _getWorldXZ() {
    if (this.renderer.xr.isPresenting) {
      this.camera.getWorldPosition(this._headWorld);
      return { x: this._headWorld.x, z: this._headWorld.z };
    }
    return { x: this.rig.position.x, z: this.rig.position.z };
  }

  _resolveHorizontalCollision(x, z, feetY) {
    let rx = x;
    let rz = z;
    const minY = feetY + STEP_UP_HEIGHT;
    const maxY = feetY + CAT_HEAD_CLEARANCE;

    for (let i = 0; i < this.staticColliders.length; i++) {
      const box = this.staticColliders[i];
      if (box.maxY <= minY || box.minY >= maxY) continue;

      const closestX = THREE.MathUtils.clamp(rx, box.minX, box.maxX);
      const closestZ = THREE.MathUtils.clamp(rz, box.minZ, box.maxZ);
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < CAT_RADIUS * CAT_RADIUS) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = CAT_RADIUS - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          // À l'intérieur d'un collider : pousser vers la face la plus proche
          const penL = rx - box.minX;
          const penR = box.maxX - rx;
          const penN = rz - box.minZ;
          const penS = box.maxZ - rz;
          const m = Math.min(penL, penR, penN, penS);
          if (m === penL) rx = box.minX - CAT_RADIUS;
          else if (m === penR) rx = box.maxX + CAT_RADIUS;
          else if (m === penN) rz = box.minZ - CAT_RADIUS;
          else rz = box.maxZ + CAT_RADIUS;
        }
      }
    }

    // Garde-fou intérieur des murs de la pièce
    rx = THREE.MathUtils.clamp(rx, -3.78, 3.78);
    rz = THREE.MathUtils.clamp(rz, -3.28, 3.28);
    return { x: rx, z: rz };
  }

  _findGroundY(x, z, feetY) {
    let bestY = 0;
    const probeR = CAT_RADIUS * 0.72;
    for (let i = 0; i < this.staticColliders.length; i++) {
      const box = this.staticColliders[i];
      if (box.name.startsWith('wall-')) continue;
      if (x + probeR > box.minX && x - probeR < box.maxX && z + probeR > box.minZ && z - probeR < box.maxZ) {
        if (box.maxY <= feetY + STEP_UP_HEIGHT + 0.08 && box.maxY > bestY) {
          bestY = box.maxY;
        }
      }
    }
    return bestY;
  }

  _snapTurnAroundHead(angle) {
    this.camera.getWorldPosition(this._headWorld);
    const hx = this._headWorld.x;
    const hz = this._headWorld.z;

    const dx = this.rig.position.x - hx;
    const dz = this.rig.position.z - hz;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    this.rig.position.x = hx + dx * cos - dz * sin;
    this.rig.position.z = hz + dx * sin + dz * cos;
    this.rig.rotation.y += angle;
  }

  update(dt, pcActive) {
    const isVR = this.renderer.xr.isPresenting;
    let moveX = 0;
    let moveY = 0;
    let rightSrc = null;

    if (isVR) {
      // Calibrage hauteur de chat en local-floor (une seule fois ou sur clic stick)
      if (this.calibratedHeadY === null && this.camera.position.y > 0.35) {
        this.calibratedHeadY = THREE.MathUtils.clamp(this.camera.position.y, 0.7, 2.2);
      }

      let leftSrc = null;
      for (const src of this.inputSources) {
        if (!src) continue;
        if (src.handedness === 'left') leftSrc = src;
        if (src.handedness === 'right') rightSrc = src;
      }

      // Stick gauche (axes[2], axes[3]) -> Déplacement fluide
      if (leftSrc?.gamepad?.axes?.length >= 4) {
        const ax = leftSrc.gamepad.axes[2];
        const ay = leftSrc.gamepad.axes[3];
        if (Math.abs(ax) > 0.15) moveX = ax;
        if (Math.abs(ay) > 0.15) moveY = ay;
      }

      // Stick droit (axes[2]) -> Snap Turn 45°
      if (rightSrc?.gamepad?.axes?.length >= 3) {
        const rx = rightSrc.gamepad.axes[2];
        if (this.snapReady && Math.abs(rx) > 0.65) {
          this.snapReady = false;
          this._snapTurnAroundHead(rx > 0 ? -SNAP_ANGLE : SNAP_ANGLE);
        } else if (!this.snapReady && Math.abs(rx) < 0.3) {
          this.snapReady = true;
        }
      }

      // Bouton A (right buttons[4]) -> Saut de chat
      const aPressed = Boolean(rightSrc?.gamepad?.buttons?.[4]?.pressed);
      if (aPressed && !this.prevA) {
        this.requestJump();
      }
      this.prevA = aPressed;

      // Bouton B (right buttons[5]) ou Y (left buttons[5]) -> Miauler + haptique
      const bPressed = Boolean(rightSrc?.gamepad?.buttons?.[5]?.pressed);
      const yPressed = Boolean(leftSrc?.gamepad?.buttons?.[5]?.pressed);
      const meowPressed = bPressed || yPressed;
      if (meowPressed && !this.prevMeow) {
        this.triggerMeow(true);
      }
      this.prevMeow = meowPressed;

      // Clic stick (buttons[3]) -> Recalibrer la hauteur de chat
      const stickClick = Boolean(leftSrc?.gamepad?.buttons?.[3]?.pressed || rightSrc?.gamepad?.buttons?.[3]?.pressed);
      if (stickClick && !this.prevStickClick && this.camera.position.y > 0.35) {
        this.calibratedHeadY = THREE.MathUtils.clamp(this.camera.position.y, 0.7, 2.2);
      }
      this.prevStickClick = stickClick;
    } else if (pcActive) {
      // Clavier PC : e.code fonctionne aussi bien sur ZQSD (AZERTY) que WASD (QWERTY)
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
      const len = Math.hypot(moveX, moveY);
      if (len > 1) {
        moveX /= len;
        moveY /= len;
      }
    }

    // Déplacement orienté selon le regard
    this._move.set(0, 0, 0);
    if (moveX !== 0 || moveY !== 0) {
      this.camera.getWorldDirection(this._forward);
      this._forward.y = 0;
      if (this._forward.lengthSq() > 1e-5) {
        this._forward.normalize();
      } else {
        this._forward.set(0, 0, -1);
      }
      this._right.crossVectors(this._forward, THREE.Object3D.DEFAULT_UP).normalize();
      this._move.addScaledVector(this._forward, -moveY * MOVE_SPEED * dt);
      this._move.addScaledVector(this._right, moveX * MOVE_SPEED * dt);
      this.isMoving = true;
    } else {
      this.isMoving = false;
    }

    // Résolution des collisions horizontales
    const posBefore = this._getWorldXZ();
    const resolved = this._resolveHorizontalCollision(posBefore.x + this._move.x, posBefore.z + this._move.z, this.feetY);
    this.rig.position.x += resolved.x - posBefore.x;
    this.rig.position.z += resolved.z - posBefore.z;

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
        try {
          rightSrc.gamepad?.hapticActuators?.[0]?.pulse?.(0.3, 35);
        } catch {
          // ignore
        }
      }
    }

    // Physique verticale & atterrissage sur les meubles
    this.velY += GRAVITY * dt;
    this.feetY += this.velY * dt;

    const groundY = this._findGroundY(resolved.x, resolved.z, this.feetY);
    if (this.feetY <= groundY) {
      this.feetY = groundY;
      this.velY = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    // Appliquer la hauteur de chat dynamique au rig
    if (isVR) {
      const refHead = this.calibratedHeadY ?? 1.55;
      this.rig.position.y = this.feetY + (CAT_EYE_HEIGHT - refHead);
    } else {
      this.rig.position.y = this.feetY;
    }

    // Sync du torse physique pour repousser les objets au sol
    this.torsoBody.position.set(resolved.x, this.feetY + 0.22, resolved.z);

    // Mission 4 : grimper sur le comptoir de cuisine
    if (this.counterZone.contains(resolved.x, this.feetY, resolved.z)) {
      this.missionSystem.recordCounterClimbed();
    }
  }
}
