import * as THREE from './vendor/three.module.min.js';

export function createSkyDome() {
  const uniforms = {
    uSunDir: { value: new THREE.Vector3(-0.74, 0.19, -0.64).normalize() },
    uZenith: { value: new THREE.Color('#3b5f94') },
    uMidSky: { value: new THREE.Color('#8094b4') },
    uHorizon: { value: new THREE.Color('#efc198') },
    uSunColor: { value: new THREE.Color('#ffe4b5') },
    uCloudLit: { value: new THREE.Color('#ffe6c6') },
    uCloudShade: { value: new THREE.Color('#777c96') },
    uTime: { value: 0 },
    uNight: { value: 0 },
    uCloudCover: { value: 0.56 }
  };

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uSunDir;
      uniform vec3 uZenith;
      uniform vec3 uMidSky;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uCloudLit;
      uniform vec3 uCloudShade;
      uniform float uTime;
      uniform float uNight;
      uniform float uCloudCover;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = m * p * 2.03 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 col = mix(uHorizon, uMidSky, smoothstep(0.0, 0.24, h));
        col = mix(col, uZenith, smoothstep(0.18, 0.68, h));

        vec3 sunD = normalize(uSunDir);
        float sunDot = max(dot(d, sunD), 0.0);
        float warmBand = pow(1.0 - h, 3.2) * (0.35 + 0.65 * pow(sunDot, 2.0));
        col = mix(col, uHorizon * 1.06, warmBand * 0.55 * (1.0 - uNight * 0.7));
        float mie = pow(sunDot, 6.0) * 0.34 + pow(sunDot, 36.0) * 0.52;
        float disk = smoothstep(0.9988, 0.9996, sunDot) * (1.0 - uNight * 0.96);
        col += uSunColor * (mie * (1.0 - uNight * 0.85) + disk * 2.1);

        if (d.y > 0.015) {
          vec2 cuv = d.xz / (d.y + 0.16) * 0.82 + vec2(uTime * 0.006, uTime * 0.002);
          float c1 = fbm(cuv);
          float c2 = fbm(cuv * 2.2 - vec2(uTime * 0.004, 0.0));
          float density = c1 * 0.70 + c2 * 0.30;
          float thresh = 0.92 - uCloudCover * 0.65;
          float cloud = smoothstep(thresh, thresh + 0.26, density);
          float cSun = fbm(cuv + sunD.xz * 0.08);
          float lit = clamp(0.42 + (density - cSun) * 2.6 + pow(sunDot, 3.0) * 0.55, 0.0, 1.0);
          vec3 cCol = mix(uCloudShade, uCloudLit, lit);
          cCol += uSunColor * pow(sunDot, 9.0) * 0.42 * (1.0 - uNight);
          float fade = smoothstep(0.015, 0.16, d.y) * smoothstep(0.95, 0.32, d.y);
          col = mix(col, cCol, cloud * fade * 0.86);
        }

        if (uNight > 0.05 && d.y > 0.06) {
          vec2 suv = floor(d.xz / (d.y + 0.2) * 190.0);
          float st = step(0.9968, hash(suv));
          col += vec3(0.84, 0.90, 1.0) * st * uNight * smoothstep(0.06, 0.35, d.y) * 0.85;
        }

        if (d.y < 0.0) {
          col = mix(uHorizon, uHorizon * 0.72, clamp(-d.y * 6.0, 0.0, 1.0));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(6200, 32, 20), mat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

export function createArchMaterial(sharedUniforms) {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.03
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = sharedUniforms.uNight;
    shader.uniforms.uSunDir = sharedUniforms.uSunDir;
    shader.uniforms.uSnow = sharedUniforms.uSnow;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 aMeta;
        varying vec2 vArchUv;
        varying vec2 vMeta;
        varying vec3 vWPos;
        varying vec3 vWNorm;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vArchUv = uv;
        vMeta = aMeta;
        vec4 wp4 = modelMatrix * vec4(transformed, 1.0);
        vWPos = wp4.xyz;
        vWNorm = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uNight;
        uniform vec3 uSunDir;
        uniform float uSnow;
        varying vec2 vArchUv;
        varying vec2 vMeta;
        varying vec3 vWPos;
        varying vec3 vWNorm;
        float hash21(vec2 p) {
          p = fract(p * vec2(234.34, 435.345));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float part = vMeta.x;
        float style = vMeta.y;
        float distCam = length(cameraPosition - vWPos);
        float detailFade = 1.0 - smoothstep(420.0, 1250.0, distCam);
        float winMask = 0.0;
        float litMask = 0.0;
        if (part < 0.5) {
          float gAo = mix(0.72, 1.0, smoothstep(0.0, 5.2, vArchUv.y));
          diffuseColor.rgb *= gAo;
          if (style > 0.5 && style < 1.5) {
            float row = floor(vArchUv.y * 4.5);
            float bx = fract(vArchUv.x * 1.6 + mod(row, 2.0) * 0.5);
            float by = fract(vArchUv.y * 4.5);
            float mortar = smoothstep(0.03, 0.10, bx) * smoothstep(0.03, 0.10, by);
            float varB = 0.90 + 0.18 * hash21(vec2(floor(vArchUv.x * 1.6), row));
            diffuseColor.rgb *= mix(1.0, mix(0.80, varB, mortar), detailFade * 0.85);
          } else {
            float floorH = style > 2.5 && style < 3.5 ? 4.4 : 3.2;
            float colW = style > 3.5 ? 2.5 : 2.95;
            vec2 cell = vec2(floor(vArchUv.x / colW), floor(vArchUv.y / floorH));
            vec2 f = vec2(fract(vArchUv.x / colW), fract(vArchUv.y / floorH));
            float inW = smoothstep(0.22, 0.27, f.x) * smoothstep(0.78, 0.73, f.x)
                      * smoothstep(0.26, 0.31, f.y) * smoothstep(0.80, 0.75, f.y);
            float aboveGround = step(2.1, vArchUv.y);
            winMask = inW * aboveGround;
            float seed = hash21(cell + floor(vWPos.xz * 0.05));
            float plaster = 0.96 + 0.07 * hash21(floor(vArchUv * 1.2));
            diffuseColor.rgb *= mix(1.0, plaster, detailFade);
            float sunRefl = max(0.0, dot(vWNorm, normalize(uSunDir)));
            vec3 glassCol = mix(vec3(0.32, 0.38, 0.44), vec3(0.66, 0.54, 0.44), sunRefl * 0.65);
            diffuseColor.rgb = mix(diffuseColor.rgb, glassCol, winMask * (0.38 + 0.30 * detailFade));
            litMask = winMask * step(0.54, seed) * uNight;
            float cornice = smoothstep(0.03, 0.0, abs(fract(vArchUv.y / floorH) - 0.02));
            diffuseColor.rgb *= 1.0 - cornice * 0.06 * detailFade;
          }
        } else {
          float seam = smoothstep(0.0, 0.08, abs(fract(vArchUv.x * 2.2) - 0.5));
          diffuseColor.rgb *= mix(0.90, 1.0, seam);
          float snowMix = uSnow * smoothstep(0.45, 0.85, vWNorm.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.90, 0.93, 0.97), snowMix * 0.86);
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.22, winMask);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1.0, 0.78, 0.42) * litMask * 1.12;`
      );
  };
  return mat;
}

export function createTerrainMaterial(sharedUniforms) {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    metalness: 0.0
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSnow = sharedUniforms.uSnow;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTPos;\nvarying vec3 vTNorm;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvTPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTNorm = normalize(mat3(modelMatrix) * objectNormal);'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uSnow;
        varying vec3 vTPos;
        varying vec3 vTNorm;
        float thash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float tnoise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(thash(i), thash(i+vec2(1,0)), f.x), mix(thash(i+vec2(0,1)), thash(i+vec2(1,1)), f.x), f.y);
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float n1 = tnoise(vTPos.xz * 0.022);
        float n2 = tnoise(vTPos.xz * 0.12);
        diffuseColor.rgb *= 0.90 + 0.18 * (n1 * 0.65 + n2 * 0.35);
        float slope = 1.0 - clamp(vTNorm.y, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.28, 0.37, 0.21), smoothstep(0.06, 0.24, slope) * 0.62);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.90, 0.95), uSnow * 0.80);`
      );
  };
  return mat;
}

