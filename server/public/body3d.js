// server/public/body3d.js
// 🧍 Visualizador 3D do corpo (STL/GLB/GLTF) com animações procedurais.
// STL não tem animação própria: normal/feliz/triste/andando/brincando são
// transformações aplicadas ao modelo. GLB/GLTF com clipes toca o clipe 0 por padrão.
import * as THREE from "three";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const ORDER = ["normal", "feliz", "triste", "andando", "brincando"];
const viewer = document.getElementById("bodyViewer");
const hint = document.getElementById("bodyHint");

let scene;
let camera;
let renderer;
let controls;
let clock;
let current = null;
let animationName = "normal";
let requestedAnimation = null;
let ready = false;

function setHint(text) {
  if (hint) hint.textContent = text || "";
}

function init() {
  if (!viewer || ready) return;
  try {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x020617);

    camera = new THREE.PerspectiveCamera(35, 1, 0.1, 1000);
    camera.position.set(0, 1.5, 4.2);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    viewer.appendChild(renderer.domElement);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.9, 0);
    controls.enableDamping = true;
    controls.update();

    scene.add(new THREE.HemisphereLight(0xbfdfff, 0x0b1220, 1.2));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(3, 5, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 1.0);
    rim.position.set(-4, 2, -3);
    scene.add(rim);

    const grid = new THREE.GridHelper(10, 20, 0x1e293b, 0x0b1220);
    scene.add(grid);

    clock = new THREE.Clock();
    ready = true;
    resize();
    window.addEventListener("resize", resize);
    animate();
  } catch (error) {
    console.error("❌ WebGL indisponível:", error);
    setHint("Seu navegador não conseguiu iniciar o 3D (WebGL).");
  }
}

function resize() {
  if (!viewer || !renderer || !camera) return;
  const width = viewer.clientWidth || 640;
  const height = viewer.clientHeight || 320;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

function fit(object) {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const scale = 2.2 / maxDim;
  object.scale.setScalar(scale);

  box.setFromObject(object);
  const center = box.getCenter(new THREE.Vector3());
  object.position.x -= center.x;
  object.position.z -= center.z;
  object.position.y -= box.min.y;
}

function clear() {
  if (!scene || !current) return;
  scene.remove(current.object);
  current.object.traverse?.((node) => {
    if (node.geometry) node.geometry.dispose?.();
    if (node.material) {
      if (Array.isArray(node.material)) node.material.forEach((m) => m.dispose?.());
      else node.material.dispose?.();
    }
  });
  current = null;
}

function playClip(index) {
  if (!current || !current.mixer || !current.clips.length) return;
  const safeIndex = ((index % current.clips.length) + current.clips.length) % current.clips.length;
  const clip = current.clips[safeIndex];
  current.mixer.stopAllAction();
  const action = current.mixer.clipAction(clip);
  action.reset().setLoop(THREE.LoopRepeat, Infinity).play();
  current.action = action;
  setHint(`Modelo: ${current.name} · clipe ${safeIndex}: ${clip.name || "animação"}`);
}

function play(name) {
  animationName = ORDER.includes(name) ? name : "normal";
  requestedAnimation = animationName;
  if (!current) return;

  if (current.mixer && current.clips.length > 0) {
    playClip(Math.max(0, ORDER.indexOf(animationName)));
    return;
  }

  current.preset = animationName;
  current.object.position.y = current.baseY;
  current.object.rotation.set(0, 0, 0);
  setHint(`Modelo: ${current.name} · animação: ${animationName}`);
}

function applyProcedural(time) {
  if (!current || current.mixer) return;
  const object = current.object;
  const baseY = current.baseY;
  const preset = current.preset || "normal";

  object.position.y = baseY;
  object.rotation.set(0, 0, 0);

  if (preset === "feliz") {
    object.position.y = baseY + Math.abs(Math.sin(time * 3)) * 0.12;
    object.rotation.y = Math.sin(time * 1.5) * 0.25;
  } else if (preset === "triste") {
    object.position.y = baseY - 0.05;
    object.rotation.x = 0.08;
    object.rotation.z = Math.sin(time * 0.8) * 0.04;
  } else if (preset === "andando") {
    object.position.y = baseY + Math.abs(Math.sin(time * 6)) * 0.06;
    object.rotation.z = Math.sin(time * 6) * 0.05;
    object.rotation.y = Math.sin(time * 1.2) * 0.1;
  } else if (preset === "brincando") {
    object.position.y = baseY + Math.abs(Math.sin(time * 4)) * 0.2;
    object.rotation.y = time * 1.2;
  } else {
    object.position.y = baseY + Math.sin(time * 1.5) * 0.03;
    object.rotation.y = Math.sin(time * 0.6) * 0.08;
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  const time = clock.elapsedTime;

  if (current?.mixer) current.mixer.update(dt);
  else applyProcedural(time);

  controls?.update();
  if (renderer && scene && camera) renderer.render(scene, camera);
}

async function load() {
  init();
  if (!ready) return;
  clear();

  try {
    const res = await fetch("/api/body");
    const data = await res.json();
    const meta = data.model;
    if (!meta) {
      setHint("Nenhum corpo 3D salvo. Abra 🧍 Corpo 3D para enviar um STL ou GLB.");
      return;
    }

    animationName = requestedAnimation || (ORDER.includes(meta.animation) ? meta.animation : "normal");
    const url = `/api/body/file?t=${Date.now()}`;

    if (meta.format === "stl") {
      new STLLoader().load(url, (geometry) => {
        geometry.computeVertexNormals();
        const material = new THREE.MeshStandardMaterial({
          color: 0x7dd3fc,
          metalness: 0.25,
          roughness: 0.45
        });
        const mesh = new THREE.Mesh(geometry, material);
        fit(mesh);
        scene.add(mesh);
        current = { type: "stl", name: meta.name, object: mesh, baseY: mesh.position.y };
        play(animationName);
      }, undefined, () => setHint("Não consegui carregar o STL."));
    } else {
      new GLTFLoader().load(url, (gltf) => {
        const root = gltf.scene;
        fit(root);
        scene.add(root);
        const clips = gltf.animations || [];
        const mixer = clips.length ? new THREE.AnimationMixer(root) : null;
        current = { type: "gltf", name: meta.name, object: root, baseY: root.position.y, mixer, clips };
        play(animationName);
      }, undefined, () => setHint("Não consegui carregar o GLB/GLTF."));
    }
  } catch (error) {
    setHint("3D indisponível agora.");
    console.warn("⚠️ Corpo 3D:", error.message);
  }
}

window.Body3D = {
  reload: () => {
    requestedAnimation = null;
    return load();
  },
  play,
  setAnimation: (name) => {
    animationName = name;
    play(name);
  },
  resize,
  hasModel: () => Boolean(current)
};

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", load);
else load();
