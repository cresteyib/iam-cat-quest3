import * as THREE from 'three';

/**
 * Tableau de missions diégétique (12 bêtises multi-zones) + compteur de Chaos.
 */
export class MissionSystem {
  constructor(onChange = null) {
    this.onChange = onChange;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 1024;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    this.boardMesh = null;
    this.reset(false);
  }

  reset(notify = true) {
    this.chaos = 0;
    this.tvFlags = { zapped: false, vol: false };
    this.butcherFlags = { slapped: false, steak: false };
    this.missions = {
      dentures: { label: 'Voler le dentier de Mamie', done: false },
      tackleGranny: { label: 'Sauter sur Mamie pour la faire tomber', done: false },
      grannyDong: { label: 'Énerver Mamie (casserole DOOOONGGG)', done: false },
      tv: { label: 'Boutons TV : zapper et changer le volume', done: false },
      highDrops: { label: 'Faire tomber 5 objets de hauteur', count: 0, target: 5, done: false },
      stoveCook: { label: 'Plaque : cramer un objet ou cuire un steak', done: false },
      breakGlass: { label: 'Casser 10 objets en verre/céramique', count: 0, target: 10, done: false },
      pcType: { label: "Marcher sur le clavier du PC à l'étage", done: false },
      paintCans: { label: 'Éclater 2 pots de peinture au garage', count: 0, target: 2, done: false },
      garageTool: { label: 'Utiliser la soufflette ou la meuleuse', done: false },
      gnome: { label: 'Casser un nain de jardin dehors', done: false },
      butcherHam: { label: 'Claquer un boucher au jambon + voler steak', done: false },
    };
    this._redraw();
    if (notify && this.onChange) this.onChange({ type: 'reset', message: 'Quartier réinitialisé !', state: this.getState() });
  }

