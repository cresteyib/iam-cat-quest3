import * as THREE from 'three';

/**
 * Tableau de missions diégétique (CanvasTexture dynamique) + compteur de chaos.
 */
export class MissionSystem {
  constructor(onChange = null) {
    this.onChange = onChange;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 768;
    this.ctx = this.canvas.getContext('2d');

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    this.boardMesh = null;
    this.reset(false);
  }

  reset(notify = true) {
    this.chaos = 0;
    this.missions = {
      vases: { label: 'Casser 3 vases', count: 0, target: 3, done: false },
      remote: { label: 'Faire tomber la télécommande', done: false },
      scratch: { label: 'Griffer le canapé 5 fois', count: 0, target: 5, done: false },
      counter: { label: 'Grimper sur le comptoir de cuisine', done: false },
      fish: { label: 'Voler et jeter le poisson par terre', done: false },
    };
    this._redraw();
    if (notify && this.onChange) {
      this.onChange({ type: 'reset', state: this.getState() });
    }
  }

  createBoardMesh() {
    const group = new THREE.Group();

    // Cadre en bois chaleureux
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x6b4226,
      roughness: 0.78,
      metalness: 0.05,
    });
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.88, 1.44, 0.055), frameMat);
    back.castShadow = false;
    back.receiveShadow = true;
    group.add(back);

    // Surface ardoise dynamique
    const faceMat = new THREE.MeshStandardMaterial({
      map: this.texture,
      roughness: 0.65,
      metalness: 0.02,
    });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.3), faceMat);
    face.position.z = 0.029;
    group.add(face);

    // Petite corniche en bois en bas (façon tableau d'école)
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.045, 0.1), frameMat);
    ledge.position.set(0, -0.71, 0.04);
    group.add(ledge);

    this.boardMesh = group;
    return group;
  }

  getState() {
    const list = Object.values(this.missions);
    const completed = list.filter((m) => m.done).length;
    return {
      chaos: this.chaos,
      completed,
      total: list.length,
      allDone: completed === list.length,
      missions: this.missions,
    };
  }

  _emit(type, message = '') {
    this._redraw();
    if (this.onChange) {
      this.onChange({ type, message, state: this.getState() });
    }
  }

  addChaos(points) {
    if (points <= 0) return;
    this.chaos += points;
    this._emit('chaos');
  }

  recordVaseBroken() {
    const m = this.missions.vases;
    this.chaos += 100;
    let newlyDone = false;
    if (!m.done) {
      m.count = Math.min(m.target, m.count + 1);
      if (m.count >= m.target) {
        m.done = true;
        this.chaos += 150;
        newlyDone = true;
      }
    }
    this._emit(newlyDone ? 'mission' : 'progress', newlyDone ? 'Mission réussie : 3 vases cassés !' : 'Vase cassé ! +100');
  }

  recordRemoteDropped() {
    const m = this.missions.remote;
    if (m.done) return;
    m.done = true;
    this.chaos += 150;
    this._emit('mission', 'Mission réussie : télécommande au sol !');
  }

  recordSofaScratch() {
    const m = this.missions.scratch;
    this.chaos += 25;
    let newlyDone = false;
    if (!m.done) {
      m.count = Math.min(m.target, m.count + 1);
      if (m.count >= m.target) {
        m.done = true;
        this.chaos += 150;
        newlyDone = true;
      }
    }
    this._emit(newlyDone ? 'mission' : 'progress', newlyDone ? 'Mission réussie : canapé griffé !' : 'Griffure ! +25');
  }

  recordCounterClimbed() {
    const m = this.missions.counter;
    if (m.done) return;
    m.done = true;
    this.chaos += 150;
    this._emit('mission', 'Mission réussie : sur le comptoir !');
  }

  recordFishDropped() {
    const m = this.missions.fish;
    if (m.done) return;
    m.done = true;
    this.chaos += 150;
    this._emit('mission', 'Mission réussie : poisson volé !');
  }

  _redraw() {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const state = this.getState();

    // Fond ardoise verte vintage très lisible
    ctx.fillStyle = '#1f362d';
    ctx.fillRect(0, 0, W, H);

    // Bordure intérieure craie
    ctx.strokeStyle = 'rgba(255, 245, 224, 0.25)';
    ctx.lineWidth = 8;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    // En-tête
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 42px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MISSIONS DE CHAOS — MAISON DE MAMIE', W / 2, 92);

    // Bandeau compteur de Chaos
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    this._roundRect(ctx, 110, 126, W - 220, 88, 22);
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffe5b4';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(`SCORE DE CHAOS :`, 155, 182);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ff9f1c';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText(`${state.chaos}`, 865, 188);

    // Liste des 5 objectifs
    const items = [
      this.missions.vases,
      this.missions.remote,
      this.missions.scratch,
      this.missions.counter,
      this.missions.fish,
    ];

    let y = 278;
    for (let i = 0; i < items.length; i++) {
      const m = items[i];
      // Case à cocher
      ctx.fillStyle = m.done ? '#43d168' : 'rgba(255, 255, 255, 0.08)';
      ctx.strokeStyle = m.done ? '#a7ffbd' : '#f4e3c1';
      ctx.lineWidth = 5;
      this._roundRect(ctx, 76, y - 40, 56, 56, 12);
      ctx.fill();
      ctx.stroke();

      if (m.done) {
        ctx.strokeStyle = '#122918';
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(89, y - 12);
        ctx.lineTo(101, y + 2);
        ctx.lineTo(121, y - 26);
        ctx.stroke();
      }

      // Texte mission
      ctx.textAlign = 'left';
      ctx.font = m.done ? 'bold 36px system-ui, sans-serif' : '600 36px system-ui, sans-serif';
      ctx.fillStyle = m.done ? '#98f5b0' : '#fff7e6';
      ctx.fillText(`${i + 1}. ${m.label}`, 160, y);

      // Trait barré si terminée
      if (m.done) {
        const w = ctx.measureText(`${i + 1}. ${m.label}`).width;
        ctx.strokeStyle = 'rgba(152, 245, 176, 0.72)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(160, y - 12);
        ctx.lineTo(160 + w, y - 12);
        ctx.stroke();
      } else if (typeof m.target === 'number') {
        // Compteur progression (ex. 1/3)
        ctx.textAlign = 'right';
        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold 36px system-ui, sans-serif';
        ctx.fillText(`${m.count}/${m.target}`, W - 78, y);
      }

      y += 84;
    }

    // Pied de tableau
    ctx.textAlign = 'center';
    if (state.allDone) {
      ctx.fillStyle = '#5be07c';
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.fillText('CHAOS TOTAL ! BRAVO MINOU !', W / 2, H - 50);
    } else {
      ctx.fillStyle = 'rgba(255, 241, 214, 0.78)';
      ctx.font = '600 28px system-ui, sans-serif';
      ctx.fillText(`Progression : ${state.completed} / ${state.total} missions accomplies`, W / 2, H - 52);
    }

    this.texture.needsUpdate = true;
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
