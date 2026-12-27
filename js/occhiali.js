// Occhiali 3D nella sezione Skills: girano da soli e si possono ruotare trascinandoli.
import * as THREE from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

// Da modificare a piacere
const VELOCITA = 0.3;       // rotazione lenta: radianti al secondo
const PAUSA = 3;            // secondi in cui resta fermo dopo che lo si è girato
const RIPRESA = 2.5;        // secondi per tornare gradualmente alla rotazione
const INCLINAZIONE = 0.28;  // quanto si vedono dall'alto
const PENDENZA = 0;          // 0 = dritti; -0.38 = in diagonale
const ASPETTO = {           // colore, opacità di fronte, opacità sui bordi
  lente:    ['#a9adb3', 0.26, 0.85],
  telaio:   ['#83878d', 0.40, 0.90],
  aste:     ['#9da1a7', 0.42, 0.92],
  cerniere: ['#73777d', 0.60, 0.95],
};

const riquadro = document.getElementById('occhiali');
const fermo = matchMedia('(prefers-reduced-motion: reduce)').matches;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scena = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scena.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 50);
const luce = new THREE.DirectionalLight('#fff', 1.6);
luce.position.set(2, 3, 4);
scena.add(luce);

function plastica([colore, alfa, bordo]) {
  const m = new THREE.MeshPhysicalMaterial({
    color: colore, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03,
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
  });
  // più opaco dove la superficie è vista di taglio, come la plastica trasparente
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float taglio = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.5);
      diffuseColor.a = mix(${alfa.toFixed(2)}, ${bordo.toFixed(2)}, taglio);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `${alfa}-${bordo}`;
  return m;
}

const perno = new THREE.Group();
perno.rotation.set(INCLINAZIONE, -0.6, 0);
const asse = new THREE.Group();
asse.rotation.z = PENDENZA;
asse.add(perno);
scena.add(asse);

let visibile = false, trascina = false, x0 = 0, y0 = 0, ultimo = 0, attesa = 0, ritmo = 1, fase = 0;

function disegna() { renderer.render(scena, camera); }

function misura() {
  const l = riquadro.clientWidth, a = riquadro.clientHeight;
  if (!l || !a) return;
  renderer.setSize(l, a);
  camera.aspect = l / a;
  // distanza a cui il modello resta intero in ogni posizione
  const v = THREE.MathUtils.degToRad(camera.fov / 2), o = Math.atan(Math.tan(v) * camera.aspect);
  camera.position.z = Math.max(1.37 / Math.sin(o), 1.15 / Math.sin(v));
  camera.updateProjectionMatrix();
  disegna();
}

function passo(t) {
  const dt = Math.min((t - ultimo) / 1000, 0.05);
  ultimo = t;
  if (trascina) { attesa = PAUSA; ritmo = 0; }
  else if (attesa > 0) attesa -= dt;
  else ritmo = Math.min(1, ritmo + dt / RIPRESA);
  const k = fermo ? 0 : ritmo * ritmo * (3 - 2 * ritmo); // partenza morbida
  perno.rotation.y += VELOCITA * k * dt;
  perno.rotation.x += (INCLINAZIONE - perno.rotation.x) * Math.min(1, dt * 0.8 * k);
  fase += dt * k;
  perno.position.y = Math.sin(fase / 1.4) * 0.035;
  disegna();
}

function aggiorna() { renderer.setAnimationLoop(visibile && !document.hidden ? passo : null); }

const el = renderer.domElement;
el.addEventListener('pointerdown', (e) => {
  trascina = true; x0 = e.clientX; y0 = e.clientY; el.setPointerCapture(e.pointerId);
});
el.addEventListener('pointermove', (e) => {
  if (!trascina) return;
  const dx = e.clientX - x0, dy = e.clientY - y0;
  x0 = e.clientX; y0 = e.clientY;
  perno.rotation.y += dx * 0.009;
  perno.rotation.x = THREE.MathUtils.clamp(perno.rotation.x + dy * 0.006, -0.7, 0.9);
});
for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { trascina = false; });

const { scene: modello } = await new GLTFLoader().loadAsync(new URL('../modelli/occhiali.glb', import.meta.url).href);
modello.traverse((o) => {
  if (!o.isMesh) return;
  o.material = plastica(ASPETTO[o.name]);
  o.renderOrder = { cerniere: 0, aste: 1, telaio: 2, lente: 3 }[o.name];
});
perno.add(modello);
riquadro.replaceChildren(el); // toglie l’immagine fissa, che resta solo dove il 3D non è disponibile
new ResizeObserver(misura).observe(riquadro);
misura();
new IntersectionObserver(([e]) => { visibile = e.isIntersecting; aggiorna(); }).observe(riquadro);
document.addEventListener('visibilitychange', aggiorna);
