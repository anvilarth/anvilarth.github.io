import * as THREE from './vendor/three.module.min.js';

function makeOnionDome(radius, height, mat) {
  const pts = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let r;
    if (t < 0.18) {
      r = radius * (0.72 + t / 0.18 * 0.28);
    } else if (t < 0.55) {
      const k = (t - 0.18) / 0.37;
      r = radius * (1.0 + Math.sin(k * Math.PI) * 0.18 - k * 0.12);
    } else {
      const k = (t - 0.55) / 0.45;
      r = radius * 0.88 * Math.pow(1.0 - k, 1.65);
    }
    pts.push(new THREE.Vector2(Math.max(0.01, r), t * height));
  }
  const geo = new THREE.LatheGeometry(pts, 20);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function makeCross(scale, mat) {
  const g = new THREE.Group();
  const v = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * scale, 0.09 * scale, 3.4 * scale, 6), mat);
  v.position.y = 1.7 * scale;
  const h1 = new THREE.Mesh(new THREE.BoxGeometry(1.5 * scale, 0.16 * scale, 0.16 * scale), mat);
  h1.position.y = 2.45 * scale;
  const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.85 * scale, 0.13 * scale, 0.13 * scale), mat);
  h2.position.y = 1.15 * scale;
  h2.rotation.z = 0.28;
  g.add(v, h1, h2);
  return g;
}

function buildAssumptionCathedral(lm, mats) {
  const g = new THREE.Group();
  g.position.set(lm.x, lm.y - 2.0, lm.z);
  g.rotation.y = lm.yaw;

  const terrace = new THREE.Mesh(new THREE.BoxGeometry(58, 7, 68), mats.whiteStone);
  terrace.position.y = 3.5;
  terrace.castShadow = true;
  terrace.receiveShadow = true;
  g.add(terrace);

  const lower = new THREE.Mesh(new THREE.BoxGeometry(36, 23, 46), mats.turquoise);
  lower.position.y = 18.5;
  lower.castShadow = true;
  lower.receiveShadow = true;
  g.add(lower);

  const upper = new THREE.Mesh(new THREE.BoxGeometry(30, 14, 34), mats.turquoise);
  upper.position.y = 36;
  upper.castShadow = true;
  upper.receiveShadow = true;
  g.add(upper);

  for (let side = -1; side <= 1; side += 2) {
    for (let i = -3; i <= 3; i++) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(1.2, 24, 1.4), mats.whiteTrim);
      pil.position.set(side * 18.2, 19, i * 6.5);
      g.add(pil);
      if (i < 3) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.2, 2.4), mats.darkGlass);
        win.position.set(side * 18.1, 21.5, i * 6.5 + 3.25);
        g.add(win);
        const win2 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.2, 2.2), mats.darkGlass);
        win2.position.set(side * 18.1, 13.0, i * 6.5 + 3.25);
        g.add(win2);
      }
    }
    for (let i = -2; i <= 2; i++) {
      const pilF = new THREE.Mesh(new THREE.BoxGeometry(1.4, 24, 1.2), mats.whiteTrim);
      pilF.position.set(i * 7.2, 19, side * 23.2);
      g.add(pilF);
    }
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.5, 1.6, 16, 1, false, 0, Math.PI), mats.whiteTrim);
    ped.rotation.z = Math.PI * 0.5;
    ped.rotation.y = side > 0 ? 0 : Math.PI;
    ped.position.set(side * 17.6, 30, 0);
    g.add(ped);
  }

  const cornice1 = new THREE.Mesh(new THREE.BoxGeometry(38.6, 1.8, 48.6), mats.whiteTrim);
  cornice1.position.y = 30;
  const cornice2 = new THREE.Mesh(new THREE.BoxGeometry(32.6, 1.6, 36.6), mats.whiteTrim);
  cornice2.position.y = 43;
  g.add(cornice1, cornice2);

  const apse = new THREE.Mesh(new THREE.CylinderGeometry(12, 12.5, 22, 16), mats.turquoise);
  apse.position.set(0, 18.5, 22);
  apse.castShadow = true;
  g.add(apse);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(23, 9, 4), mats.greenRoof);
  roof.position.y = 47.5;
  roof.rotation.y = Math.PI * 0.25;
  g.add(roof);

  const addTowerDome = (x, z, rDrum, hDrum, rDome, hDome, yBase) => {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(rDrum, rDrum * 1.05, hDrum, 8), mats.turquoise);
    drum.position.set(x, yBase + hDrum * 0.5, z);
    drum.castShadow = true;
    g.add(drum);

    const ring = new THREE.Mesh(new THREE.CylinderGeometry(rDrum * 1.12, rDrum * 1.12, 1.2, 8), mats.whiteTrim);
    ring.position.set(x, yBase + hDrum, z);
    g.add(ring);

    const dome = makeOnionDome(rDome, hDome, mats.gold);
    dome.position.set(x, yBase + hDrum + 0.4, z);
    g.add(dome);

    const cross = makeCross(rDome * 0.28, mats.gold);
    cross.position.set(x, yBase + hDrum + hDome + 0.2, z);
    g.add(cross);
  };

  addTowerDome(0, 0, 7.2, 15.5, 7.0, 13.0, 43.0);
  const off = 11.5;
  addTowerDome(-off, -off, 3.8, 10.8, 3.7, 7.4, 42.0);
  addTowerDome(off, -off, 3.8, 10.8, 3.7, 7.4, 42.0);
  addTowerDome(-off, off, 3.8, 10.8, 3.7, 7.4, 42.0);
  addTowerDome(off, off, 3.8, 10.8, 3.7, 7.4, 42.0);

  const bell = new THREE.Group();
  bell.position.set(-29, 0, -24);
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(11.5, 19, 11.5), mats.whiteStone);
  b1.position.y = 9.5;
  b1.castShadow = true;
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(9.4, 13.5, 9.4), mats.turquoise);
  b2.position.y = 25.5;
  b2.castShadow = true;
  const b3 = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.2, 8.5, 8), mats.whiteTrim);
  b3.position.y = 36.2;
  const bDome = makeOnionDome(3.5, 6.8, mats.gold);
  bDome.position.y = 40.4;
  const bCross = makeCross(1.0, mats.gold);
  bCross.position.y = 47.0;
  bell.add(b1, b2, b3, bDome, bCross);
  g.add(bell);

  const uplight = new THREE.PointLight('#ffcf86', 0, 140, 1.4);
  uplight.position.set(0, 44, -28);
  g.add(uplight);
  g.userData.uplight = uplight;

  return g;
}

