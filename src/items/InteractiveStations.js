import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createSignTexture } from '../core/textures.js';

/**
 * Stations interactives multi-pièces avec vrais boutons 3D pressables à la patte ou au clic PC :
 * - Télévision (6 boutons 3D + CanvasTexture animée + audio adaptatif)
 * - Plaque de cuisson 4 feux (cuisson steak/poisson + flammes/fumée papier/livre)
 * - Grille-pain (tartine qui saute après 3 s), Robinets cuisine/salle de bain, Chasse d'eau WC
 * - PC de l'étage (clavier qui tape du charabia sur l'écran), Commode à tiroirs, Réveil
 * - Meuleuse fixe + Interrupteur néon garage
 * - Balance de comptoir boucherie (affiche poids + ding)
 * - Bouton 3D Reset room
 */
export class InteractiveStations {
  constructor(scene, worldRefs, objectManager, audio, missionSystem, particles, onResetRoom, onAnger) {
    this.scene = scene;
    this.refs = worldRefs;
    this.objectManager = objectManager;
    this.audio = audio;
    this.missionSystem = missionSystem;
    this.particles = particles;
    this.onResetRoom = onResetRoom;
    this.onAnger = onAnger;

    this.buttons = []; // { id, label, pos, radius, mesh, onPress, cooldown }
    this.lastPressMap = new Map();

    this._initResetButton();
    this._initTV();
    this._initStove();
    this._initToasterAndFaucets();
    this._initUpstairsStations();
    this._initGarageStations();
    this._initButcherScale();
  }

