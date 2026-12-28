// Occhiali 3D nella sezione Skills: girano da soli e si possono ruotare trascinandoli.
import * as THREE from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

// Da modificare a piacere
const VELOCITA = 0.3;       // rotazione continua: radianti al secondo
const RIPOSO = 1.2;         // secondi in cui quasi si ferma dopo il trascinamento
const MORBIDEZZA = 0.7;     // più alto = rallenta e riparte più dolcemente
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

let visibile = false, trascina = false, x0 = 0, y0 = 0, ultimo = 0;
let metaX = 0, metaY = 0;                 // dove il dito o il mouse porta gli occhiali
let velX = 0, velY = VELOCITA;            // velocità attuali
let spinta = VELOCITA, rilascio = 1e9, tempo = 0;
let qualita = 1, conta = 0, somma = 0, prima = 0; // adatta la definizione ai dispositivi lenti

function disegna() { renderer.render(scena, camera); }

function misura() {
  const l = riquadro.clientWidth, a = riquadro.clientHeight;
  if (!l || !a) return;
  // non oltre 1,6 milioni di pixel: resta fluido anche su schermi grandi
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(1.6e6 / (l * a))) * qualita);
  renderer.setSize(l, a);
  camera.aspect = l / a;
  // distanza a cui il modello resta intero in ogni posizione
  const v = THREE.MathUtils.degToRad(camera.fov / 2), o = Math.atan(Math.tan(v) * camera.aspect);
  camera.position.z = Math.max(1.37 / Math.sin(o), 1.15 / Math.sin(v));
  camera.updateProjectionMatrix();
  disegna();
}

function muovi(dt) {
  const r = perno.rotation;
  if (trascina) {
    // segue la mano con un piccolo ritardo, senza scatti
    const k = 1 - Math.exp(-16 * dt), y = r.y, x = r.x;
    r.y += (metaY - y) * k;
    r.x += (metaX - x) * k;
    velY += ((r.y - y) / dt - velY) * 0.35;
    velX += ((r.x - x) / dt - velX) * 0.35;
  } else {
    rilascio += dt;
    // dopo il rilascio: scivola, quasi si ferma, poi riprende la velocità costante
    const riprende = THREE.MathUtils.smoothstep(rilascio, RIPOSO, RIPOSO + 1.6);
    const meta = fermo ? 0 : VELOCITA * (0.12 + 0.88 * riprende);
    const k = 1 - Math.exp(-dt / (MORBIDEZZA * 0.5));
    spinta += (meta - spinta) * k;
    velY += (spinta - velY) * k;
    r.y += velY * dt;
    // l'inclinazione torna da sola, come una molla morbida senza rimbalzo
    const w = fermo ? 0 : 1.6 * riprende;
    velX += (w * w * (INCLINAZIONE - r.x) - (2 * w + 3 * (1 - riprende)) * velX) * dt;
    r.x = THREE.MathUtils.clamp(r.x + velX * dt, -0.7, 0.9);
  }
  if (!fermo) tempo += dt;
  perno.position.y = Math.sin(tempo / 1.4) * 0.035;
}

function controllaFluidita(ms) {
  if (conta < 0 || ms > 250) return;
  somma += ms;
  if (++conta < 45) return;
  const media = somma / conta;
  conta = somma = 0;
  if (prima && media > prima * 0.85) { qualita = Math.min(1, qualita / 0.75); conta = -1; misura(); return; }
  if (media < 22 || qualita < 0.6) { conta = -1; return; }
  prima = media; qualita *= 0.75; misura();
}

function passo(t) {
  const ms = t - ultimo;
  ultimo = t;
  // tempo reale, così il movimento dura uguale su ogni dispositivo
  let resta = Math.min(Math.max(ms, 1) / 1000, 0.25);
  while (resta > 0) { const dt = Math.min(resta, 1 / 60); muovi(dt); resta -= dt; if (resta < 1e-4) break; }
  disegna();
  controllaFluidita(ms);
}

function aggiorna() { renderer.setAnimationLoop(visibile && !document.hidden ? passo : null); }

const el = renderer.domElement;
el.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary) return;
  trascina = true;
  x0 = e.clientX; y0 = e.clientY;
  metaX = perno.rotation.x; metaY = perno.rotation.y;
  el.setPointerCapture(e.pointerId);
});
el.addEventListener('pointermove', (e) => {
  if (!trascina || !e.isPrimary) return;
  metaY += (e.clientX - x0) * 0.009;
  metaX = THREE.MathUtils.clamp(metaX + (e.clientY - y0) * 0.006, -0.7, 0.9);
  x0 = e.clientX; y0 = e.clientY;
});
function lascia() {
  if (!trascina) return;
  trascina = false;
  rilascio = 0;
  velY = spinta = THREE.MathUtils.clamp(velY, -2.2, 2.2);
  velX = THREE.MathUtils.clamp(velX, -1, 1);
}
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, lascia);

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
