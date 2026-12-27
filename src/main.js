import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { CatAudio } from './audio/CatAudio.js';
import { ParticleSystem } from './core/particles.js';
import { MissionSystem } from './core/missions.js';
import { buildWorld } from './rooms/worldBuilder.js';
import { ObjectManager } from './items/ObjectManager.js';
import { InteractiveStations } from './items/InteractiveStations.js';
import { WristMenu } from './items/WristMenu.js';
import { NpcManager } from './npcs/NpcManager.js';
import { CatPlayer } from './locomotion/CatPlayer.js';
import { PawSystem } from './locomotion/PawSystem.js';

// UI
const canvas = document.getElementById('game-canvas');
const overlay = document.getElementById('overlay');
const enterVrBtn = document.getElementById('enter-vr-btn');
const playPcBtn = document.getElementById('play-pc-btn');
const vrStatus = document.getElementById('vr-status');
const pcHud = document.getElementById('pc-hud');
const hudChaos = document.getElementById('hud-chaos');
const hudMissions = document.getElementById('hud-missions');
const hudZone = document.getElementById('hud-zone');
const hudHeld = document.getElementById('hud-held');
const hudPrompt = document.getElementById('hud-prompt');
const hudToast = document.getElementById('hud-toast');
const hitFlash = document.getElementById('hit-flash');
const missionDrawer = document.getElementById('pc-mission-drawer');
const drawerList = document.getElementById('drawer-mission-list');
const drawerResetBtn = document.getElementById('drawer-reset-btn');

let toastTimer = null;
function showToast(text) {
  if (!text) return;
  hudToast.textContent = text;
  hudToast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => hudToast.classList.add('hidden'), 2600);
}

function triggerHitFlash() {
  hitFlash.classList.add('hidden');
  void hitFlash.offsetWidth;
  hitFlash.classList.remove('hidden');
}

function syncDrawer(state) {
  drawerList.innerHTML = '';
  Object.values(state.missions).forEach((m, i) => {
    const li = document.createElement('li');
    if (m.done) li.className = 'done';
    const prog = !m.done && typeof m.target === 'number' ? `<span>${m.count}/${m.target}</span>` : m.done ? '<span>✓</span>' : '';
    li.innerHTML = `<span>${i + 1}. ${m.label}</span>${prog}`;
    drawerList.appendChild(li);
  });
}

// Renderer optimisé Quest 3 (72–90 FPS)
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9bd7ff);
scene.fog = new THREE.Fog(0xbfe4ff, 22, 42);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 55);

// Éclairage solaire unique (1 seule shadow map 1024x1024) + HemiLight
scene.add(new THREE.HemisphereLight(0xfff9ee, 0x6f7f68, 1.05));
const sunLight = new THREE.DirectionalLight(0xfff1d6, 1.45);
sunLight.position.set(10, 14, 10);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 36;
sunLight.shadow.camera.left = -16;
sunLight.shadow.camera.right = 14;
sunLight.shadow.camera.top = 18;
sunLight.shadow.camera.bottom = -18;
sunLight.shadow.bias = -0.0006;
scene.add(sunLight);

// Monde physique Cannon-es (NaiveBroadphase + Box ground slab + allowSleep!)
const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0) });
world.broadphase = new CANNON.NaiveBroadphase();
world.allowSleep = true;
world.solver.iterations = 7;

const physicsMaterial = new CANNON.Material('world');
world.addContactMaterial(
  new CANNON.ContactMaterial(physicsMaterial, physicsMaterial, { friction: 0.45, restitution: 0.22 })
);

// Systèmes V2
const audio = new CatAudio();
const particles = new ParticleSystem(scene, camera, 240);

let wristMenu = null;
const missionSystem = new MissionSystem(({ type, message, state }) => {
  hudChaos.textContent = String(state.chaos);
  hudMissions.textContent = `${state.completed} / ${state.total}`;
  syncDrawer(state);
  if (wristMenu) wristMenu.refresh();

  if (type === 'mission') {
    if (state.allDone) {
      audio.playAllComplete();
      showToast('CHAOS TOTAL ! Les 12 bêtises sont réussies !');
      particles.spawnConfetti(new THREE.Vector3(-0.1, 1.8, -3.0));
    } else {
      audio.playMissionComplete();
      showToast(message);
      particles.spawnConfetti(player.getWorldFeetPos().add(new THREE.Vector3(0, 1.1, 0)));
    }
  } else if (type === 'progress' || type === 'reset') {
    showToast(message);
  }
});
syncDrawer(missionSystem.getState());

