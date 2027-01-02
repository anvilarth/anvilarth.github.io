import * as THREE from './vendor/three.module.min.js';
import { loadCityBinary } from './loader.js';
import {
  createSkyDome,
  createArchMaterial,
  createTerrainMaterial,
  createWaterMaterial,
  createRoadMaterial
} from './shaders.js';
import { buildAllLandmarks } from './landmarks.js';

const PRESETS = {
  sunset: {
    sunDir: [-0.74, 0.21, -0.64],
    sunColor: '#ffd094',
    sunIntensity: 3.10,
    hemiSky: '#9fb4d4',
    hemiGround: '#4a4035',
    hemiIntensity: 1.12,
    zenith: '#3b5f94',
    midSky: '#8094b4',
    horizon: '#efc198',
    cloudLit: '#ffe7c7',
    cloudShade: '#747a96',
    fogColor: '#ddb89d',
    fogDensity: 0.00027,
    night: 0.05,
    exposure: 1.06
  },
  day: {
    sunDir: [-0.48, 0.72, -0.50],
    sunColor: '#fff6e8',
    sunIntensity: 2.75,
    hemiSky: '#92bee8',
    hemiGround: '#5a564c',
    hemiIntensity: 1.18,
    zenith: '#2c6cb8',
    midSky: '#6fa4d8',
    horizon: '#c8def2',
    cloudLit: '#ffffff',
    cloudShade: '#9db1c7',
    fogColor: '#c9dceb',
    fogDensity: 0.00024,
    night: 0.0,
    exposure: 1.02
  },
  twilight: {
    sunDir: [-0.82, 0.07, -0.56],
    sunColor: '#f09468',
    sunIntensity: 1.25,
    hemiSky: '#586fa6',
    hemiGround: '#242533',
    hemiIntensity: 0.88,
    zenith: '#142246',
    midSky: '#394670',
    horizon: '#b8766c',
    cloudLit: '#e6987e',
    cloudShade: '#353e5e',
    fogColor: '#4e4f6e',
    fogDensity: 0.00034,
    night: 0.82,
    exposure: 1.12
  },
  night: {
    sunDir: [0.35, 0.42, 0.82],
    sunColor: '#8eaad9',
    sunIntensity: 0.58,
    hemiSky: '#28395e',
    hemiGround: '#13131b',
    hemiIntensity: 0.62,
    zenith: '#070c1a',
    midSky: '#111d36',
    horizon: '#223254',
    cloudLit: '#324569',
    cloudShade: '#0d1424',
    fogColor: '#152038',
    fogDensity: 0.00038,
    night: 1.0,
    exposure: 1.08
  }
};

const WEATHER = {
  clear: { fogMul: 1.0, cloud: 0.66, snow: 0.0 },
  mist: { fogMul: 1.85, cloud: 0.74, snow: 0.0 },
  snow: { fogMul: 1.55, cloud: 0.78, snow: 0.92 }
};

