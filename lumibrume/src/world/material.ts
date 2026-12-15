// Matériau du décor : un seul shader pour toute la ville, avec des motifs procéduraux
// (pavés, tuiles, bois, briques), des salissures, l'ombrage au pied des murs et la « Brume Grise ».
import * as THREE from 'three';
import { worldSat } from './props';

/** Texture de bruit répétable (niveaux de gris), calculée une seule fois au démarrage. */
export function makeNoiseTexture(size = 256): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const acc = new Float32Array(size * size);
  let seed = 9;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let amp = 1, total = 0;
  for (let cells = 4; cells <= 64; cells *= 2) {
    const grid = new Float32Array(cells * cells).map(() => rnd());
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * cells, fy = (y / size) * cells;
        const x0 = Math.floor(fx), y0 = Math.floor(fy);
        const tx = fx - x0, ty = fy - y0;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const g = (i: number, j: number) => grid[((j + cells) % cells) * cells + ((i + cells) % cells)];
        const v = (g(x0, y0) * (1 - sx) + g(x0 + 1, y0) * sx) * (1 - sy) + (g(x0, y0 + 1) * (1 - sx) + g(x0 + 1, y0 + 1) * sx) * sy;
        acc[y * size + x] += v * amp;
      }
    }
    total += amp;
    amp *= 0.55;
  }
  for (let i = 0; i < size * size; i++) {
    const v = Math.round((acc[i] / total) * 255);
    data.set([v, v, v, 255], i * 4);
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

const FRAG_HEAD = /* glsl */ `
uniform sampler2D uDetail;
uniform float uSat;
varying float vPat;
varying vec3 vWPos;
varying vec3 vWNrm;
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float tri(vec3 p, vec3 w, float s) {
  return texture2D(uDetail, p.zy * s).r * w.x + texture2D(uDetail, p.xz * s).r * w.y + texture2D(uDetail, p.xy * s).r * w.z;
}
vec3 surface(vec3 base) {
  vec3 n = normalize(vWNrm);
  vec3 p = vWPos;
  vec3 w = abs(n); w /= (w.x + w.y + w.z + 1e-4);
  float fine = tri(p, w, 0.9);
  float coarse = tri(p, w, 0.12);
  float k = 0.84 + 0.24 * fine + 0.3 * (coarse - 0.5);
  float side = abs(n.x) > abs(n.z) ? p.z : p.x;
  int id = int(vPat + 0.5);
  if (id == 1) {
    vec2 c = p.xz * vec2(2.3, 3.1);
    c.x += step(1.0, mod(floor(c.y), 2.0)) * 0.5;
    vec2 f = fract(c); vec2 e = min(f, 1.0 - f);
    float edge = min(e.x * 1.3, e.y);
    k *= mix(0.5, 1.0, smoothstep(0.02, 0.12, edge)) * (0.82 + 0.3 * hash12(floor(c)));
  } else if (id == 2) {
    float v = p.y * 5.0;
    float u = side * 3.2 + step(1.0, mod(floor(v), 2.0)) * 0.5;
    float fu = fract(u);
    k *= (0.62 + 0.38 * smoothstep(0.0, 0.45, fract(v))) * (0.82 + 0.18 * smoothstep(0.0, 0.1, min(fu, 1.0 - fu))) * (0.88 + 0.24 * hash12(floor(vec2(u, v))));
  } else if (id == 3) {
    float v = (abs(n.y) > 0.5 ? p.x : p.y) * 6.5;
    float fv = fract(v);
    float grain = texture2D(uDetail, vec2(side * 0.15 + p.y * 0.02, v * 0.08)).r;
    k *= (0.72 + 0.28 * smoothstep(0.0, 0.1, min(fv, 1.0 - fv))) * (0.82 + 0.35 * grain);
  } else if (id == 4) {
    float v = p.y * 8.0;
    float u = side * 4.0 + step(1.0, mod(floor(v), 2.0)) * 0.5;
    vec2 f = fract(vec2(u, v)); vec2 e = min(f, 1.0 - f);
    k *= mix(0.62, 1.0, smoothstep(0.02, 0.09, min(e.x * 0.5, e.y))) * (0.8 + 0.35 * hash12(floor(vec2(u, v))));
  } else if (id == 5) {
    k = 0.9 + 0.2 * fine;
  } else if (id == 7) {
    k = 1.0;
  } else if (id == 0 && abs(n.y) < 0.5) {
    // coulures de pluie et salissures sur les façades
    float streak = texture2D(uDetail, vec2(side * 0.4, p.y * 0.035)).r;
    k *= 0.86 + 0.26 * streak;
  }
  // ombrage au pied des murs (occlusion ambiante simulée)
  if (abs(n.y) < 0.5) k *= mix(0.6, 1.0, smoothstep(0.0, 1.4, p.y));
  return base * k;
}
`;

/** Crée le matériau unique de la ville. */
export function makeWorldMaterial(detail: THREE.Texture): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDetail = { value: detail };
    shader.uniforms.uSat = worldSat;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float pat;\nvarying float vPat;\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vPat = pat;\n  vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n  vWNrm = normalize(mat3(modelMatrix) * objectNormal);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_HEAD)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = surface(diffuseColor.rgb);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  if (vPat > 5.5 && vPat < 6.5) totalEmissiveRadiance += diffuseColor.rgb * 1.6;')
      .replace(
        '#include <dithering_fragment>',
        '#include <dithering_fragment>\n  float lum = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));\n  gl_FragColor.rgb = mix(vec3(lum) * vec3(0.92, 0.93, 1.02), gl_FragColor.rgb, uSat);',
      );
  };
  return mat;
}