const worldData = buildWorld(scene, world, physicsMaterial, missionSystem);
const objectManager = new ObjectManager(scene, world, physicsMaterial, audio, missionSystem, particles);
const player = new CatPlayer(renderer, scene, camera, world, worldData, audio);

const npcManager = new NpcManager(
  scene, world, physicsMaterial, objectManager, audio, missionSystem, particles,
  (knockDir, isDong = true) => {
    player.applyKnockback(knockDir, isDong ? 5.2 : 3.4, isDong ? 3.2 : 2.1);
    if (isDong) {
      triggerHitFlash();
      showToast('DOOOONGGG !! Mamie t’a attrapé !');
      for (const src of player.inputSources) {
        try { src?.gamepad?.hapticActuators?.[0]?.pulse?.(1.0, 220); } catch { /* ignore */ }
      }
    }
  }
);

objectManager.onAngerEvent = (amt, pos) => npcManager.addGrannyAnger(amt, pos);

let pawSystem = null;
let stations = null;
function resetAll() {
  pawSystem?.releaseAll();
  objectManager.resetAll();
  stations?.reset();
  npcManager.reset();
  missionSystem.reset(true);
  player.resetPosition();
}

stations = new InteractiveStations(
  scene, worldData.refs, objectManager, audio, missionSystem, particles,
  resetAll,
  (amt, pos) => npcManager.addGrannyAnger(amt, pos)
);

pawSystem = new PawSystem(
  renderer, camera, world, worldData, objectManager, stations, npcManager,
  audio, missionSystem, particles,
  (label) => {
    if (label) { hudHeld.textContent = `Tenu : ${label}`; hudHeld.classList.remove('hidden'); }
    else hudHeld.classList.add('hidden');
  }
);

wristMenu = new WristMenu(
  pawSystem.paws.left.mesh,
  missionSystem,
  resetAll,
  (zone) => {
    player.teleportTo(zone);
    showToast(`Téléportation : ${zone.toUpperCase()}`);
  }
);
pawSystem.wristMenu = wristMenu;

// ---------------- MODE PC & DRAWER ----------------
let pcActive = false;
let drawerOpen = false;

function setPcMode(active) {
  pcActive = active;
  if (active) {
    overlay.classList.add('hidden');
    pcHud.classList.remove('hidden');
  } else if (!renderer.xr.isPresenting) {
    overlay.classList.remove('hidden');
    pcHud.classList.add('hidden');
    drawerOpen = false;
    missionDrawer.classList.add('hidden');
  }
}

playPcBtn.addEventListener('click', () => {
  audio.unlock();
  setPcMode(true);
  if (canvas.requestPointerLock) {
    try { canvas.requestPointerLock(); } catch { /* ignore */ }
  }
});

document.addEventListener('pointerlockchange', () => {
  if (renderer.xr.isPresenting) return;
  const locked = document.pointerLockElement === canvas;
  if (locked) {
    setPcMode(true);
  } else if (pcActive && !drawerOpen) {
    setPcMode(false);
    player.keys.clear();
  }
});

document.addEventListener('mousemove', (e) => {
  if (!pcActive || drawerOpen || renderer.xr.isPresenting) return;
  if (document.pointerLockElement === canvas) player.addLookDelta(e.movementX, e.movementY);
});

canvas.addEventListener('mousedown', (e) => {
  if (!pcActive || drawerOpen || renderer.xr.isPresenting) return;
  audio.unlock();
  if (e.button === 0) pawSystem.pcPrimaryAction();
  else if (e.button === 2) pawSystem.pcSecondaryAction();
});
canvas.addEventListener('contextmenu', (e) => { if (pcActive) e.preventDefault(); });

missionDrawer.querySelectorAll('[data-tp]').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    const z = btn.getAttribute('data-tp');
    player.teleportTo(z);
    drawerOpen = false;
    missionDrawer.classList.add('hidden');
    showToast(`Zone : ${z.toUpperCase()}`);
  });
});
drawerResetBtn.addEventListener('click', () => {
  audio.unlock();
  resetAll();
  drawerOpen = false;
  missionDrawer.classList.add('hidden');
});

