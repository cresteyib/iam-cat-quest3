import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { CatAudio } from './audio.js';
import { MissionSystem } from './missions.js';
import { buildRoom } from './room.js';
import { ParticleSystem, ObjectManager } from './objects.js';
import { CatPlayer } from './player.js';
import { PawSystem } from './paws.js';

// Éléments UI
const canvas = document.getElementById('game-canvas');
const overlay = document.getElementById('overlay');
const enterVrBtn = document.getElementById('enter-vr-btn');
const playPcBtn = document.getElementById('play-pc-btn');
const vrStatus = document.getElementById('vr-status');
const pcHud = document.getElementById('pc-hud');
const hudChaos = document.getElementById('hud-chaos');
const hudMissions = document.getElementById('hud-missions');
const hudToast = document.getElementById('hud-toast');

let toastTimer = null;
function showToast(text) {
  if (!text) return;
  hudToast.textContent = text;
  hudToast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => hudToast.classList.add('hidden'), 2600);
}

// Renderer WebXR optimisé Meta Quest 3 (72-90 FPS)
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);

// Scène & éclairage chaleureux optimisé (1 seule shadow map 1024x1024)
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xd8ecff);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 40);

const hemiLight = new THREE.HemisphereLight(0xfff8eb, 0x8f765c, 1.15);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff1d6, 1.55);
sunLight.position.set(5.5, 6.2, 2.2);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 16;
sunLight.shadow.camera.left = -5.5;
sunLight.shadow.camera.right = 5.5;
sunLight.shadow.camera.top = 5.5;
sunLight.shadow.camera.bottom = -5.5;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

const ceilingLamp = new THREE.PointLight(0xffdfb0, 2.4, 11, 1.6);
ceilingLamp.position.set(-0.3, 2.38, -0.1);
scene.add(ceilingLamp);

// Monde physique Cannon-es
const world = new CANNON.World({
  gravity: new CANNON.Vec3(0, -9.81, 0),
});
world.broadphase = new CANNON.NaiveBroadphase();
world.allowSleep = true;
world.solver.iterations = 7;

const physicsMaterial = new CANNON.Material('room');
world.addContactMaterial(
  new CANNON.ContactMaterial(physicsMaterial, physicsMaterial, {
    friction: 0.45,
    restitution: 0.22,
  })
);

// Systèmes du jeu
const audio = new CatAudio();
const particles = new ParticleSystem(scene, 80);

const missionSystem = new MissionSystem(({ type, message, state }) => {
  hudChaos.textContent = String(state.chaos);
  hudMissions.textContent = `${state.completed} / ${state.total}`;

  if (type === 'mission') {
    if (state.allDone) {
      audio.playAllMissionsComplete();
      showToast('CHAOS TOTAL ! Toutes les missions réussies !');
      particles.spawnConfetti(new THREE.Vector3(-0.25, 1.5, -2.5));
    } else {
      audio.playMissionComplete();
      showToast(message);
      particles.spawnConfetti(new THREE.Vector3(-0.25, 1.5, -2.8));
    }
  } else if (type === 'progress') {
    showToast(message);
  } else if (type === 'reset') {
    showToast('Pièce réinitialisée !');
  }
});

const room = buildRoom(scene, world, physicsMaterial, missionSystem);
const objectManager = new ObjectManager(scene, world, physicsMaterial, audio, missionSystem, particles);
const player = new CatPlayer(
  renderer,
  scene,
  camera,
  world,
  room.staticColliders,
  room.counterZone,
  room.spawnPos,
  audio,
  missionSystem
);

let pawSystem = null;
function resetRoom() {
  if (pawSystem) pawSystem.releaseAll();
  objectManager.resetAll();
  missionSystem.reset(true);
  player.resetPosition();
}

pawSystem = new PawSystem(
  renderer,
  scene,
  camera,
  world,
  objectManager,
  room,
  audio,
  missionSystem,
  particles,
  resetRoom
);

// Mode PC (Pointer Lock)
let pcActive = false;
function setPcMode(active) {
  pcActive = active;
  if (active) {
    overlay.classList.add('hidden');
    pcHud.classList.remove('hidden');
  } else if (!renderer.xr.isPresenting) {
    overlay.classList.remove('hidden');
    pcHud.classList.add('hidden');
  }
}

playPcBtn.addEventListener('click', () => {
  audio.unlock();
  setPcMode(true);
  if (canvas.requestPointerLock) {
    try {
      canvas.requestPointerLock();
    } catch {
      // Certaines vues sans focus ignorent pointerLock sans casser le mode PC
    }
  }
});

