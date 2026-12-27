import * as THREE from 'three';

/**
 * Mini-menu poignet discret attaché à la patte gauche en VR.
 * Permet de suivre les 12 missions, réinitialiser la pièce ou se téléporter.
 */
export class WristMenu {
  constructor(leftPawMesh, missionSystem, onReset, onTeleport) {
    this.missionSystem = missionSystem;
    this.onReset = onReset;
    this.onTeleport = onTeleport;
    this.zones = ['salon', 'etage', 'garage', 'jardin', 'boucherie'];
    this.zoneIdx = 0;
    this.lastTap = 0;

    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 320;
    this.ctx = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;

    this.group = new THREE.Group();
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(0.175, 0.115, 0.012),
      new THREE.MeshStandardMaterial({ color: 0x261c15, roughness: 0.7 })
    );
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(0.165, 0.105),
      new THREE.MeshBasicMaterial({ map: this.tex })
    );
    face.position.z = 0.007;
    this.group.add(back, face);
    this.group.position.set(0, 0.068, 0.1);
    this.group.rotation.set(-0.85, 0, 0);
    this.group.visible = false;
    leftPawMesh.add(this.group);

    this.btnResetPos = new THREE.Vector3(-0.052, -0.028, 0.01);
    this.btnSalonPos = new THREE.Vector3(0, -0.028, 0.01);
    this.btnNextPos = new THREE.Vector3(0.052, -0.028, 0.01);
    this._tmp = new THREE.Vector3();

    this.refresh();
  }

  setVisible(v) {
    this.group.visible = v;
  }

  refresh() {
    const st = this.missionSystem.getState();
    const ctx = this.ctx;
    ctx.fillStyle = '#1b2b24';
    ctx.fillRect(0, 0, 512, 320);
    ctx.strokeStyle = '#f39c12';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 504, 312);

    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`CHAOS : ${st.chaos}`, 24, 48);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#5be07c';
    ctx.fillText(`${st.completed}/${st.total}`, 488, 48);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff5e6';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('Prochaine bêtise :', 24, 96);
    ctx.fillStyle = '#ffdf9e';
    ctx.font = '600 20px sans-serif';
    const next = st.nextLabel.slice(0, 38);
    ctx.fillText(next, 24, 128);

    // 3 zones tactiles
    const btns = [
      { x: 24, w: 144, label: 'RESET', col: '#c1121f' },
      { x: 184, w: 144, label: 'SALON', col: '#2a9d8f' },
      { x: 344, w: 144, label: 'SUIV. »', col: '#e67e22' },
    ];
    for (const b of btns) {
      ctx.fillStyle = b.col;
      ctx.fillRect(b.x, 196, b.w, 86);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.label, b.x + b.w / 2, 248);
    }
    this.tex.needsUpdate = true;
  }

  checkTap(rightPawWorldPos) {
    if (!this.group.visible) return false;
    const now = performance.now();
    if (now - this.lastTap < 650) return false;

    const rPos = this.group.localToWorld(this._tmp.copy(this.btnResetPos));
    if (rightPawWorldPos.distanceTo(rPos) < 0.055) {
      this.lastTap = now;
      this.onReset?.();
      return true;
    }
    const sPos = this.group.localToWorld(this._tmp.copy(this.btnSalonPos));
    if (rightPawWorldPos.distanceTo(sPos) < 0.055) {
      this.lastTap = now;
      this.zoneIdx = 0;
      this.onTeleport?.('salon');
      return true;
    }
    const nPos = this.group.localToWorld(this._tmp.copy(this.btnNextPos));
    if (rightPawWorldPos.distanceTo(nPos) < 0.055) {
      this.lastTap = now;
      this.zoneIdx = (this.zoneIdx + 1) % this.zones.length;
      this.onTeleport?.(this.zones[this.zoneIdx]);
      return true;
    }
    return false;
  }
}