function buildCatholicChurch(lm, mats) {
  const g = new THREE.Group();
  g.position.set(lm.x, lm.y - 2.0, lm.z);
  g.rotation.y = lm.yaw;

  const nave = new THREE.Mesh(new THREE.BoxGeometry(18.5, 21, 35), mats.darkBrick);
  nave.position.y = 11.5;
  nave.castShadow = true;
  nave.receiveShadow = true;
  g.add(nave);

  for (let side = -1; side <= 1; side += 2) {
    for (let i = -3; i <= 3; i++) {
      const but = new THREE.Mesh(new THREE.BoxGeometry(1.5, 19, 1.4), mats.fortBrick);
      but.position.set(side * 9.6, 10.5, i * 4.6);
      g.add(but);
      if (i < 3) {
        const lw = new THREE.Mesh(new THREE.BoxGeometry(0.4, 9.5, 1.6), mats.darkGlass);
        lw.position.set(side * 9.3, 13.5, i * 4.6 + 2.3);
        g.add(lw);
      }
    }
  }

  const rose = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.7, 16), mats.whiteTrim);
  rose.rotation.x = Math.PI * 0.5;
  rose.position.set(0, 17, -17.6);
  const roseGlass = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 0.9, 16), mats.darkGlass);
  roseGlass.rotation.x = Math.PI * 0.5;
  roseGlass.position.set(0, 17, -17.7);
  g.add(rose, roseGlass);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(13.8, 12, 4), mats.darkRoof);
  roof.position.y = 28;
  roof.scale.set(0.95, 1.0, 1.78);
  roof.rotation.y = Math.PI * 0.25;
  roof.castShadow = true;
  g.add(roof);

  for (let side = -1; side <= 1; side += 2) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(5.8, 31, 5.8), mats.darkBrick);
    t.position.set(side * 6.8, 16.5, -15.5);
    t.castShadow = true;
    g.add(t);
    const band = new THREE.Mesh(new THREE.BoxGeometry(6.3, 1.2, 6.3), mats.whiteTrim);
    band.position.set(side * 6.8, 31.6, -15.5);
    g.add(band);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(3.7, 18, 4), mats.darkRoof);
    spire.position.set(side * 6.8, 41.2, -15.5);
    spire.rotation.y = Math.PI * 0.25;
    spire.castShadow = true;
    g.add(spire);
    const cross = makeCross(0.75, mats.gold);
    cross.position.set(side * 6.8, 50.2, -15.5);
    g.add(cross);
  }
  return g;
}