document.addEventListener('pointerlockchange', () => {
  if (renderer.xr.isPresenting) return;
  const locked = document.pointerLockElement === canvas;
  if (locked) {
    setPcMode(true);
  } else if (pcActive) {
    // Revenir au menu overlay quand l'utilisateur appuie sur Échap
    setPcMode(false);
    player.keys.clear();
  }
});

document.addEventListener('mousemove', (e) => {
  if (!pcActive || renderer.xr.isPresenting) return;
  if (document.pointerLockElement === canvas) {
    player.addLookDelta(e.movementX, e.movementY);
  }
});

canvas.addEventListener('mousedown', (e) => {
  if (!pcActive || renderer.xr.isPresenting) return;
  audio.unlock();
  if (e.button === 0) {
    pawSystem.pcPrimaryAction();
  } else if (e.button === 2) {
    pawSystem.pcScratchAction();
  }
});

canvas.addEventListener('contextmenu', (e) => {
  if (pcActive) e.preventDefault();
});

window.addEventListener('keydown', (e) => {
  if (renderer.xr.isPresenting) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && pcActive) {
    e.preventDefault();
  }
  player.keys.add(e.code);

  if (!pcActive) return;
  audio.unlock();
  if (e.code === 'Space') player.requestJump();
  if (e.code === 'KeyM') player.triggerMeow(false);
  if (e.code === 'KeyF') pawSystem.pcScratchAction();
  if (e.code === 'KeyR') resetRoom();
  if (e.code === 'Escape') {
    if (document.exitPointerLock) document.exitPointerLock();
    setPcMode(false);
  }
});

window.addEventListener('keyup', (e) => {
  player.keys.delete(e.code);
});

// Support & Lancement WebXR natif Meta Quest 3
let currentSession = null;

async function checkXRSupport() {
  if (!('xr' in navigator)) {
    vrStatus.textContent = 'WebXR indisponible sur ce navigateur (ouvre cette URL dans Meta Quest Browser).';
    vrStatus.className = 'vr-status warn';
    enterVrBtn.disabled = true;
    return;
  }
  try {
    const supported = await navigator.xr.isSessionSupported('immersive-vr');
    if (supported) {
      vrStatus.textContent = 'Casque VR prêt ! Appuie sur ENTRER EN VR.';
      vrStatus.className = 'vr-status ok';
      enterVrBtn.disabled = false;
    } else {
      vrStatus.textContent = 'Aucun casque VR détecté — utilise le mode PC ou ouvre dans le Meta Quest 3.';
      vrStatus.className = 'vr-status warn';
      enterVrBtn.disabled = true;
    }
  } catch {
    vrStatus.textContent = 'Vérification WebXR impossible (mode PC disponible).';
    vrStatus.className = 'vr-status warn';
    enterVrBtn.disabled = true;
  }
}
checkXRSupport();

enterVrBtn.addEventListener('click', async () => {
  audio.unlock();
  if (currentSession) {
    await currentSession.end();
    return;
  }
  if (!navigator.xr) return;

  try {
    const session = await navigator.xr.requestSession('immersive-vr', {
      requiredFeatures: ['local-floor'],
      optionalFeatures: ['bounded-floor'],
    });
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
    });

    await renderer.xr.setSession(session);
    overlay.classList.add('hidden');
    pcHud.classList.add('hidden');
    pcActive = false;
    player.onEnterVR();
    pawSystem.onEnterVR();
  } catch (err) {
    vrStatus.textContent = `Impossible de démarrer la VR : ${err?.message || err}`;
    vrStatus.className = 'vr-status warn';
  }
});

// Redimensionnement propre (ne jamais écraser la résolution XR)
window.addEventListener('resize', () => {
  if (renderer.xr.isPresenting) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
});

// Boucle de rendu principale (compatible 72/90 Hz Quest 3)
let lastTime = 0;
renderer.setAnimationLoop((time) => {
  const rawDt = lastTime === 0 ? 1 / 72 : (time - lastTime) * 0.001;
  lastTime = time;
  const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

  player.update(dt, pcActive);
  pawSystem.update(dt, player.isMoving);
  world.step(1 / 72, dt, 3);
  objectManager.updatePostStep(dt);
  room.resetButton.update(dt);
  particles.update(dt);

  renderer.render(scene, camera);
});