window.addEventListener('keydown', (e) => {
  if (renderer.xr.isPresenting) return;
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && pcActive) {
    e.preventDefault();
  }
  player.keys.add(e.code);
  if (!pcActive) return;
  audio.unlock();

  if (e.code === 'Tab') {
    drawerOpen = !drawerOpen;
    missionDrawer.classList.toggle('hidden', !drawerOpen);
    if (drawerOpen && document.pointerLockElement) document.exitPointerLock();
    return;
  }
  if (e.code === 'Space') player.requestJump();
  if (e.code === 'KeyM') player.triggerMeow(false);
  if (e.code === 'KeyF') pawSystem.pcSecondaryAction();
  if (e.code === 'KeyR') resetAll();
  if (e.code === 'Escape') {
    if (document.exitPointerLock) document.exitPointerLock();
    setPcMode(false);
  }
});
window.addEventListener('keyup', (e) => player.keys.delete(e.code));

// ---------------- WEBXR META QUEST 3 ----------------
const vrDiag = document.getElementById('vr-diag');
let currentSession = null;

canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
});

// Préparer la compatibilité XR dès le chargement (non bloquant)
renderer.getContext?.()?.makeXRCompatible?.().catch(() => {});

function getSessionOptions() {
  // Utiliser optionalFeatures (comme VRButton officiel Three.js) pour éviter NotSupportedError
  // sur les limites stationnaires / sans sol, et ne pas inclure 'layers' (latence de 5s).
  return {
    optionalFeatures: ['local-floor', 'bounded-floor'],
  };
}

function updateDiag(supported) {
  if (!vrDiag) return;
  const httpsOk = window.isSecureContext ? 'OK' : 'NON (HTTPS requis)';
  const xrApi = 'xr' in navigator ? 'Oui' : 'Non';
  const vrState = supported === true ? 'Prêt' : supported === false ? 'Non détecté' : 'Inconnu';
  const isQuest = /OculusBrowser|Quest/i.test(navigator.userAgent);
  vrDiag.textContent = `HTTPS: ${httpsOk} • WebXR: ${xrApi} • VR: ${vrState}${isQuest ? ' • Meta Quest Browser' : ''}`;
}

function setVrStatus(msg, cls = 'vr-status') {
  vrStatus.textContent = msg;
  vrStatus.className = cls;
}

async function onSessionStarted(session) {
  if (currentSession) return;
  currentSession = session;

  session.addEventListener('end', () => {
    currentSession = null;
    pawSystem.onExitVR();
    player.onExitVR();
    overlay.classList.remove('hidden');
    pcHud.classList.add('hidden');
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    checkXRSupport();
  });

  await renderer.getContext?.()?.makeXRCompatible?.().catch(() => {});

  try {
    renderer.xr.setReferenceSpaceType('local-floor');
    player.setReferenceSpaceType('local-floor');
    await renderer.xr.setSession(session);
  } catch {
    // Secours si 'local-floor' indisponible (limite stationnaire / sans sol)
    try {
      renderer.xr.setReferenceSpaceType('local');
      player.setReferenceSpaceType('local');
      await renderer.xr.setSession(session);
    } catch (err) {
      currentSession = null;
      session.end().catch(() => {});
      setVrStatus(
        `Erreur d'initialisation XR (${err?.name || 'Erreur'}: ${err?.message || err}).`,
        'vr-status warn'
      );
      return;
    }
  }

  if (document.pointerLockElement && document.exitPointerLock) {
    try { document.exitPointerLock(); } catch { /* ignore */ }
  }
  overlay.classList.add('hidden');
  pcHud.classList.add('hidden');
  drawerOpen = false;
  missionDrawer.classList.add('hidden');
  pcActive = false;
  audio.unlock();
  player.onEnterVR();
  pawSystem.onEnterVR();
}

let offerStarted = false;
async function checkXRSupport() {
  // Ne JAMAIS griser/désactiver le bouton ENTRER EN VR : il reste cliquable pour retenter ou afficher la raison exacte.
  enterVrBtn.disabled = false;

  if (!window.isSecureContext) {
    setVrStatus('WebXR nécessite HTTPS. Ouvre l’URL https:// dans le Meta Quest Browser.', 'vr-status warn');
    updateDiag(false);
    return;
  }
  if (!('xr' in navigator)) {
    setVrStatus(
      "WebXR absent de ce navigateur. Ouvre ce lien dans l'app « Navigateur » (Meta Quest Browser) du Quest 3.",
      'vr-status warn'
    );
    updateDiag(false);
    return;
  }
  try {
    const ok = await navigator.xr.isSessionSupported('immersive-vr');
    updateDiag(ok);
    if (ok) {
      setVrStatus('Meta Quest 3 prêt ! Appuie sur ENTRER EN VR.', 'vr-status ok');
      if (!offerStarted && !currentSession && typeof navigator.xr.offerSession === 'function') {
        offerStarted = true;
        navigator.xr.offerSession('immersive-vr', getSessionOptions())
          .then(onSessionStarted)
          .catch(() => { offerStarted = false; });
      }
    } else {
      setVrStatus(
        'Casque VR non détecté pour l’instant. Appuie quand même sur ENTRER EN VR dans le Quest 3, ou utilise JOUER SUR PC.',
        'vr-status warn'
      );
    }
  } catch (err) {
    updateDiag(null);
    setVrStatus(
      `Vérification WebXR bloquée (${err?.name || 'Erreur'}: ${err?.message || err}). Appuie sur ENTRER EN VR pour réessayer.`,
      'vr-status warn'
    );
  }
}