function buildFortressTower(lm, mats) {
  const g = new THREE.Group();
  g.position.set(lm.x, lm.y - 2.2, lm.z);
  g.rotation.y = lm.yaw;

  const r = Math.max(5.8, Math.min(8.8, lm.radius * 0.78));
  const segs = lm.yaw > 3.1 ? 8 : 4;
  const h = 16.5 + (segs === 8 ? 2.5 : 0.0);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.06, r * 1.15, 5.0, segs), mats.whiteStone);
  base.position.y = 2.5;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.96, r * 1.04, h, segs), mats.fortBrick);
  body.position.y = 5.0 + h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const frieze = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.05, r * 1.05, 1.3, segs), mats.whiteTrim);
  frieze.position.y = 5.0 + h - 0.8;
  g.add(frieze);

  const tent = new THREE.Mesh(new THREE.ConeGeometry(r * 1.24, 10.5, segs), mats.timberRoof);
  tent.position.y = 5.0 + h + 5.1;
  tent.castShadow = true;
  g.add(tent);

  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.35, 3.2, 6), mats.darkRoof);
  finial.position.y = 5.0 + h + 11.4;
  g.add(finial);
  return g;
}

function buildChurchDome(lm, mats) {
  const g = new THREE.Group();
  g.position.set(lm.x, lm.y - 0.6, lm.z);
  const r = Math.max(2.2, Math.min(4.6, lm.radius * 0.34));
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.06, r * 2.1, 8), mats.whiteTrim);
  drum.position.y = r * 1.05;
  drum.castShadow = true;
  const dome = makeOnionDome(r * 1.05, r * 2.0, mats.gold);
  dome.position.y = r * 2.1;
  const cross = makeCross(r * 0.32, mats.gold);
  cross.position.y = r * 4.1;
  g.add(drum, dome, cross);
  return g;
}

export function buildAllLandmarks(landmarks) {
  const mats = {
    turquoise: new THREE.MeshStandardMaterial({ color: '#3b8c79', roughness: 0.72, metalness: 0.04 }),
    whiteStone: new THREE.MeshStandardMaterial({ color: '#e2dacb', roughness: 0.86, metalness: 0.02 }),
    whiteTrim: new THREE.MeshStandardMaterial({ color: '#f6f1e7', roughness: 0.68, metalness: 0.03 }),
    greenRoof: new THREE.MeshStandardMaterial({ color: '#2b6a58', roughness: 0.55, metalness: 0.12 }),
    gold: new THREE.MeshStandardMaterial({ color: '#f5c654', roughness: 0.18, metalness: 0.90, emissive: '#3a2405', emissiveIntensity: 0.15 }),
    fortBrick: new THREE.MeshStandardMaterial({ color: '#a54a36', roughness: 0.88, metalness: 0.02 }),
    darkBrick: new THREE.MeshStandardMaterial({ color: '#8f3e2f', roughness: 0.84, metalness: 0.03 }),
    timberRoof: new THREE.MeshStandardMaterial({ color: '#4d3b32', roughness: 0.82, metalness: 0.04 }),
    darkRoof: new THREE.MeshStandardMaterial({ color: '#393d44', roughness: 0.64, metalness: 0.14 }),
    darkGlass: new THREE.MeshStandardMaterial({ color: '#273440', roughness: 0.20, metalness: 0.35 })
  };

  const root = new THREE.Group();
  const uplights = [];
  for (const lm of landmarks) {
    if (lm.kind === 0) {
      const c = buildAssumptionCathedral(lm, mats);
      if (c.userData.uplight) uplights.push(c.userData.uplight);
      root.add(c);
    } else if (lm.kind === 1) {
      root.add(buildCatholicChurch(lm, mats));
    } else if (lm.kind === 2) {
      root.add(buildFortressTower(lm, mats));
    } else if (lm.kind === 3) {
      root.add(buildChurchDome(lm, mats));
    }
  }
  root.userData.uplights = uplights;
  return root;
}
