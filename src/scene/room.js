import * as THREE from 'three';
import { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildComputer, SCREEN } from './computer.js';
import * as props from './props.js';
import { contactTexture, viewTexture, woodTexture } from './textures.js';

const FOV = 30;
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

export function createRoom(stage, osElement, { onPick }) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.className = 'gl';

  const css = new CSS3DRenderer();
  css.domElement.className = 'css3d';
  stage.append(css.domElement, renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#17112b');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.13;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 80);

  /* ---- room shell ---- */
  const mesh = (geometry, material, x, y, z, parent = scene) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  mesh(new THREE.PlaneGeometry(60, 30), new THREE.MeshStandardMaterial({ color: '#4a3a78', roughness: 0.95 }), 0, 6, -4.6);
  const wood = woodTexture();
  wood.repeat.set(2, 1);
  const deskMat = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.48 });
  mesh(new THREE.BoxGeometry(24, 0.4, 9.4), deskMat, 0, -0.2, 0.3);

  const win = new THREE.Group();
  win.position.set(5.7, 5.5, -4.5);
  scene.add(win);
  const pane = mesh(new THREE.PlaneGeometry(5.6, 4.4), new THREE.MeshBasicMaterial({ map: viewTexture(), toneMapped: false }), 0, 0, 0.02, win);
  pane.receiveShadow = false;
  const frameMat = new THREE.MeshStandardMaterial({ color: '#e4dcea', roughness: 0.6 });
  for (const [w, h, x, y] of [[6, 0.2, 0, 2.3], [6, 0.2, 0, -2.3], [0.2, 4.8, -2.9, 0], [0.2, 4.8, 2.9, 0], [0.09, 4.4, 0, 0]]) {
    mesh(new THREE.BoxGeometry(w, h, 0.26), frameMat, x, y, 0.1, win).castShadow = true;
  }
  mesh(new THREE.BoxGeometry(6.5, 0.12, 0.6), frameMat, 0, -2.42, 0.25, win).castShadow = true;

  /* ---- things on the desk ---- */
  const computer = buildComputer();
  scene.add(computer.group);
  const shade = contactTexture();
  const place = (object, x, z, ry, shadow) => {
    object.position.set(x, 0, z);
    object.rotation.y = ry;
    scene.add(object);
    if (shadow) contact(x, z, shadow[0], shadow[1], ry);
    return object;
  };
  const contact = (x, z, w, d, ry = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }));
    m.rotation.set(-Math.PI / 2, 0, ry);
    m.position.set(x, 0.006 + scene.children.length * 0.00005, z);
    scene.add(m);
  };
  contact(0, -0.7, 7, 5.6);
  contact(-0.1, 2.98, 5.4, 2.3);
  contact(2.95, 2.95, 1, 1.4);

  const pickable = {
    taxi: place(props.taxi(), -3.75, 3.25, 0.5, [2.4, 1.5]),
    letters: place(props.letters(), -3.75, 1.5, 0.22, [2, 1.6]),
    chart: place(props.chartPage(), 4.35, 3.0, -0.16, [1.9, 2.3]),
    glasses: place(props.glasses(), 6.1, 3.0, -0.42, [2.3, 1.9]),
    coins: place(props.coins(), 3.65, 1.35, 0.3, [1, 1.2]),
    bread: place(props.bread(), 5.0, 0.3, -0.3, [2.2, 2.2]),
  };
  place(props.mug(), -5.35, 2.35, 2.5, [1.3, 1.3]);
  const lamp = props.lamp();
  place(lamp.group, -4.75, -0.5, 0.1, [2.2, 2.2]);
  for (const [name, object] of Object.entries(pickable)) object.userData.pick = name;

  /* ---- light ---- */
  const spot = new THREE.SpotLight('#ffc98a', 260, 26, 0.95, 0.7, 1.7);
  spot.position.set(0, -0.35, 0);
  lamp.head.add(spot);
  spot.target = lamp.target;
  const key = new THREE.SpotLight('#ffd3a0', 330, 40, 0.62, 0.8, 1.6);
  key.position.set(-7.5, 10, 9);
  key.target.position.set(0.3, 1, 0.8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 4;
  key.shadow.camera.far = 28;
  key.shadow.bias = -0.0012;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 5;
  scene.add(key, key.target);
  const dusk = new THREE.DirectionalLight('#a78bff', 1.1);
  dusk.position.set(8, 6, -1.5);
  scene.add(dusk);
  const rose = new THREE.PointLight('#ff7c74', 26, 12, 1.8);
  rose.position.set(5.6, 5, -2.6);
  scene.add(rose);
  const glow = new THREE.PointLight('#a99bff', 0, 7, 1.6);
  glow.position.set(0, 2.9, 2.2);
  scene.add(glow);

  /* ---- the desktop, as HTML placed on the screen ---- */
  const cssScene = new THREE.Scene();
  const holder = document.createElement('div');
  holder.className = 'crt';
  const osObject = new CSS3DObject(holder);
  cssScene.add(osObject);
  scene.updateMatrixWorld(true);
  const centre = computer.screen.getWorldPosition(new THREE.Vector3());
  osObject.position.copy(centre);

  /* ---- camera ---- */
  const poses = { room: null, screen: null };
  let mode = 'room';
  let fullscreen = false;
  let move = null;
  const at = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  let width = 1;
  let height = 1;

  function layout() {
    width = stage.clientWidth || innerWidth;
    height = stage.clientHeight || innerHeight;
    const aspect = width / height;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(width, height);
    css.setSize(width, height);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

    // Room: wide windows see the whole desk, tall ones the computer.
    const portrait = aspect < 0.9;
    const span = portrait ? 6.6 : THREE.MathUtils.clamp(8.6 * aspect, 10.5, 15.4);
    const dist = Math.max(span / (2 * tan * aspect), 8.3 / (2 * tan)) ;
    const look = portrait ? new THREE.Vector3(0.05, 2.0, 0.6) : new THREE.Vector3(0.35, 1.9, 0.5);
    const dir = new THREE.Vector3(portrait ? 0.1 : 0.07, 0.27, 1).normalize();
    poses.room = { pos: look.clone().addScaledVector(dir, dist), look };

    // Screen: straight on, with the monitor's frame still in view.
    const d = Math.max(SCREEN.h / 0.9, SCREEN.w / 0.93 / aspect) / (2 * tan);
    poses.screen = { pos: centre.clone().add(new THREE.Vector3(0, 0, d)), look: centre.clone() };

    // The HTML is laid out at the size it has when you sit at the screen,
    // so its text is drawn at 1:1 and stays sharp.
    const pxPerUnit = height / (2 * d * tan);
    let w = Math.round(SCREEN.w * pxPerUnit);
    fullscreen = w < 760 || SCREEN.h * pxPerUnit < 480;
    if (fullscreen) w = Math.max(w, 900);
    const h = Math.round((w * SCREEN.h) / SCREEN.w);
    holder.style.width = `${w}px`;
    holder.style.height = `${h}px`;
    osObject.scale.setScalar(SCREEN.w / w);
    if (!move) settle();
    render();
  }

  function settle() {
    at.pos.copy(poses[mode].pos);
    at.look.copy(poses[mode].look);
  }

  function go(next, instant = false) {
    if (next === mode && !move) return Promise.resolve();
    mode = next;
    if (reduced.matches || instant) {
      move?.done();
      move = null;
      settle();
      render();
      return Promise.resolve();
    }
    move?.done();
    return new Promise((done) => {
      move = { from: { pos: at.pos.clone(), look: at.look.clone() }, start: performance.now(), time: 1500, done };
      wake();
    });
  }

  /* ---- power ---- */
  function setPower(on) {
    computer.led.material.emissiveIntensity = on ? 2.4 : 0;
    computer.power.position.z = on ? 0.0 : 0.03;
    glow.intensity = on ? 9 : 0;
    wake();
  }

  /* ---- picking ---- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const targets = [...Object.values(pickable), computer.group];
  function hit(event) {
    const r = stage.getBoundingClientRect();
    ndc.set(((event.clientX - r.left) / r.width) * 2 - 1, -((event.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const first = ray.intersectObjects(targets, true)[0];
    if (!first) return null;
    let o = first.object;
    while (o && !o.userData.pick) o = o.parent;
    return o ? o.userData.pick : 'computer';
  }
  let hover = null;
  stage.addEventListener('pointermove', (event) => {
    if (mode !== 'room' || event.pointerType === 'touch') return;
    pointer.x = event.clientX / width - 0.5;
    pointer.y = event.clientY / height - 0.5;
    const next = hit(event);
    stage.style.cursor = next ? 'pointer' : '';
    if (next !== hover) {
      hover = next;
      stage.dispatchEvent(new CustomEvent('hoverobject', { detail: hover }));
    }
    wake();
  });
  stage.addEventListener('click', (event) => {
    if (mode !== 'room' || move) return;
    const what = hit(event);
    if (what) onPick(what);
  });

  // Screen position just above an object, for its label.
  const box = new THREE.Box3();
  const anchors = Object.fromEntries(Object.entries(pickable).map(([name, object]) => {
    box.setFromObject(object);
    const p = box.getCenter(new THREE.Vector3());
    p.y = box.max.y + 0.12;
    return [name, p];
  }));
  const tmp = new THREE.Vector3();
  function project(name) {
    tmp.copy(anchors[name]).project(camera);
    return { x: (tmp.x * 0.5 + 0.5) * width, y: (-tmp.y * 0.5 + 0.5) * height };
  }

  /* ---- drawing: only while something is changing ---- */
  let raf = 0;
  const afterRender = [];
  function render() {
    camera.position.copy(at.pos);
    camera.position.x += pointer.sx * 1.1;
    camera.position.y -= pointer.sy * 0.6;
    camera.lookAt(at.look);
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
    css.render(cssScene, camera);
    for (const f of afterRender) f();
  }
  function frame(now) {
    raf = 0;
    let busy = false;
    if (move) {
      const t = Math.min(1, (now - move.start) / move.time);
      const k = ease(Math.max(0, t));
      at.pos.lerpVectors(move.from.pos, poses[mode].pos, k);
      at.look.lerpVectors(move.from.look, poses[mode].look, k);
      busy = true;
      if (t >= 1) {
        const { done } = move;
        move = null;
        done();
      }
    }
    const still = mode === 'screen' || reduced.matches;
    const tx = still ? 0 : pointer.x;
    const ty = still ? 0 : pointer.y;
    pointer.sx += (tx - pointer.sx) * 0.08;
    pointer.sy += (ty - pointer.sy) * 0.08;
    if (Math.abs(tx - pointer.sx) + Math.abs(ty - pointer.sy) > 0.0008) busy = true;
    else {
      pointer.sx = tx;
      pointer.sy = ty;
    }
    render();
    if (busy) wake();
  }
  function wake() {
    if (!raf) raf = requestAnimationFrame(frame);
  }

  holder.append(osElement);
  renderer.shadowMap.needsUpdate = true;
  layout();
  addEventListener('resize', layout);

  return {
    go,
    setPower,
    project,
    holder,
    onRender: (f) => afterRender.push(f),
    refresh: () => { renderer.shadowMap.needsUpdate = true; render(); },
    get mode() { return mode; },
    get needsFullscreen() { return fullscreen; },
  };
}