export function createWaterMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uSunColor: sharedUniforms.uSunColor,
      uSkyColor: sharedUniforms.uHorizon,
      uZenithColor: sharedUniforms.uZenith,
      uFogColor: sharedUniforms.uFogColor,
      uFogDensity: sharedUniforms.uFogDensity,
      uNight: sharedUniforms.uNight
    },
    vertexShader: `
      varying vec3 vWPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWPos;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uZenithColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uNight;

      float whash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float wnoise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(whash(i), whash(i+vec2(1,0)), f.x), mix(whash(i+vec2(0,1)), whash(i+vec2(1,1)), f.x), f.y);
      }

      void main() {
        vec2 p = vWPos.xz * 0.085;
        float w1 = wnoise(p + vec2(uTime * 0.35, uTime * 0.12));
        float w2 = wnoise(p * 2.4 - vec2(uTime * 0.24, -uTime * 0.26));
        float w3 = wnoise(p * 5.5 + vec2(0.0, uTime * 0.42));
        vec3 n = normalize(vec3((w1 - 0.5) * 0.16 + (w2 - 0.5) * 0.13 + (w3 - 0.5) * 0.07, 1.0, (w2 - 0.5) * 0.16 - (w1 - 0.5) * 0.11));

        vec3 V = normalize(cameraPosition - vWPos);
        vec3 L = normalize(uSunDir);
        float fresnel = pow(1.0 - max(dot(V, n), 0.0), 3.4);
        vec3 deep = mix(vec3(0.14, 0.22, 0.28), vec3(0.04, 0.06, 0.12), uNight);
        vec3 skyRefl = mix(uZenithColor * 0.90, uSkyColor, clamp(fresnel * 1.15 + 0.18, 0.0, 1.0));
        vec3 col = mix(deep, skyRefl, clamp(0.32 + fresnel * 0.68, 0.0, 0.95));

        vec3 H = normalize(L + V);
        float spec = pow(max(dot(n, H), 0.0), 84.0) * 1.95 + pow(max(dot(n, H), 0.0), 16.0) * 0.32;
        col += uSunColor * spec * (1.0 - uNight * 0.78);

        float dist = length(cameraPosition - vWPos);
        float fogF = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

export function createRoadMaterial() {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
}