function buildTerrainMesh(city, mat) {
  const N = city.gridN;
  const size = city.halfSize * 2;
  const geo = new THREE.PlaneGeometry(size, size, N - 1, N - 1);
  geo.rotateX(-Math.PI * 0.5);
  const pos = geo.attributes.position;
  const colors = new Float32Array(N * N * 3);
  const palette = [
    [0.44, 0.43, 0.37],
    [0.27, 0.40, 0.22],
    [0.14, 0.20, 0.22],
    [0.49, 0.46, 0.40]
  ];
  for (let i = 0; i < N * N; i++) {
    pos.setY(i, city.heights[i]);
    const c = palette[city.mask[i]] || palette[0];
    colors[i * 3] = c[0];
    colors[i * 3 + 1] = c[1];
    colors[i * 3 + 2] = c[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

function buildArchMesh(data, mat) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(data.pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(data.norm, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(data.uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(data.col, 3));
  geo.setAttribute('aMeta', new THREE.BufferAttribute(data.meta, 2));
  geo.setIndex(new THREE.BufferAttribute(data.index, 1));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildRoadMesh(data, mat) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(data.pos, 3));
  const count = data.pos.length / 3;
  const cols = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const cls = data.info[i * 3];
    const bflag = data.info[i * 3 + 1];
    let r = 0.30, g = 0.30, b = 0.31;
    if (bflag === 2) {
      r = 0.54; g = 0.50; b = 0.45;
    } else if (cls === 0) {
      r = 0.24; g = 0.24; b = 0.26;
    } else if (cls === 4) {
      r = 0.52; g = 0.47; b = 0.40;
    } else if (cls >= 3) {
      r = 0.35; g = 0.34; b = 0.33;
    }
    cols[i * 3] = r;
    cols[i * 3 + 1] = g;
    cols[i * 3 + 2] = b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.setIndex(new THREE.BufferAttribute(data.index, 1));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

function makeClusterCrownGeo() {
  const lobes = [
    [0, 5.2, 0, 2.9, 3.0, 2.9],
    [-1.7, 4.4, 1.1, 2.2, 2.1, 2.2],
    [1.8, 4.6, -0.9, 2.3, 2.2, 2.3],
    [0.4, 6.9, 0.5, 2.1, 2.0, 2.1],
    [-0.9, 5.0, -1.6, 2.0, 1.9, 2.0]
  ];
  const base = new THREE.IcosahedronGeometry(1, 0).toNonIndexed();
  const bPos = base.attributes.position.array;
  const bNrm = base.attributes.normal.array;
  const per = bPos.length;
  const pos = new Float32Array(per * lobes.length);
  const nrm = new Float32Array(per * lobes.length);
  for (let l = 0; l < lobes.length; l++) {
    const [ox, oy, oz, sx, sy, sz] = lobes[l];
    const off = l * per;
    for (let i = 0; i < per; i += 3) {
      pos[off + i] = bPos[i] * sx + ox;
      pos[off + i + 1] = bPos[i + 1] * sy + oy;
      pos[off + i + 2] = bPos[i + 2] * sz + oz;
      nrm[off + i] = bNrm[i];
      nrm[off + i + 1] = bNrm[i + 1];
      nrm[off + i + 2] = bNrm[i + 2];
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return geo;
}

function buildTrees(treesArr, sharedUniforms) {
  const count = treesArr.length / 4;
  const trunkGeo = new THREE.CylinderGeometry(0.26, 0.42, 3.0, 5);
  trunkGeo.translate(0, 1.5, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4d3a2c', roughness: 0.95 });

  const crownGeo = makeClusterCrownGeo();
  const crownMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88, metalness: 0.0 });
  crownMat.onBeforeCompile = (shader) => {
    shader.uniforms.uSnow = sharedUniforms.uSnow;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vCrownY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrownY = position.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSnow;\nvarying float vCrownY;')
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\nfloat topMix = smoothstep(3.0, 8.2, vCrownY);\ndiffuseColor.rgb *= mix(0.62, 1.24, topMix);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.89, 0.92, 0.96), uSnow * topMix * 0.78);'
      );
  };

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, count);
  crowns.castShadow = true;
  crowns.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const tints = ['#3b622b', '#4d7330', '#315326', '#5e7c33', '#6f7e38', '#526c2d'];
  for (let i = 0; i < count; i++) {
    const x = treesArr[i * 4];
    const y = treesArr[i * 4 + 1];
    const z = treesArr[i * 4 + 2];
    const sc = treesArr[i * 4 + 3];
    dummy.position.set(x, y - 0.3, z);
    dummy.rotation.set(0, (i * 2.39996) % 6.283, 0);
    dummy.scale.set(sc, sc * (0.88 + (i % 5) * 0.06), sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    crowns.setMatrixAt(i, dummy.matrix);
    col.set(tints[i % tints.length]);
    crowns.setColorAt(i, col);
  }
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  crowns.instanceColor.needsUpdate = true;
  const g = new THREE.Group();
  g.add(trunks, crowns);
  return g;
}

function buildSnowSystem() {
  const count = 3600;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 320;
    pos[i * 3 + 1] = Math.random() * 140;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 320;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: '#ffffff',
    size: 1.4,
    transparent: true,
    opacity: 0.72,
    depthWrite: false
  });
  const pts = new THREE.Points(geo, mat);
  pts.visible = false;
  pts.frustumCulled = false;
  return pts;
}

