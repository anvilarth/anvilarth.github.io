export async function loadCityBinary(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const total = Number(res.headers.get('content-length') || 0);
  const reader = res.body.getReader();
  const chunks = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    if (onProgress) onProgress(loaded, total);
  }
  const blob = new Blob(chunks);
  const decompressed = await new Response(
    blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))
  ).arrayBuffer();

  const dv = new DataView(decompressed);
  const bytes = new Uint8Array(decompressed);
  let off = 0;
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== 'SM3D') throw new Error('Invalid city binary');
  off += 4;
  const version = dv.getUint32(off, true); off += 4;
  const originLat = dv.getFloat64(off, true); off += 8;
  const originLon = dv.getFloat64(off, true); off += 8;
  const halfSize = dv.getFloat32(off, true); off += 4;
  const gridN = dv.getUint32(off, true); off += 4;
  const waterY = dv.getFloat32(off, true); off += 4;
  const bVerts = dv.getUint32(off, true); off += 4;
  const bTris = dv.getUint32(off, true); off += 4;
  const wVerts = dv.getUint32(off, true); off += 4;
  const wTris = dv.getUint32(off, true); off += 4;
  const waterVerts = dv.getUint32(off, true); off += 4;
  const waterTris = dv.getUint32(off, true); off += 4;
  const roadVerts = dv.getUint32(off, true); off += 4;
  const roadTris = dv.getUint32(off, true); off += 4;
  const treeCount = dv.getUint32(off, true); off += 4;
  const landmarkCount = dv.getUint32(off, true); off += 4;
  const searchBytes = dv.getUint32(off, true); off += 4;

  const gridLen = gridN * gridN;
  const heights = new Float32Array(gridLen);
  for (let i = 0; i < gridLen; i++) {
    heights[i] = dv.getFloat32(off, true);
    off += 4;
  }
  const mask = bytes.slice(off, off + gridLen);
  off += gridLen;

  function readArch(vCount, tCount) {
    const pos = new Float32Array(vCount * 3);
    const norm = new Float32Array(vCount * 3);
    const uv = new Float32Array(vCount * 2);
    const col = new Float32Array(vCount * 3);
    const meta = new Float32Array(vCount * 2);
    for (let i = 0; i < vCount; i++) {
      const p3 = i * 3;
      const p2 = i * 2;
      pos[p3] = dv.getFloat32(off, true);
      pos[p3 + 1] = dv.getFloat32(off + 4, true);
      pos[p3 + 2] = dv.getFloat32(off + 8, true);
      norm[p3] = dv.getInt8(off + 12) / 127;
      norm[p3 + 1] = dv.getInt8(off + 13) / 127;
      norm[p3 + 2] = dv.getInt8(off + 14) / 127;
      const part = bytes[off + 15];
      uv[p2] = dv.getFloat32(off + 16, true);
      uv[p2 + 1] = dv.getFloat32(off + 20, true);
      col[p3] = bytes[off + 24] / 255;
      col[p3 + 1] = bytes[off + 25] / 255;
      col[p3 + 2] = bytes[off + 26] / 255;
      meta[p2] = part;
      meta[p2 + 1] = bytes[off + 27];
      off += 28;
    }
    const index = new Uint32Array(tCount * 3);
    for (let i = 0; i < index.length; i++) {
      index[i] = dv.getUint32(off, true);
      off += 4;
    }
    return { pos, norm, uv, col, meta, index };
  }

  const buildings = readArch(bVerts, bTris);
  const walls = readArch(wVerts, wTris);

  const waterPos = new Float32Array(waterVerts * 3);
  for (let i = 0; i < waterPos.length; i++) {
    waterPos[i] = dv.getFloat32(off, true);
    off += 4;
  }
  const waterIdx = new Uint32Array(waterTris * 3);
  for (let i = 0; i < waterIdx.length; i++) {
    waterIdx[i] = dv.getUint32(off, true);
    off += 4;
  }

  const roadPos = new Float32Array(roadVerts * 3);
  const roadInfo = new Float32Array(roadVerts * 3);
  for (let i = 0; i < roadVerts; i++) {
    roadPos[i * 3] = dv.getFloat32(off, true);
    roadPos[i * 3 + 1] = dv.getFloat32(off + 4, true);
    roadPos[i * 3 + 2] = dv.getFloat32(off + 8, true);
    roadInfo[i * 3] = bytes[off + 12];
    roadInfo[i * 3 + 1] = bytes[off + 13];
    roadInfo[i * 3 + 2] = bytes[off + 14] / 255;
    off += 16;
  }
  const roadIdx = new Uint32Array(roadTris * 3);
  for (let i = 0; i < roadIdx.length; i++) {
    roadIdx[i] = dv.getUint32(off, true);
    off += 4;
  }

  const trees = new Float32Array(treeCount * 4);
  for (let i = 0; i < trees.length; i++) {
    trees[i] = dv.getFloat32(off, true);
    off += 4;
  }

  const landmarks = [];
  for (let i = 0; i < landmarkCount; i++) {
    landmarks.push({
      kind: dv.getUint32(off, true),
      x: dv.getFloat32(off + 4, true),
      y: dv.getFloat32(off + 8, true),
      z: dv.getFloat32(off + 12, true),
      radius: dv.getFloat32(off + 16, true),
      yaw: dv.getFloat32(off + 20, true)
    });
    off += 24;
  }

  const searchRaw = new TextDecoder().decode(bytes.subarray(off, off + searchBytes));
  const search = JSON.parse(searchRaw).map(([name, kind, x, y, z]) => ({
    name,
    lo: name.toLowerCase(),
    kind,
    x,
    y,
    z
  }));

  function sampleTerrain(x, z) {
    const u = Math.max(0, Math.min(gridN - 1, ((x + halfSize) / (2 * halfSize)) * (gridN - 1)));
    const v = Math.max(0, Math.min(gridN - 1, ((z + halfSize) / (2 * halfSize)) * (gridN - 1)));
    const x0 = Math.floor(u);
    const z0 = Math.floor(v);
    const x1 = Math.min(gridN - 1, x0 + 1);
    const z1 = Math.min(gridN - 1, z0 + 1);
    const fx = u - x0;
    const fz = v - z0;
    const g = (ix, iz) => heights[iz * gridN + ix];
    return (g(x0, z0) * (1 - fx) + g(x1, z0) * fx) * (1 - fz) + (g(x0, z1) * (1 - fx) + g(x1, z1) * fx) * fz;
  }

  return {
    version,
    originLat,
    originLon,
    halfSize,
    gridN,
    waterY,
    heights,
    mask,
    sampleTerrain,
    buildings,
    walls,
    water: { pos: waterPos, index: waterIdx },
    roads: { pos: roadPos, info: roadInfo, index: roadIdx },
    trees,
    landmarks,
    search
  };
}