  _addButton(id, label, pos, radius, color, size = [0.06, 0.04, 0.04], onPress) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(size[0], size[1], size[2]),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.18, roughness: 0.35 })
    );
    mesh.position.copy(pos);
    this.scene.add(mesh);
    const btn = { id, label, pos: pos.clone(), radius, mesh, onPress, anim: 0, basePos: pos.clone() };
    this.buttons.push(btn);
    return btn;
  }

  pressButton(btn) {
    const now = performance.now();
    if (now - (this.lastPressMap.get(btn.id) || 0) < 320) return false;
    this.lastPressMap.set(btn.id, now);
    btn.anim = 1.0;
    this.audio.playButtonClick();
    btn.onPress();
    return true;
  }

  checkPawTouch(worldPos) {
    for (const btn of this.buttons) {
      if (worldPos.distanceTo(btn.pos) < btn.radius) {
        this.pressButton(btn);
        return btn;
      }
    }
    return null;
  }

  findLookedButton(camPos, camDir, maxDist = 2.1) {
    let best = null;
    let bestScore = Infinity;
    const to = new THREE.Vector3();
    for (const btn of this.buttons) {
      to.copy(btn.pos).sub(camPos);
      const dist = to.length();
      if (dist > maxDist) continue;
      const dot = to.divideScalar(Math.max(dist, 0.001)).dot(camDir);
      if (dot < 0.94) continue;
      const score = dist / dot;
      if (score < bestScore) {
        bestScore = score;
        best = btn;
      }
    }
    return best;
  }

  // -------------------- RESET BUTTON --------------------
  _initResetButton() {
    const a = this.refs.resetBtnAnchor;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.125, 0.065, 16),
      new THREE.MeshStandardMaterial({ color: 0xe63946, emissive: 0x5c0f16, emissiveIntensity: 0.35, roughness: 0.25 })
    );
    cap.position.copy(a);
    this.scene.add(cap);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.18),
      new THREE.MeshStandardMaterial({ map: createSignTexture('RÉINITIALISER\nLA PIÈCE') })
    );
    sign.position.set(a.x, a.y + 0.21, a.z - 0.13);
    sign.rotation.x = 0.2;
    this.scene.add(sign);

    this.buttons.push({
      id: 'reset', label: 'Réinitialiser la pièce', pos: a.clone(), basePos: a.clone(),
      radius: 0.22, mesh: cap, anim: 0,
      onPress: () => this.onResetRoom?.(),
    });
  }

  // -------------------- TELEVISION --------------------
  _initTV() {
    const a = this.refs.tvAnchor;
    this.tvCanvas = document.createElement('canvas');
    this.tvCanvas.width = 512;
    this.tvCanvas.height = 300;
    this.tvCtx = this.tvCanvas.getContext('2d');
    this.tvTex = new THREE.CanvasTexture(this.tvCanvas);
    this.tvTex.colorSpace = THREE.SRGBColorSpace;

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.16, 0.64),
      new THREE.MeshBasicMaterial({ map: this.tvTex })
    );
    screen.position.set(a.x, a.y + 0.01, a.z - 0.004);
    this.scene.add(screen);

    this.tvState = { on: true, ch: 1, vol: 0.6, osdTimer: 0 };
    this.tvChannels = ['INFOS DU SOIR', 'DOCU CHATS', 'ÉMISSION CUISINE', 'STATIQUE'];

    // 6 vrais boutons 3D pressables sur la TV
    const defs = [
      { id: 'tv-pwr', lbl: 'TV Power', col: 0xe63946, fn: () => { this.tvState.on = !this.tvState.on; this.onAnger?.(10, a); } },
      { id: 'tv-ch+', lbl: 'TV Ch+', col: 0x4cc9f0, fn: () => this.zapTv(1) },
      { id: 'tv-ch-', lbl: 'TV Ch-', col: 0x4895ef, fn: () => this.zapTv(-1) },
      { id: 'tv-vol+', lbl: 'TV Vol+', col: 0x52b788, fn: () => this.volTv(0.2) },
      { id: 'tv-vol-', lbl: 'TV Vol-', col: 0x40916c, fn: () => this.volTv(-0.2) },
      { id: 'tv-src', lbl: 'TV Source', col: 0xffbe0b, fn: () => this.zapTv(1) },
    ];
    defs.forEach((d, i) => {
      const bx = a.x - 0.35 + i * 0.14;
      this._addButton(d.id, d.lbl, new THREE.Vector3(bx, a.y - 0.36, a.z + 0.015), 0.085, d.col, [0.075, 0.045, 0.045], d.fn);
    });
    this._drawTV(0);
  }

  zapTv(dir) {
    this.tvState.on = true;
    this.tvState.ch = (this.tvState.ch + dir + this.tvChannels.length) % this.tvChannels.length;
    this.tvState.osdTimer = 2.0;
    this.missionSystem.recordTvAction('ch');
    this.onAnger?.(8, this.refs.tvAnchor);
  }

  volTv(delta) {
    this.tvState.on = true;
    this.tvState.vol = THREE.MathUtils.clamp(this.tvState.vol + delta, 0, 1);
    this.tvState.osdTimer = 2.0;
    this.missionSystem.recordTvAction('vol');
    this.onAnger?.(6, this.refs.tvAnchor);
  }

  _drawTV(t) {
    const ctx = this.tvCtx;
    const W = 512, H = 300;
    if (!this.tvState.on) {
      ctx.fillStyle = '#090b0d';
      ctx.fillRect(0, 0, W, H);
      this.tvTex.needsUpdate = true;
      return;
    }

    if (this.tvState.ch === 0) {
      // Infos
      ctx.fillStyle = '#14213d'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#e63946'; ctx.fillRect(0, H - 56, W, 56);
      ctx.fillStyle = '#ffd166'; ctx.font = 'bold 28px sans-serif'; ctx.fillText('FLASH INFOS : UN CHAT SEME LA PANIQUE', 24 + Math.sin(t * 2) * 18, H - 20);
      ctx.fillStyle = '#a8dadc'; ctx.beginPath(); ctx.arc(256, 128, 52, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 34px sans-serif'; ctx.fillText('JT 20H', 198, 140);
    } else if (this.tvState.ch === 1) {
      // Documentaire chats
      ctx.fillStyle = '#2d6a4f'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#f39c12';
      const cx = 256 + Math.sin(t * 2.2) * 85;
      ctx.beginPath(); ctx.ellipse(cx, 165, 65, 42, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 48, 130, 28, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 30px sans-serif'; ctx.fillText('PLANÈTE CHATS 🐱', 120, 56);
    } else if (this.tvState.ch === 2) {
      // Émission cuisine
      ctx.fillStyle = '#f4a261'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#6b4226'; ctx.fillRect(0, 190, W, 110);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(256, 175 + Math.sin(t * 6) * 8, 45, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#264653'; ctx.font = 'bold 32px sans-serif'; ctx.fillText('TOP CUISINE : STEAK !', 90, 62);
    } else {
      // Neige statique
      for (let i = 0; i < 420; i++) {
        const g = Math.floor(Math.random() * 255);
        ctx.fillStyle = `rgb(${g},${g},${g})`;
        ctx.fillRect((i * 73) % W, (i * 41 + Math.floor(t * 60)) % H, 22, 14);
      }
      ctx.fillStyle = '#ffbe0b'; ctx.font = 'bold 34px sans-serif'; ctx.fillText('AUCUN SIGNAL', 135, 160);
    }

    if (this.tvState.osdTimer > 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(28, 22, 270, 68);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 20px sans-serif';
      ctx.fillText(`CH ${this.tvState.ch + 1} • ${this.tvChannels[this.tvState.ch]}`, 42, 48);
      ctx.fillStyle = '#5be07c';
      ctx.fillRect(42, 60, 220 * this.tvState.vol, 16);
    }
    this.tvTex.needsUpdate = true;
  }

  // -------------------- 4-BURNER STOVE --------------------
  _initStove() {
    const a = this.refs.stoveAnchor;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.02, 0.72), new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.35 }));
    plate.position.set(a.x, a.y, a.z);
    this.scene.add(plate);

    this.burners = [];
    const offsets = [[-0.16, -0.18], [0.16, -0.18], [-0.16, 0.18], [0.16, 0.18]];
    offsets.forEach(([ox, oz], i) => {
      const mat = new THREE.MeshStandardMaterial({ color: 0x3b4048, emissive: 0xff3b00, emissiveIntensity: 0, roughness: 0.45 });
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.014, 12), mat);
      ring.position.set(a.x + ox, a.y + 0.014, a.z + oz);
      this.scene.add(ring);
      const b = { on: false, mat, pos: ring.position.clone() };
      this.burners.push(b);

      // Bouton poussoir devant la plaque
      this._addButton(`burner-${i}`, `Feu ${i + 1}`, new THREE.Vector3(a.x - 0.38, a.y - 0.01, a.z - 0.24 + i * 0.16), 0.08, 0xe76f51, [0.045, 0.045, 0.055], () => {
        b.on = !b.on;
        b.mat.emissiveIntensity = b.on ? 1.8 : 0;
        this.onAnger?.(12, b.pos);
      });
    });
  }

  // -------------------- TOASTER & FAUCETS --------------------
  _initToasterAndFaucets() {
    // Grille-pain
    const ta = this.refs.toasterAnchor;
    const toaster = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.17, 0.16), new THREE.MeshStandardMaterial({ color: 0xc8d0d8, metalness: 0.85, roughness: 0.2 }));
    toaster.position.set(ta.x, ta.y + 0.085, ta.z);
    this.scene.add(toaster);
    this.toastSlice = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 0.025), new THREE.MeshStandardMaterial({ color: 0xd9a05b }));
    this.toastSlice.position.set(ta.x, ta.y + 0.11, ta.z);
    this.scene.add(this.toastSlice);
    this.toastTimer = 0;
    this.toastPopped = 0;

    this._addButton('toaster', 'Grille-pain', new THREE.Vector3(ta.x - 0.15, ta.y + 0.1, ta.z), 0.09, 0x22252a, [0.04, 0.04, 0.06], () => {
      this.toastTimer = 3.0;
      this.toastPopped = 0;
    });

    // Robinets (Cuisine & Salle de bain)
    this.faucets = [];
    const addFaucet = (id, anchor, label) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.22, 7), new THREE.MeshStandardMaterial({ color: 0xc8d0d8, metalness: 0.85 }));
      pipe.position.set(anchor.x + 0.18, anchor.y + 0.11, anchor.z);
      const spout = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.03), pipe.material);
      spout.position.set(anchor.x + 0.09, anchor.y + 0.21, anchor.z);
      this.scene.add(pipe, spout);
      const f = { on: false, pos: new THREE.Vector3(anchor.x + 0.02, anchor.y + 0.19, anchor.z) };
      this.faucets.push(f);
      this._addButton(id, label, new THREE.Vector3(anchor.x - 0.06, anchor.y + 0.08, anchor.z + 0.22), 0.09, 0x4cc9f0, [0.045, 0.045, 0.045], () => {
        f.on = !f.on;
        this.onAnger?.(8, f.pos);
      });
    };
    addFaucet('faucet-k', this.refs.kitchenFaucetAnchor, 'Robinet cuisine');
    addFaucet('faucet-b', this.refs.bathFaucetAnchor, 'Robinet sdb');
  }

  // -------------------- UPSTAIRS: WC, PC, DRAWERS, ALARM --------------------
  _initUpstairsStations() {
    // Chasse d'eau WC
    const wc = this.refs.wcAnchor;
    this.wcWater = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.04, 10), new THREE.MeshBasicMaterial({ color: 0x74c0fc }));
    this.wcWater.position.set(wc.x, wc.y + 0.01, wc.z);
    this.scene.add(this.wcWater);
    this.flushTimer = 0;
    this._addButton('wc-flush', 'Chasse d’eau', new THREE.Vector3(wc.x - 0.28, wc.y + 0.56, wc.z), 0.11, 0xe9ecef, [0.06, 0.05, 0.09], () => {
      this.flushTimer = 1.6;
      this.audio.playToiletFlush();
      this.missionSystem.addChaos(25);
    });

    // PC étage (écran CanvasTexture + clavier)
    const pa = this.refs.pcDeskAnchor;
    this.pcCanvas = document.createElement('canvas');
    this.pcCanvas.width = 512; this.pcCanvas.height = 256;
    this.pcCtx = this.pcCanvas.getContext('2d');
    this.pcTex = new THREE.CanvasTexture(this.pcCanvas);
    this.pcTex.colorSpace = THREE.SRGBColorSpace;
    this.pcText = 'C:\\> Bonjour Mamie...\n';
    this._drawPC();

    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.04), new THREE.MeshStandardMaterial({ color: 0x1e2126 }));
    monitor.position.set(pa.x, pa.y + 0.27, pa.z + 0.16);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.36), new THREE.MeshBasicMaterial({ map: this.pcTex }));
    scr.position.set(pa.x, pa.y + 0.27, pa.z + 0.138);
    scr.rotation.y = Math.PI;
    this.scene.add(monitor, scr);

    this.keyboardBox = new THREE.Box3(
      new THREE.Vector3(pa.x - 0.28, pa.y - 0.05, pa.z - 0.32),
      new THREE.Vector3(pa.x + 0.28, pa.y + 0.32, pa.z + 0.08)
    );
    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.025, 0.18), new THREE.MeshStandardMaterial({ color: 0x2f3542 }));
    kb.position.set(pa.x, pa.y + 0.014, pa.z - 0.14);
    this.scene.add(kb);
    this.lastKeyTime = 0;
    this._addButton('pc-kb', 'Clavier PC', new THREE.Vector3(pa.x, pa.y + 0.04, pa.z - 0.14), 0.16, 0x3b4252, [0.18, 0.02, 0.08], () => this.typeGibberish());

    // Tiroirs commode interactifs
    const da = this.refs.dresserAnchor;
    this.drawers = [];
    for (let i = 0; i < 2; i++) {
      const dr = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.26, 0.18), new THREE.MeshStandardMaterial({ color: 0x8d5b34 }));
      const baseZ = da.z;
      dr.position.set(da.x, da.y - 0.12 + i * 0.32, baseZ);
      this.scene.add(dr);
      const st = { open: false, mesh: dr, baseZ };
      this.drawers.push(st);
      this._addButton(`drawer-${i}`, `Tiroir ${i + 1}`, new THREE.Vector3(da.x, da.y - 0.12 + i * 0.32, baseZ + 0.11), 0.12, 0xffd166, [0.12, 0.04, 0.04], () => {
        st.open = !st.open;
        this.missionSystem.addChaos(15);
      });
    }

    // Réveil qui sonne au toucher
    this._addButton('alarm', 'Réveil', new THREE.Vector3(4.55, 3.85, -0.58), 0.1, 0xe63946, [0.12, 0.12, 0.07], () => {
      this.audio.playAlarm();
      this.missionSystem.addChaos(15);
    });
  }

  typeGibberish() {
    const now = performance.now();
    if (now - this.lastKeyTime < 120) return;
    this.lastKeyTime = now;
    const chunks = ['MIAOU', 'asdfg', 'jk;lq', 'zz99', 'POISSON!', 'hjkl;', 'meow#'];
    this.pcText += chunks[Math.floor(Math.random() * chunks.length)] + ' ';
    if (this.pcText.length > 180) this.pcText = this.pcText.slice(-140);
    this._drawPC();
    this.audio.playKeyBeep();
    this.missionSystem.recordPcType();
  }

  _drawPC() {
    const ctx = this.pcCtx;
    ctx.fillStyle = '#0c1f2e';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#5be07c';
    ctx.font = 'bold 20px monospace';
    const lines = this.pcText.match(/.{1,34}/g) || [''];
    lines.slice(-9).forEach((ln, i) => ctx.fillText(ln, 18, 36 + i * 24));
    this.pcTex.needsUpdate = true;
  }

  // -------------------- GARAGE: GRINDER & NEON SWITCH --------------------
  _initGarageStations() {
    const ga = this.refs.grinderAnchor;
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.28), new THREE.MeshStandardMaterial({ color: 0x3b4252, metalness: 0.7 }));
    base.position.set(ga.x, ga.y + 0.09, ga.z);
    this.grinderWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.045, 14), new THREE.MeshStandardMaterial({ color: 0xa0a8b0, roughness: 0.6 }));
    this.grinderWheel.rotation.x = Math.PI / 2;
    this.grinderWheel.position.set(ga.x, ga.y + 0.2, ga.z + 0.16);
    this.scene.add(base, this.grinderWheel);
    this.grinderOn = false;
    this.grinderPos = this.grinderWheel.position.clone();

    this._addButton('grinder-btn', 'Meuleuse ON/OFF', new THREE.Vector3(ga.x + 0.24, ga.y + 0.1, ga.z + 0.15), 0.11, 0x2ec4b6, [0.06, 0.06, 0.06], () => {
      this.grinderOn = !this.grinderOn;
      if (this.grinderOn) this.missionSystem.recordGarageTool();
    });

    // Interrupteur néon
    const sw = this.refs.garageSwitchAnchor;
    this._addButton('neon-sw', 'Interrupteur néon', sw, 0.14, 0xf7f7f7, [0.05, 0.14, 0.09], () => {
      const n = this.refs.garageNeon;
      n.on = !n.on;
      n.light.intensity = n.on ? 2.4 : 0.15;
      n.mat.color.setHex(n.on ? 0xeefbff : 0x3a4046);
      this.missionSystem.addChaos(10);
    });
  }

  // -------------------- BUTCHER COUNTER SCALE --------------------
  _initButcherScale() {
    const sa = this.refs.scaleAnchor;
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.32), new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.3 }));
    base.position.set(sa.x, sa.y + 0.04, sa.z);
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.025, 12), new THREE.MeshStandardMaterial({ color: 0xc8d0d8, metalness: 0.85 }));
    pan.position.set(sa.x, sa.y + 0.095, sa.z);
    this.scene.add(base, pan);

    this.scaleCanvas = document.createElement('canvas');
    this.scaleCanvas.width = 256; this.scaleCanvas.height = 128;
    this.scaleCtx = this.scaleCanvas.getContext('2d');
    this.scaleTex = new THREE.CanvasTexture(this.scaleCanvas);
    this.scaleTex.colorSpace = THREE.SRGBColorSpace;
    const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.15), new THREE.MeshBasicMaterial({ map: this.scaleTex }));
    disp.position.set(sa.x, sa.y + 0.24, sa.z + 0.14);
    disp.rotation.y = Math.PI;
    this.scene.add(disp);
    this.scalePos = pan.position.clone();
    this.lastWeight = -1;
    this._drawScale(0);
  }

  _drawScale(kg) {
    const ctx = this.scaleCtx;
    ctx.fillStyle = '#111827'; ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#5be07c'; ctx.font = 'bold 48px monospace'; ctx.textAlign = 'center';
    ctx.fillText(`${kg.toFixed(1)} kg`, 128, 78);
    this.scaleTex.needsUpdate = true;
  }

  update(dt, timeSec, playerFeetPos) {
    // Animations boutons
    for (const btn of this.buttons) {
      if (btn.anim > 0) {
        btn.anim = Math.max(0, btn.anim - dt * 4.5);
        btn.mesh.scale.setScalar(1 - Math.sin(btn.anim * Math.PI) * 0.18);
      } else {
        btn.mesh.scale.setScalar(1);
      }
    }

    // TV
    if (this.tvState.osdTimer > 0) this.tvState.osdTimer -= dt;
    if (Math.floor(timeSec * 10) !== Math.floor((timeSec - dt) * 10)) {
      this._drawTV(timeSec);
    }
    const tvDist = playerFeetPos.distanceTo(this.refs.tvAnchor);
    this.audio.setTvAudio(this.tvState.on, this.tvState.ch, this.tvState.vol, Math.max(0, 1 - tvDist / 8.5));

    // Grille-pain
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      this.toastSlice.position.y = this.refs.toasterAnchor.y + 0.08;
      if (this.toastTimer <= 0) {
        this.toastPopped = 1.0;
        this.audio.playToastPop();
        this.missionSystem.addChaos(20);
      }
    } else if (this.toastPopped > 0) {
      this.toastPopped = Math.max(0, this.toastPopped - dt * 0.5);
      this.toastSlice.position.y = this.refs.toasterAnchor.y + 0.16 + Math.sin(this.toastPopped * Math.PI) * 0.24;
    }

    // Robinets
    for (const f of this.faucets) {
      if (f.on) {
        this.particles.spawnWaterDrop(f.pos);
        if (playerFeetPos.distanceTo(f.pos) < 5) this.audio.playWaterTick();
      }
    }

    // Chasse d'eau WC
    if (this.flushTimer > 0) {
      this.flushTimer -= dt;
      this.wcWater.rotation.y += dt * 14;
      this.particles.spawnWaterDrop(this.refs.wcAnchor);
    }

    // Tiroirs commode
    for (const d of this.drawers) {
      const targetZ = d.baseZ + (d.open ? 0.28 : 0);
      d.mesh.position.z = THREE.MathUtils.lerp(d.mesh.position.z, targetZ, Math.min(1, dt * 8));
    }

    // Clavier PC si le chat marche dessus
    if (this.keyboardBox.containsPoint(playerFeetPos)) {
      this.typeGibberish();
    }

    // Plaque de cuisson : chauffe, cuisson steak/poisson, flammes papier/livre
    for (const b of this.burners) {
      if (!b.on) continue;
      for (const obj of this.objectManager.objects) {
        if (obj.broken || obj.hanging) continue;
        if (Math.hypot(obj.body.position.x - b.pos.x, obj.body.position.z - b.pos.z) < 0.2 && Math.abs(obj.body.position.y - b.pos.y) < 0.22) {
          if (obj.cookable) {
            obj.cookProgress += dt;
            if (Math.random() < 0.22) this.particles.spawnSteam(obj.mesh.position);
            this.audio.playSizzle();
            if (obj.cookProgress > 1.8) this.missionSystem.recordStoveCook();
          } else if (obj.flammable) {
            obj.burnProgress += dt;
            if (Math.random() < 0.35) this.particles.spawnBlackSmoke(obj.mesh.position);
            if (Math.random() < 0.3) this.particles.spawnFlame(obj.mesh.position);
            this.audio.playFireCrackle();
            if (obj.burnProgress > 1.2) this.missionSystem.recordStoveCook();
          }
        }
      }
    }

    // Meuleuse garage + étincelles sur objets métalliques
    if (this.grinderOn) {
      this.grinderWheel.rotation.z += dt * 28;
      if (playerFeetPos.distanceTo(this.grinderPos) < 6) this.audio.playGrinder();
      for (const obj of this.objectManager.objects) {
        if (obj.broken || !obj.metal) continue;
        if (obj.mesh.position.distanceTo(this.grinderPos) < 0.32) {
          this.particles.spawnSparks(this.grinderPos, new THREE.Vector3(0, 0.6, 1));
          this.audio.playGrinderSpark();
          obj.body.wakeUp();
        }
      }
    }

    // Balance de comptoir boucherie
    let kg = 0;
    if (playerFeetPos.distanceTo(this.scalePos) < 0.42) kg += 4.2;
    for (const obj of this.objectManager.objects) {
      if (!obj.broken && obj.mesh.position.distanceTo(this.scalePos) < 0.3) {
        kg += obj.origMass * 1.8;
      }
    }
    if (Math.abs(kg - this.lastWeight) > 0.2) {
      if (this.lastWeight >= 0 && kg > 0.5 && this.lastWeight < 0.5) this.audio.playScaleDing();
      this.lastWeight = kg;
      this._drawScale(kg);
    }
  }

  reset() {
    this.tvState.on = true;
    this.tvState.ch = 1;
    this.tvState.vol = 0.6;
    this.tvState.osdTimer = 0;
    this.burners.forEach((b) => { b.on = false; b.mat.emissiveIntensity = 0; });
    this.faucets.forEach((f) => { f.on = false; });
    this.drawers.forEach((d) => { d.open = false; });
    this.grinderOn = false;
    this.toastTimer = 0;
    this.flushTimer = 0;
    this.pcText = 'C:\\> Bonjour Mamie...\n';
    this._drawPC();
    this._drawTV(0);
    const n = this.refs.garageNeon;
    n.on = true; n.light.intensity = 2.4; n.mat.color.setHex(0xeefbff);
  }
}