  createBoardMesh() {
    const group = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.78 });
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.85, 0.06), frameMat);
    back.receiveShadow = true;
    group.add(back);

    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(2.14, 1.7),
      new THREE.MeshStandardMaterial({ map: this.texture, roughness: 0.62 })
    );
    face.position.z = 0.032;
    group.add(face);

    const ledge = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.05, 0.1), frameMat);
    ledge.position.set(0, -0.9, 0.04);
    group.add(ledge);

    this.boardMesh = group;
    return group;
  }

  getState() {
    const list = Object.values(this.missions);
    const completed = list.filter((m) => m.done).length;
    const next = list.find((m) => !m.done);
    return {
      chaos: this.chaos,
      completed,
      total: list.length,
      allDone: completed === list.length,
      nextLabel: next ? next.label : 'CHAOS TOTAL ! BRAVO !',
      missions: this.missions,
    };
  }

  _emit(type, message = '') {
    this._redraw();
    if (this.onChange) this.onChange({ type, message, state: this.getState() });
  }

  addChaos(points) {
    if (points <= 0) return;
    this.chaos += points;
    this._emit('chaos');
  }

  _completeOnce(key, msg, bonus = 150) {
    const m = this.missions[key];
    if (!m || m.done) return false;
    m.done = true;
    this.chaos += bonus;
    this._emit('mission', `Mission réussie : ${msg}`);
    return true;
  }

  _increment(key, msgUnit, msgDone, points = 80) {
    const m = this.missions[key];
    if (!m) return;
    this.chaos += points;
    let newlyDone = false;
    if (!m.done) {
      m.count = Math.min(m.target, m.count + 1);
      if (m.count >= m.target) {
        m.done = true;
        this.chaos += 150;
        newlyDone = true;
      }
    }
    this._emit(newlyDone ? 'mission' : 'progress', newlyDone ? msgDone : `${msgUnit} (+${points})`);
  }

  recordDenturesStolen() { return this._completeOnce('dentures', 'Dentier volé !'); }
  recordTackleGranny() { return this._completeOnce('tackleGranny', 'Mamie plaquée au sol !'); }
  recordGrannyDong() { return this._completeOnce('grannyDong', 'DOOOONGGG de casserole !'); }
  recordStoveCook() { return this._completeOnce('stoveCook', 'Cuisine explosive !'); }
  recordPcType() { return this._completeOnce('pcType', 'Piratage félin du PC !'); }
  recordGarageTool() { return this._completeOnce('garageTool', 'Bricolage chaotique !'); }
  recordGnomeBroken() { return this._completeOnce('gnome', 'Nain de jardin cassé !'); }

  recordTvAction(kind) {
    if (kind === 'ch') this.tvFlags.zapped = true;
    if (kind === 'vol') this.tvFlags.vol = true;
    this.chaos += 20;
    if (this.tvFlags.zapped && this.tvFlags.vol) {
      this._completeOnce('tv', 'Zapping & volume TV !');
    } else {
      this._emit('progress', kind === 'ch' ? 'Chaîne TV changée !' : 'Volume TV changé !');
    }
  }

  recordHighDrop() {
    this._increment('highDrops', 'Objet lâché de hauteur !', '5 objets lâchés de hauteur !', 45);
  }

  recordGlassBroken() {
    this._increment('breakGlass', 'Objet cassé !', '10 objets cassés !', 85);
  }

  recordPaintCanBurst() {
    this._increment('paintCans', 'Pot de peinture éclaté !', '2 pots de peinture éclatés !', 110);
  }

  recordButcherHamSlap() {
    this.butcherFlags.slapped = true;
    this.chaos += 120;
    if (this.butcherFlags.slapped && this.butcherFlags.steak) {
      this._completeOnce('butcherHam', 'Claque au jambon + steak volé !');
    } else {
      this._emit('progress', 'CLAQUE DE JAMBON ! Maintenant vole un steak !');
    }
  }

  recordSteakStolen() {
    this.butcherFlags.steak = true;
    this.chaos += 90;
    if (this.butcherFlags.slapped && this.butcherFlags.steak) {
      this._completeOnce('butcherHam', 'Claque au jambon + steak volé !');
    } else {
      this._emit('progress', 'Steak haché volé ! Claque un boucher au jambon !');
    }
  }

  _redraw() {
    const ctx = this.ctx;
    const W = 1024;
    const H = 1024;
    const state = this.getState();

    ctx.fillStyle = '#1e352c';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,245,224,0.24)';
    ctx.lineWidth = 8;
    ctx.strokeRect(20, 20, W - 40, H - 40);

    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('12 BÊTISES — QUARTIER DE MAMIE', W / 2, 74);

    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(80, 96, W - 160, 68);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffe5b4';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('SCORE DE CHAOS :', 110, 140);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ff9f1c';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(`${state.chaos}`, W - 110, 145);

    const items = Object.values(this.missions);
    let y = 216;
    for (let i = 0; i < items.length; i++) {
      const m = items[i];
      ctx.fillStyle = m.done ? '#43d168' : 'rgba(255,255,255,0.08)';
      ctx.strokeStyle = m.done ? '#a7ffbd' : '#f4e3c1';
      ctx.lineWidth = 4;
      ctx.fillRect(46, y - 28, 38, 38);
      ctx.strokeRect(46, y - 28, 38, 38);

      if (m.done) {
        ctx.strokeStyle = '#0f2415';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(54, y - 9);
        ctx.lineTo(63, y + 2);
        ctx.lineTo(76, y - 19);
        ctx.stroke();
      }

      ctx.textAlign = 'left';
      ctx.font = m.done ? 'bold 28px system-ui, sans-serif' : '600 28px system-ui, sans-serif';
      ctx.fillStyle = m.done ? '#98f5b0' : '#fff7e6';
      const label = `${i + 1}. ${m.label}`;
      ctx.fillText(label, 102, y + 1);

      if (m.done) {
        const tw = ctx.measureText(label).width;
        ctx.strokeStyle = 'rgba(152,245,176,0.7)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(102, y - 8);
        ctx.lineTo(102 + tw, y - 8);
        ctx.stroke();
      } else if (typeof m.target === 'number') {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold 28px system-ui, sans-serif';
        ctx.fillText(`${m.count}/${m.target}`, W - 48, y + 1);
      }

      y += 62;
    }

    ctx.textAlign = 'center';
    if (state.allDone) {
      ctx.fillStyle = '#5be07c';
      ctx.font = 'bold 40px system-ui, sans-serif';
      ctx.fillText('CHAOS TOTAL ! ROI DU QUARTIER !', W / 2, H - 34);
    } else {
      ctx.fillStyle = 'rgba(255,241,214,0.8)';
      ctx.font = '600 26px system-ui, sans-serif';
      ctx.fillText(`Progression : ${state.completed} / ${state.total} missions`, W / 2, H - 36);
    }

    this.texture.needsUpdate = true;
  }
}