function makeTour(city) {
  const find = (re, fb) => city.search.find((s) => re.test(s.lo)) || fb;
  const cath = city.landmarks.find((l) => l.kind === 0) || { x: 312, y: 45, z: -360 };
  const kost = city.landmarks.find((l) => l.kind === 1) || { x: 240, y: 55, z: 1350 };
  const grom = find(/громовая башня/, { x: -370, y: 65, z: 610 });
  const lop = find(/лопатинский сад/, { x: -700, y: 55, z: 300 });
  const orel = find(/башня орёл/, { x: 1015, y: 45, z: -105 });

  return [
    {
      title: 'Успенский собор над Днепром',
      sub: 'Закатный облёт Соборной горы, пяти золотых куполов и долины Днепра',
      duration: 6.0,
      from: new THREE.Vector3(cath.x - 420, cath.y + 82, cath.z - 540),
      to: new THREE.Vector3(cath.x - 140, cath.y + 62, cath.z - 220),
      lookFrom: new THREE.Vector3(cath.x + 20, cath.y + 22, cath.z + 10),
      lookTo: new THREE.Vector3(cath.x + 15, cath.y + 30, cath.z + 10)
    },
    {
      title: 'Соборная гора и мосты',
      sub: 'Вид вдоль золотых куполов на изгиб Днепра и старые кварталы',
      duration: 5.5,
      from: new THREE.Vector3(cath.x + 210, cath.y + 64, cath.z - 165),
      to: new THREE.Vector3(cath.x + 260, cath.y + 78, cath.z + 210),
      lookFrom: new THREE.Vector3(cath.x, cath.y + 26, cath.z),
      lookTo: new THREE.Vector3(cath.x - 130, cath.y + 8, cath.z - 140)
    },
    {
      title: 'Смоленская крепостная стена',
      sub: 'Кирпичные башни и зубцы стены на крутых восточных холмах',
      duration: 5.5,
      from: new THREE.Vector3(orel.x + 210, orel.y + 68, orel.z - 260),
      to: new THREE.Vector3(orel.x + 150, orel.y + 52, orel.z + 210),
      lookFrom: new THREE.Vector3(orel.x - 10, orel.y + 12, orel.z - 20),
      lookTo: new THREE.Vector3(orel.x - 35, orel.y + 12, orel.z + 170)
    },
    {
      title: 'Громовая башня и Лопатинский сад',
      sub: 'Историческое кольцо крепости, пруд и зелёные бульвары центра',
      duration: 5.5,
      from: new THREE.Vector3(grom.x + 190, grom.y + 60, grom.z + 210),
      to: new THREE.Vector3(lop.x - 120, lop.y + 70, lop.z + 230),
      lookFrom: new THREE.Vector3(grom.x, grom.y + 14, grom.z),
      lookTo: new THREE.Vector3(lop.x + 60, lop.y + 10, lop.z - 50)
    },
    {
      title: 'Смоленск 1:1 на закате',
      sub: 'Костёл Непорочного Зачатия, холмы и панорама всего города',
      duration: 5.5,
      from: new THREE.Vector3(kost.x - 155, kost.y + 56, kost.z + 210),
      to: new THREE.Vector3(cath.x - 340, cath.y + 110, cath.z + 420),
      lookFrom: new THREE.Vector3(kost.x, kost.y + 22, kost.z),
      lookTo: new THREE.Vector3(cath.x, cath.y + 24, cath.z)
    }
  ];
}