function startXRSession() {
  audio.unlock();
  if (currentSession) {
    currentSession.end().catch(() => {});
    return;
  }
  if (!window.isSecureContext) {
    setVrStatus('WebXR nécessite HTTPS. Ouvre l’URL en https://.', 'vr-status warn');
    updateDiag(false);
    return;
  }
  if (!('xr' in navigator) || !navigator.xr) {
    setVrStatus(
      "Ce navigateur ne gère pas WebXR. Ouvre ce lien dans le Meta Quest Browser (l'app « Navigateur » du Quest 3, hors mode ordinateur / lien intégré) ou clique sur JOUER SUR PC.",
      'vr-status warn'
    );
    updateDiag(false);
    return;
  }

  setVrStatus('Lancement de la session VR…', 'vr-status');
  // Appel synchrone dans le clic (aucun await avant requestSession) pour préserver l'activation utilisateur.
  navigator.xr.requestSession('immersive-vr', getSessionOptions())
    .then(onSessionStarted)
    .catch((err) => {
      if (err?.name === 'NotSupportedError') {
        // Deuxième essai sans options au cas où une option bloquerait
        return navigator.xr.requestSession('immersive-vr')
          .then(onSessionStarted)
          .catch((err2) => {
            setVrStatus(
              `Impossible d'entrer en VR (${err2?.name || 'Erreur'}: ${err2?.message || err2}). Vérifie que tu utilises bien le Meta Quest Browser sur le casque.`,
              'vr-status warn'
            );
          });
      }
      setVrStatus(
        `Impossible d'entrer en VR (${err?.name || 'Erreur'}: ${err?.message || err}).`,
        'vr-status warn'
      );
      return undefined;
    });
}

enterVrBtn.addEventListener('click', startXRSession);

if (typeof navigator !== 'undefined' && 'xr' in navigator && navigator.xr) {
  try {
    if (!/WebXRViewer\//i.test(navigator.userAgent)) {
      navigator.xr.addEventListener('devicechange', checkXRSupport);
      navigator.xr.addEventListener('sessiongranted', () => startXRSession());
    }
  } catch { /* ignore */ }
}
window.addEventListener('focus', checkXRSupport);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) checkXRSupport();
});

checkXRSupport();

window.addEventListener('resize', () => {
  if (renderer.xr.isPresenting) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
});

// ---------------- BOUCLE PRINCIPALE 72/90 FPS ----------------
let lastTime = 0;
let frameIdx = 0;
renderer.setAnimationLoop((time) => {
  const rawDt = lastTime === 0 ? 1 / 72 : (time - lastTime) * 0.001;
  lastTime = time;
  const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
  const timeSec = time * 0.001;
  frameIdx++;

  if (renderer.xr.isPresenting) {
    player.rig.updateMatrixWorld(true);
    pawSystem.sampleVRHands(dt, player);
    player.applyVRHandLocomotion(pawSystem.paws, dt);
  }

  player.update(dt, pcActive && !drawerOpen);
  if (renderer.xr.isPresenting) {
    player.rig.updateMatrixWorld(true);
  }
  pawSystem.update(dt, player.isMoving, player);

  world.step(1 / 72, dt, 3);
  objectManager.updatePostStep(dt, timeSec);

  const feetPos = player.getWorldFeetPos();
  stations.update(dt, timeSec, feetPos);
  npcManager.update(dt, feetPos, player.feetY, player.velY, () => {
    player.applyBounce(4.8);
  });
  particles.update(dt);

  // Mise à jour légère HUD PC (toutes les 6 frames)
  if (pcActive && frameIdx % 6 === 0) {
    hudZone.textContent = worldData.getZoneName(feetPos.x, feetPos.y, feetPos.z);
    const prompt = pawSystem.getTargetedPrompt();
    if (prompt) {
      hudPrompt.textContent = prompt;
      hudPrompt.classList.remove('hidden');
    } else {
      hudPrompt.classList.add('hidden');
    }
  }

  renderer.render(scene, camera);
});