async function init() {
  const canvas = document.getElementById('c');
  const loadEl = document.getElementById('load');
  const barEl = document.getElementById('bar');
  const stEl = document.getElementById('st');
  const noteEl = document.getElementById('note');
  const noteTitle = document.getElementById('nt');
  const noteSub = document.getElementById('ns');

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2('#d99e78', 0.00040);
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 1.0, 9000);

  const city = await loadCityBinary('./smolensk.bin', (got, tot) => {
    const pct = tot ? Math.min(100, (got / tot) * 100) : 50;
    barEl.style.width = `${pct.toFixed(1)}%`;
    stEl.textContent = `Загружаю Смоленск 1:1 — ${(got / 1e6).toFixed(1)} МБ`;
  });
  stEl.textContent = 'Собираю 3D-город...';

  const sharedUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.74, 0.22, -0.63).normalize() },
    uSunColor: { value: new THREE.Color('#ffbf78') },
    uHorizon: { value: new THREE.Color('#ec9c66') },
    uZenith: { value: new THREE.Color('#2c4a76') },
    uFogColor: { value: new THREE.Color('#d99e78') },
    uFogDensity: { value: 0.00040 },
    uNight: { value: 0.06 },
    uSnow: { value: 0.0 }
  };

  const sky = createSkyDome();
  scene.add(sky.mesh);

  const sun = new THREE.DirectionalLight('#ffbf78', 3.15);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 2600;
  const sc = 780;
  sun.shadow.camera.left = -sc;
  sun.shadow.camera.right = sc;
  sun.shadow.camera.top = sc;
  sun.shadow.camera.bottom = -sc;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.8;
  scene.add(sun);
  scene.add(sun.target);

  const hemi = new THREE.HemisphereLight('#c69888', '#3d342c', 1.05);
  scene.add(hemi);

  scene.add(buildTerrainMesh(city, createTerrainMaterial(sharedUniforms)));
  const archMat = createArchMaterial(sharedUniforms);
  scene.add(buildArchMesh(city.buildings, archMat));
  scene.add(buildArchMesh(city.walls, archMat));

  const waterGeo = new THREE.BufferGeometry();
  waterGeo.setAttribute('position', new THREE.BufferAttribute(city.water.pos, 3));
  waterGeo.setIndex(new THREE.BufferAttribute(city.water.index, 1));
  const waterMesh = new THREE.Mesh(waterGeo, createWaterMaterial(sharedUniforms));
  scene.add(waterMesh);

  scene.add(buildRoadMesh(city.roads, createRoadMaterial()));
  scene.add(buildTrees(city.trees, sharedUniforms));
  const landmarkGroup = buildAllLandmarks(city.landmarks);
  scene.add(landmarkGroup);

  const snowPts = buildSnowSystem();
  scene.add(snowPts);

  const tour = makeTour(city);
  const totalTourDur = tour.reduce((a, s) => a + s.duration, 0);

  const ctrl = {
    mode: 'fly',
    preset: 'sunset',
    weather: 'clear',
    pos: tour[0].from.clone(),
    yaw: 0,
    pitch: -0.22,
    vel: new THREE.Vector3(),
    keys: new Set(),
    drag: false,
    lastX: 0,
    lastY: 0,
    tourT: 0,
    flyAnim: null,
    manualRender: false
  };

  function lookAtPoint(from, target) {
    ctrl.pos.copy(from);
    const d = target.clone().sub(from).normalize();
    ctrl.yaw = Math.atan2(-d.x, -d.z);
    ctrl.pitch = Math.asin(Math.max(-0.98, Math.min(0.98, d.y)));
  }
  lookAtPoint(tour[0].from, tour[0].lookFrom);

  function applyAtmosphere() {
    const p = PRESETS[ctrl.preset];
    const w = WEATHER[ctrl.weather];
    const sd = new THREE.Vector3(...p.sunDir).normalize();
    sharedUniforms.uSunDir.value.copy(sd);
    sharedUniforms.uSunColor.value.set(p.sunColor);
    sharedUniforms.uHorizon.value.set(p.horizon);
    sharedUniforms.uZenith.value.set(p.zenith);
    sharedUniforms.uFogColor.value.set(p.fogColor);
    sharedUniforms.uFogDensity.value = p.fogDensity * w.fogMul;
    sharedUniforms.uNight.value = p.night;
    sharedUniforms.uSnow.value = w.snow;

    sky.uniforms.uSunDir.value.copy(sd);
    sky.uniforms.uZenith.value.set(p.zenith);
    sky.uniforms.uMidSky.value.set(p.midSky);
    sky.uniforms.uHorizon.value.set(p.horizon);
    sky.uniforms.uSunColor.value.set(p.sunColor);
    sky.uniforms.uCloudLit.value.set(p.cloudLit);
    sky.uniforms.uCloudShade.value.set(p.cloudShade);
    sky.uniforms.uNight.value = p.night;
    sky.uniforms.uCloudCover.value = w.cloud;
    for (const ul of landmarkGroup.userData.uplights || []) {
      ul.intensity = p.night * 280.0;
    }

    sun.color.set(p.sunColor);
    sun.intensity = p.sunIntensity * (ctrl.weather === 'snow' ? 0.72 : 1.0);
    hemi.color.set(p.hemiSky);
    hemi.groundColor.set(p.hemiGround);
    hemi.intensity = p.hemiIntensity;
    fog.color.set(p.fogColor);
    fog.density = p.fogDensity * w.fogMul;
    renderer.toneMappingExposure = p.exposure;
    snowPts.visible = ctrl.weather === 'snow';
  }
  applyAtmosphere();

  function setMode(m) {
    ctrl.mode = m;
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
    if (m === 'walk') {
      const gy = city.sampleTerrain(ctrl.pos.x, ctrl.pos.z);
      ctrl.pos.y = Math.max(gy, 0.5) + 2.4;
      ctrl.pitch = Math.max(-0.35, Math.min(0.45, ctrl.pitch));
    }
    if (m === 'tour') {
      ctrl.tourT = 0;
      noteEl.classList.add('on');
    } else {
      noteEl.classList.remove('on');
    }
  }

  function flyTo(x, y, z, title) {
    if (ctrl.mode === 'tour') setMode('fly');
    const target = new THREE.Vector3(x, y + 18, z);
    const dest = new THREE.Vector3(x - 160, y + 85, z - 160);
    ctrl.flyAnim = {
      t: 0,
      dur: 1.4,
      from: ctrl.pos.clone(),
      to: dest,
      target
    };
    if (title) {
      noteTitle.textContent = title;
      noteSub.textContent = 'Смоленск 1:1';
      noteEl.classList.add('on');
      clearTimeout(ctrl.noteTimer);
      ctrl.noteTimer = setTimeout(() => {
        if (ctrl.mode !== 'tour') noteEl.classList.remove('on');
      }, 3600);
    }
  }

  document.querySelectorAll('[data-mode]').forEach((b) =>
    b.addEventListener('click', () => setMode(b.dataset.mode))
  );
  document.querySelectorAll('[data-time]').forEach((b) =>
    b.addEventListener('click', () => {
      ctrl.preset = b.dataset.time;
      document.querySelectorAll('[data-time]').forEach((x) => x.classList.toggle('on', x === b));
      applyAtmosphere();
    })
  );
  document.querySelectorAll('[data-weather]').forEach((b) =>
    b.addEventListener('click', () => {
      ctrl.weather = b.dataset.weather;
      document.querySelectorAll('[data-weather]').forEach((x) => x.classList.toggle('on', x === b));
      applyAtmosphere();
    })
  );

  const quickBar = document.getElementById('quick');
  const quickTargets = [
    ['Соборная гора', /собор успения/i],
    ['Громовая башня', /громовая башня/i],
    ['Башня Орёл', /башня орёл/i],
    ['Лопатинский сад', /лопатинский сад/i],
    ['Сад Блонье', /сад блонье/i],
    ['Костёл', /костёл/i]
  ];
  for (const [label, re] of quickTargets) {
    const hit = city.search.find((s) => re.test(s.name));
    if (!hit) continue;
    const btn = document.createElement('button');
    btn.className = 'pill';
    btn.textContent = label;
    btn.addEventListener('click', () => flyTo(hit.x, hit.y, hit.z, hit.name));
    quickBar.appendChild(btn);
  }

  const qInput = document.getElementById('q');
  const resBox = document.getElementById('res');
  qInput.addEventListener('input', () => {
    const v = qInput.value.trim().toLowerCase();
    if (v.length < 2) {
      resBox.classList.remove('on');
      return;
    }
    const hits = city.search.filter((s) => s.lo.includes(v)).slice(0, 12);
    resBox.innerHTML = '';
    if (!hits.length) {
      const i = document.createElement('i');
      i.textContent = 'Ничего не найдено';
      resBox.appendChild(i);
    } else {
      for (const h of hits) {
        const b = document.createElement('button');
        b.textContent = h.name;
        b.addEventListener('click', () => {
          flyTo(h.x, h.y, h.z, h.name);
          resBox.classList.remove('on');
          qInput.value = h.name;
        });
        resBox.appendChild(b);
      }
    }
    resBox.classList.add('on');
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#search')) resBox.classList.remove('on');
  });

  window.addEventListener('keydown', (e) => {
    if (document.activeElement === qInput) return;
    ctrl.keys.add(e.code);
    if (e.code === 'KeyT') setMode(ctrl.mode === 'tour' ? 'fly' : 'tour');
  });
  window.addEventListener('keyup', (e) => ctrl.keys.delete(e.code));

  canvas.addEventListener('pointerdown', (e) => {
    if (ctrl.mode === 'tour') setMode('fly');
    ctrl.drag = true;
    ctrl.lastX = e.clientX;
    ctrl.lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!ctrl.drag) return;
    const dx = e.clientX - ctrl.lastX;
    const dy = e.clientY - ctrl.lastY;
    ctrl.lastX = e.clientX;
    ctrl.lastY = e.clientY;
    ctrl.yaw -= dx * 0.0042;
    ctrl.pitch = Math.max(-1.42, Math.min(1.42, ctrl.pitch - dy * 0.0042));
  });
  const endDrag = () => { ctrl.drag = false; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', (e) => {
    if (ctrl.mode === 'tour') setMode('fly');
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(ctrl.pitch, ctrl.yaw, 0, 'YXZ'));
    ctrl.pos.addScaledVector(dir, -e.deltaY * 0.35);
  }, { passive: true });

  let recorder = null;
  let recChunks = [];
  const recBtn = document.getElementById('rec');
  recBtn.addEventListener('click', () => {
    if (recorder && recorder.state === 'recording') {
      recorder.stop();
      recBtn.classList.remove('on');
      recBtn.textContent = 'Записать видео';
      return;
    }
    if (typeof MediaRecorder === 'undefined') return;
    setMode('tour');
    const stream = canvas.captureStream(30);
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
    recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 10_000_000 });
    recChunks = [];
    recorder.ondataavailable = (ev) => { if (ev.data.size) recChunks.push(ev.data); };
    recorder.onstop = () => {
      const url = URL.createObjectURL(new Blob(recChunks, { type: mime }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `smolensk-3d-${ctrl.preset}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    };
    recorder.start();
    recBtn.classList.add('on');
    recBtn.textContent = 'Стоп ●';
  });

  function sampleTour(tSec) {
    let acc = 0;
    const tMod = ((tSec % totalTourDur) + totalTourDur) % totalTourDur;
    for (const seg of tour) {
      if (tMod <= acc + seg.duration) {
        const u = (tMod - acc) / seg.duration;
        const s = u * u * (3 - 2 * u);
        const pos = seg.from.clone().lerp(seg.to, s);
        const look = seg.lookFrom.clone().lerp(seg.lookTo, s);
        return { pos, look, title: seg.title, sub: seg.sub };
      }
      acc += seg.duration;
    }
    return { pos: tour[0].from.clone(), look: tour[0].lookFrom.clone(), title: tour[0].title, sub: tour[0].sub };
  }

  function updateSunTarget() {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const focus = camera.position.clone().addScaledVector(dir, Math.min(350, Math.max(80, camera.position.y * 2.0)));
    focus.y = Math.max(0, Math.min(60, focus.y));
    sun.target.position.copy(focus);
    sun.position.copy(focus).addScaledVector(sharedUniforms.uSunDir.value, 950);
    sky.mesh.position.copy(camera.position);
  }

  function renderFrame(dt) {
    sharedUniforms.uTime.value += dt;
    sky.uniforms.uTime.value = sharedUniforms.uTime.value;

    if (ctrl.flyAnim) {
      ctrl.flyAnim.t += dt;
      const u = Math.min(1, ctrl.flyAnim.t / ctrl.flyAnim.dur);
      const s = u * u * (3 - 2 * u);
      const p = ctrl.flyAnim.from.clone().lerp(ctrl.flyAnim.to, s);
      lookAtPoint(p, ctrl.flyAnim.target);
      if (u >= 1) ctrl.flyAnim = null;
    } else if (ctrl.mode === 'tour') {
      ctrl.tourT += dt;
      const shot = sampleTour(ctrl.tourT);
      lookAtPoint(shot.pos, shot.look);
      if (noteTitle.textContent !== shot.title) {
        noteTitle.textContent = shot.title;
        noteSub.textContent = shot.sub;
      }
    } else {
      const speed = ctrl.mode === 'walk' ? 22 : (ctrl.keys.has('ShiftLeft') || ctrl.keys.has('ShiftRight') ? 260 : 110);
      const fwd = new THREE.Vector3(-Math.sin(ctrl.yaw), 0, -Math.cos(ctrl.yaw));
      const right = new THREE.Vector3(Math.cos(ctrl.yaw), 0, -Math.sin(ctrl.yaw));
      if (ctrl.mode === 'fly') {
        fwd.set(0, 0, -1).applyEuler(new THREE.Euler(ctrl.pitch, ctrl.yaw, 0, 'YXZ'));
      }
      if (ctrl.keys.has('KeyW') || ctrl.keys.has('ArrowUp')) ctrl.pos.addScaledVector(fwd, speed * dt);
      if (ctrl.keys.has('KeyS') || ctrl.keys.has('ArrowDown')) ctrl.pos.addScaledVector(fwd, -speed * dt);
      if (ctrl.keys.has('KeyD') || ctrl.keys.has('ArrowRight')) ctrl.pos.addScaledVector(right, speed * dt);
      if (ctrl.keys.has('KeyA') || ctrl.keys.has('ArrowLeft')) ctrl.pos.addScaledVector(right, -speed * dt);
      if (ctrl.mode === 'fly') {
        if (ctrl.keys.has('Space') || ctrl.keys.has('KeyE')) ctrl.pos.y += speed * 0.7 * dt;
        if (ctrl.keys.has('KeyQ') || ctrl.keys.has('ControlLeft')) ctrl.pos.y -= speed * 0.7 * dt;
        const gy = city.sampleTerrain(ctrl.pos.x, ctrl.pos.z);
        ctrl.pos.y = Math.max(Math.max(gy, 0) + 4.0, Math.min(720, ctrl.pos.y));
      } else {
        const gy = city.sampleTerrain(ctrl.pos.x, ctrl.pos.z);
        ctrl.pos.y = Math.max(gy, 0.5) + 2.4;
      }
      const lim = city.halfSize - 60;
      ctrl.pos.x = Math.max(-lim, Math.min(lim, ctrl.pos.x));
      ctrl.pos.z = Math.max(-lim, Math.min(lim, ctrl.pos.z));
    }

    camera.position.copy(ctrl.pos);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = ctrl.yaw;
    camera.rotation.x = ctrl.pitch;
    updateSunTarget();

    if (snowPts.visible) {
      snowPts.position.set(camera.position.x, Math.max(0, camera.position.y - 45), camera.position.z);
      const arr = snowPts.geometry.attributes.position.array;
      for (let i = 1; i < arr.length; i += 3) {
        arr[i] -= 14 * dt;
        if (arr[i] < 0) arr[i] = 140;
      }
      snowPts.geometry.attributes.position.needsUpdate = true;
    }

    renderer.render(scene, camera);
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  window.__smolensk = {
    city,
    tour,
    totalTourDur,
    setPreset(name) {
      ctrl.preset = name;
      applyAtmosphere();
      document.querySelectorAll('[data-time]').forEach((x) => x.classList.toggle('on', x.dataset.time === name));
    },
    setWeather(name) {
      ctrl.weather = name;
      applyAtmosphere();
      document.querySelectorAll('[data-weather]').forEach((x) => x.classList.toggle('on', x.dataset.weather === name));
    },
    setHudVisible(v) {
      document.body.classList.toggle('clean', !v);
    },
    setCamera(fx, fy, fz, tx, ty, tz) {
      ctrl.mode = 'fly';
      ctrl.flyAnim = null;
      lookAtPoint(new THREE.Vector3(fx, fy, fz), new THREE.Vector3(tx, ty, tz));
      renderFrame(0.016);
    },
    renderTourAt(tSec) {
      loadEl.style.display = 'none';
      ctrl.manualRender = true;
      ctrl.mode = 'tour';
      ctrl.tourT = tSec;
      const shot = sampleTour(tSec);
      lookAtPoint(shot.pos, shot.look);
      noteTitle.textContent = shot.title;
      noteSub.textContent = shot.sub;
      noteEl.classList.add('on');
      sharedUniforms.uTime.value = tSec;
      sky.uniforms.uTime.value = tSec;
      camera.position.copy(ctrl.pos);
      camera.rotation.order = 'YXZ';
      camera.rotation.y = ctrl.yaw;
      camera.rotation.x = ctrl.pitch;
      updateSunTarget();
      renderer.render(scene, camera);
      return { title: shot.title, sub: shot.sub };
    }
  };

  loadEl.classList.add('off');
  document.body.classList.add('play');

  let prev = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    if (ctrl.manualRender) return;
    const dt = Math.min(0.05, (now - prev) * 0.001);
    prev = now;
    renderFrame(dt);
  }
  requestAnimationFrame(loop);
}

init().catch((err) => {
  const st = document.getElementById('st');
  if (st) st.textContent = 'Ошибка загрузки: ' + err.message;
  console.error(err);
});
