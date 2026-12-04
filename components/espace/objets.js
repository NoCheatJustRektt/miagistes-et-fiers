// Objets 3D de la vue Espace : planètes, vaisseau, textures procédurales.
// Client uniquement (Three.js + canvas) : importé seulement par des composants "use client".
import * as THREE from 'three';
import { biomeDe } from '@/lib/biomes';

export const OPACITE_HORS_PLAGE = 0.1;
export const COULEUR_ACCENT = 0x7fb2ff;
export const COULEUR_REACTEUR = 0x62b4ff;

const cacheModeles = new Map();

export const rayonPlanete = (planete) => 4.2 + Math.sqrt(Math.max(1, planete.oeuvres.length)) * 2.1;

export function graineDepuisTexte(texte) {
  let h = 2166136261;
  const s = String(texte ?? '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 100;
}

export async function chargerModele(loader, url) {
  if (cacheModeles.has(url)) return cacheModeles.get(url);
  try {
    const gltf = await loader.loadAsync(url);
    cacheModeles.set(url, gltf.scene);
    return gltf.scene;
  } catch {
    return null;
  }
}

// Clone géométries et matériaux pour isoler chaque instance : three-forcegraph dispose les objets lors d'un refresh.
export function clonerModele(modele) {
  const clone = modele.clone(true);
  clone.traverse((enfant) => {
    if (!enfant.isMesh) return;
    if (enfant.geometry) enfant.geometry = enfant.geometry.clone();
    if (Array.isArray(enfant.material)) {
      enfant.material = enfant.material.map((m) => m.clone());
    } else if (enfant.material) {
      enfant.material = enfant.material.clone();
    }
  });
  return clone;
}

export function libererMateriau(mat) {
  if (!mat) return;
  if (Array.isArray(mat)) {
    mat.forEach(libererMateriau);
    return;
  }
  if (mat.map && !mat.map.userData?.partagee) mat.map.dispose();
  mat.dispose();
}

export function libererObjet(obj) {
  if (!obj) return;
  obj.traverse((enfant) => {
    if (enfant.geometry) enfant.geometry.dispose();
    if (enfant.material) libererMateriau(enfant.material);
  });
}

export function listerMateriaux(racine) {
  const resultats = [];
  racine.traverse((enfant) => {
    if (!enfant.isMesh || !enfant.material) return;
    const liste = Array.isArray(enfant.material) ? enfant.material : [enfant.material];
    for (const mat of liste) resultats.push(mat);
  });
  return resultats;
}

export function creerTextureAnneau() {
  const largeur = 512;
  const hauteur = 4;
  const canvas = document.createElement('canvas');
  canvas.width = largeur;
  canvas.height = hauteur;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(largeur, hauteur);

  for (let x = 0; x < largeur; x++) {
    const u = x / (largeur - 1);
    const fonduBords = Math.min(1, u / 0.06) * Math.min(1, (1 - u) / 0.05);

    // Enveloppe en zones type Saturne : voile C, anneau B dense, division de Cassini, anneau A, filet F.
    let densite = 0.0;
    if (u < 0.19) {
      densite = 0.24 + 0.14 * (u / 0.19);
    } else if (u < 0.565) {
      densite = 0.62 + 0.24 * Math.sin(((u - 0.19) / 0.375) * Math.PI);
    } else if (u < 0.65) {
      densite = 0.04;
    } else if (u < 0.88) {
      densite = 0.44 + 0.12 * Math.sin(((u - 0.65) / 0.23) * Math.PI);
    } else if (u < 0.925) {
      densite = 0.06;
    } else {
      densite = 0.34;
    }

    // Stries concentriques fines à plusieurs fréquences pour évoquer les ondes de glace.
    const stries =
      0.74 +
      0.16 * Math.sin(u * 145.0) +
      0.08 * Math.sin(u * 340.0 + 1.4) +
      0.06 * Math.cos(u * 610.0 + 0.5);

    const alpha = Math.max(0, Math.min(1, densite * stries * fonduBords));
    const lum = Math.min(1, 0.78 + 0.22 * stries);
    const r = Math.round(lum * 246);
    const g = Math.round(lum * 248);
    const b = Math.round(Math.min(1, lum * 1.04) * 255);
    const a = Math.round(alpha * 255);

    for (let y = 0; y < hauteur; y++) {
      const idx = (y * largeur + x) * 4;
      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
      img.data[idx + 3] = a;
    }
  }

  ctx.putImageData(img, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.userData.partagee = true;
  return texture;
}

export function creerTexturePlume() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  // V=1 à la tuyère (base du cône), V=0 à la pointe du panache.
  const degrade = ctx.createLinearGradient(0, 0, 0, 128);
  degrade.addColorStop(0.0, 'rgba(120, 195, 255, 0)');
  degrade.addColorStop(0.42, 'rgba(98, 180, 255, 0.35)');
  degrade.addColorStop(0.82, 'rgba(180, 228, 255, 0.85)');
  degrade.addColorStop(1.0, 'rgba(245, 252, 255, 1)');
  ctx.fillStyle = degrade;
  ctx.fillRect(0, 0, 32, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.partagee = true;
  return texture;
}

// Surface d'une planète vue de l'espace : un motif par biome (lib/biomes.js), calculé dans le
// MeshStandardMaterial pour rester net à toute distance sans texture lourde. Les motifs lumineux
// (néons, grilles, égaliseur) restent visibles côté nuit via l'émissif.
const GLSL_MOTIFS = /* glsl */ `
  vec3 pPlanete = normalize(vPosLocale);
  vec3 dg = vec3(uGraine * 1.13, uGraine * 0.71, uGraine * 1.49);
  float lon = atan(pPlanete.z, pPlanete.x);
  float lat = asin(clamp(pPlanete.y, -1.0, 1.0));
  float u = lon / (2.0 * PI) + 0.5;
  float v = lat / PI + 0.5;
  float n = fbm3(pPlanete * 3.2 + dg);
  float d = fbm3(pPlanete * 8.5 + dg * 0.5);
  vec3 col = uC1;
  vec3 emiMotif = vec3(0.0);
  float rugMotif = 0.75;
  int m = int(uMotif + 0.5);
  if (m == 0) {
    float b = 0.5 + 0.5 * sin(pPlanete.y * 10.0 + n * 5.0);
    col = mix(mix(uC1, uC2, b), uC3, smoothstep(0.6, 0.9, d));
  } else if (m == 1) {
    // Tourbillons de peinture : bruit déformé par lui-même, touches de pinceau.
    vec3 q = pPlanete * 2.2 + dg;
    vec3 w = vec3(fbm3(q), fbm3(q + 5.2), fbm3(q + 9.1));
    float t = fbm3(q + w * 3.2);
    col = t < 0.45 ? mix(uC3, uC2, smoothstep(0.3, 0.45, t)) : mix(uC2, uC1, smoothstep(0.45, 0.62, t));
    float s = fract(t * 9.0);
    col *= 0.82 + 0.3 * smoothstep(0.0, 0.2, s) * smoothstep(0.7, 0.3, s);
    rugMotif = 0.42;
  } else if (m == 2) {
    float veine = abs(sin(pPlanete.x * 7.0 + pPlanete.y * 4.0 + fbm3(pPlanete * 4.0 + dg) * 9.0));
    col = mix(uC1, uC2, n * 0.7);
    col = mix(col, uC3, smoothstep(0.07, 0.0, veine) * 0.9);
    rugMotif = 0.28;
  } else if (m == 3) {
    // Asphalte nocturne, traits de néon et fenêtres allumées.
    col = uC1 * (0.7 + 0.6 * d);
    float t1 = smoothstep(0.03, 0.0, abs(fbm3(pPlanete * 5.0 + dg) - 0.5));
    float t2 = smoothstep(0.025, 0.0, abs(fbm3(pPlanete * 6.3 + dg * 2.0) - 0.52));
    col = mix(mix(col, uC2, t1), uC3, t2);
    vec2 g = vec2(u * 160.0, v * 80.0);
    float fen = step(0.82, hachage3(vec3(floor(g), 1.0))) * step(0.3, fract(g.x)) * step(0.3, fract(g.y));
    emiMotif = uC2 * t1 * 1.6 + uC3 * t2 * 1.6 + vec3(1.0, 0.82, 0.5) * fen * 0.6;
  } else if (m == 4) {
    // Diaphragme d'appareil photo centré sur le pôle nord, lentille au centre, grain argentique.
    float r = acos(clamp(pPlanete.y, -1.0, 1.0)) / PI;
    float lames = fract((lon / (2.0 * PI)) * 7.0 + r * 1.6);
    col = mix(uC1, uC2 * 0.55, smoothstep(0.45, 0.55, lames) * smoothstep(0.08, 0.13, r));
    float lentille = smoothstep(0.11, 0.07, r);
    col = mix(col, uC3, lentille);
    col *= 0.85 + 0.3 * hachage3(pPlanete * 400.0);
    emiMotif = uC3 * lentille * 0.9;
    rugMotif = 0.35;
  } else if (m == 5) {
    // Bande de pellicule autour de l'équateur, perforations et images lumineuses.
    float bande = step(abs(pPlanete.y), 0.3);
    float perfo = step(0.5, fract(u * 48.0)) * step(0.22, abs(pPlanete.y)) * step(abs(pPlanete.y), 0.27);
    float image = step(0.1, fract(u * 12.0)) * step(abs(pPlanete.y), 0.19);
    col = mix(uC2 * (0.6 + 0.5 * d), uC1, bande);
    col = mix(col, mix(uC1, uC3, n * 0.6), image);
    col = mix(col, uC3, perfo);
    emiMotif = uC3 * perfo * 0.7 + vec3(0.95, 0.9, 0.75) * image * n * 0.45;
  } else if (m == 6) {
    // Égaliseur : barres verticales segmentées.
    float colonne = floor(u * 64.0);
    float h = 0.12 + 0.75 * hachage3(vec3(colonne, 3.0, uGraine));
    float barre = step(abs(pPlanete.y), h * 0.9) * step(0.22, fract(u * 64.0)) * step(0.25, fract(lat * 30.0));
    vec3 cb = mix(uC3, uC2, abs(pPlanete.y) / max(h, 0.01));
    col = mix(uC1 * (0.8 + 0.4 * d), cb, barre);
    emiMotif = cb * barre * 1.3;
  } else if (m == 7) {
    // Papier, lignes d'écriture et taches d'encre.
    col = uC1 * (0.9 + 0.14 * fbm3(pPlanete * 30.0));
    float ligne = step(abs(fract(v * 70.0) - 0.5), 0.1);
    float mots = step(0.35, bruit3(vec3(u * 400.0, floor(v * 70.0), 2.0)));
    col = mix(col, uC2, ligne * mots * 0.8);
    col = mix(col, uC3, smoothstep(0.64, 0.76, n) * 0.6);
    rugMotif = 0.92;
  } else if (m == 8) {
    // Trame de bande dessinée : aplats, points de trame et contours noirs.
    vec3 base = n < 0.44 ? uC3 : (n < 0.58 ? uC1 : uC2);
    float dist = length(fract(vec2(u * 160.0, v * 80.0)) - 0.5);
    float rayon = 0.12 + 0.28 * fract(n * 7.0);
    col = mix(base, base * 0.55, smoothstep(rayon, rayon - 0.05, dist));
    float contour = smoothstep(0.012, 0.0, abs(n - 0.44)) + smoothstep(0.012, 0.0, abs(n - 0.58));
    col = mix(col, vec3(0.04), clamp(contour, 0.0, 1.0));
    rugMotif = 0.8;
  } else if (m == 9) {
    // Planète en cubes : chaque cellule a sa couleur, bords assombris.
    vec3 cellule = floor(pPlanete * 14.0);
    float h = hachage3(cellule + uGraine);
    float alt = fbm3(cellule / 14.0 * 3.0 + dg);
    col = alt > 0.55 ? uC1 * (0.8 + 0.3 * h) : uC2 * (0.8 + 0.3 * h);
    if (alt > 0.68) col = uC3;
    vec3 f = fract(pPlanete * 14.0);
    col *= 1.0 - step(0.9, max(max(f.x, f.y), f.z)) * 0.35;
    rugMotif = 0.9;
  } else if (m == 10) {
    // Grille lumineuse et bandes de glitch.
    vec2 fg = abs(fract(vec2(u * 48.0, v * 24.0)) - 0.5);
    float ligne = smoothstep(0.46, 0.5, max(fg.x, fg.y));
    float glitch = step(0.94, hachage3(vec3(floor(v * 80.0), floor(u * 6.0), uGraine)));
    col = mix(uC1 * (1.0 + d), uC2, ligne * 0.5);
    emiMotif = uC2 * ligne * 1.4 + uC3 * glitch * 0.9;
    rugMotif = 0.25;
  } else if (m == 11) {
    // Plan d'architecte : quadrillage fin, traits forts et cercles au compas.
    vec2 fg = abs(fract(vec2(u * 96.0, v * 48.0)) - 0.5);
    vec2 g2 = vec2(u * 12.0, v * 6.0);
    vec2 fg2 = abs(fract(g2) - 0.5);
    float fine = smoothstep(0.46, 0.5, max(fg.x, fg.y));
    float forte = smoothstep(0.48, 0.5, max(fg2.x, fg2.y));
    float cercle = smoothstep(0.014, 0.0, abs(length(fract(g2) - 0.5) - 0.3)) * step(0.6, hachage3(vec3(floor(g2), 4.0)));
    col = mix(uC1 * (0.9 + 0.2 * d), uC2, clamp(fine * 0.35 + forte * 0.8 + cercle * 0.8, 0.0, 1.0));
    emiMotif = uC2 * (forte + cercle) * 0.18;
    rugMotif = 0.85;
  } else {
    // Rideau de velours plissé, galons dorés.
    float plis = 0.5 + 0.5 * sin(u * PI * 72.0 + sin(v * 6.0) * 0.8);
    col = mix(uC3, uC1, plis);
    float galon = smoothstep(0.03, 0.0, abs(abs(pPlanete.y) - 0.55));
    col = mix(col, uC2, galon);
    emiMotif = uC2 * galon * 0.4;
    rugMotif = 0.6;
  }
  diffuseColor.rgb = col;
`;

export function appliquerShaderPlanete(mat, graine, espace, dirSoleil) {
  const teinteAtmo = new THREE.Color(espace.atmo);
  const [c1, c2, c3] = espace.couleurs.map((c) => new THREE.Color(c));
  mat.customProgramCacheKey = () => 'planete-motifs-v2';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGraine = { value: graine };
    shader.uniforms.uSoleilDir = { value: dirSoleil };
    shader.uniforms.uTeinteAtmo = { value: teinteAtmo };
    shader.uniforms.uMotif = { value: espace.motif };
    shader.uniforms.uC1 = { value: c1 };
    shader.uniforms.uC2 = { value: c2 };
    shader.uniforms.uC3 = { value: c3 };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vPosLocale;
        varying vec3 vNormMonde;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vPosLocale = normalize(position);
        vNormMonde = normalize(mat3(modelMatrix) * objectNormal);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uGraine;
        uniform vec3 uSoleilDir;
        uniform vec3 uTeinteAtmo;
        uniform float uMotif;
        uniform vec3 uC1;
        uniform vec3 uC2;
        uniform vec3 uC3;
        varying vec3 vPosLocale;
        varying vec3 vNormMonde;

        float hachage3(vec3 p) {
          p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.23));
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float bruit3(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hachage3(i + vec3(0,0,0)), hachage3(i + vec3(1,0,0)), f.x),
                mix(hachage3(i + vec3(0,1,0)), hachage3(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hachage3(i + vec3(0,0,1)), hachage3(i + vec3(1,0,1)), f.x),
                mix(hachage3(i + vec3(0,1,1)), hachage3(i + vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }

        float fbm3(vec3 p) {
          float v = 0.0;
          float a = 0.52;
          for (int i = 0; i < 3; i++) {
            v += a * bruit3(p);
            p = p * 2.12 + vec3(13.7, 7.3, 5.1);
            a *= 0.48;
          }
          return v;
        }`,
      )
      .replace('#include <color_fragment>', `#include <color_fragment>\n${GLSL_MOTIFS}`)
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = rugMotif;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += emiMotif;`,
      )
      .replace(
        'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;',
        `vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
        float ndotl = dot(normalize(vNormMonde), uSoleilDir);
        float fresnel = pow(1.0 - clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0), 3.0);
        float limbeJour = smoothstep(-0.22, 0.55, ndotl);
        float terminateur = exp(-pow((ndotl + 0.03) * 4.8, 2.0));
        outgoingLight += uTeinteAtmo * (fresnel * limbeJour * 0.56 + terminateur * 0.12);`,
      );
  };
}

export function creerCoquilleAtmosphere(couleur, segments, dirSoleil) {
  const couleurAtmo = couleur.clone().lerp(new THREE.Color(0xcce4ff), 0.38);
  const materiau = new THREE.ShaderMaterial({
    uniforms: {
      uCouleur: { value: couleurAtmo },
      uSoleilDir: { value: dirSoleil },
      uOpacite: { value: 1.0 },
    },
    vertexShader: `
      varying vec3 vNormVue;
      varying vec3 vDirVue;
      varying vec3 vNormMonde;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormVue = normalize(normalMatrix * normal);
        vDirVue = normalize(-mvPos.xyz);
        vNormMonde = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uCouleur;
      uniform vec3 uSoleilDir;
      uniform float uOpacite;
      varying vec3 vNormVue;
      varying vec3 vDirVue;
      varying vec3 vNormMonde;
      void main() {
        // Sur BackSide, -dot(N, V) vaut 0 au bord extérieur de la coquille (fondu nul) et ~0,51 au ras de la planète.
        float profondeur = clamp(-dot(normalize(vNormVue), normalize(vDirVue)), 0.0, 1.0);
        float halo = pow(smoothstep(0.0, 0.52, profondeur), 2.6);
        float eclairement = mix(0.14, 1.0, smoothstep(-0.35, 0.55, dot(normalize(vNormMonde), uSoleilDir)));
        float alpha = halo * eclairement * 0.68 * uOpacite;
        gl_FragColor = vec4(uCouleur * 1.15, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1.16, segments, segments), materiau);
  mesh.name = 'Atmosphere';
  return { mesh, materiau };
}

export function creerPlaneteRepli(segments) {
  const groupe = new THREE.Group();
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(1, segments, segments),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.06 }),
  );
  sphere.name = 'Surface';
  groupe.add(sphere);
  return groupe;
}

export function creerAnneauRepli(segments) {
  const groupe = new THREE.Group();
  const ri = 1.28;
  const re = 1.98;
  const geometrie = new THREE.RingGeometry(ri, re, segments * 2);
  // UV radiales u dans [0, 1] alignées sur anneau.glb pour la CanvasTexture striée.
  const pos = geometrie.attributes.position;
  const uv = geometrie.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getY(i));
    uv.setXY(i, Math.max(0, Math.min(1, (r - ri) / (re - ri))), 0.5);
  }
  uv.needsUpdate = true;
  geometrie.rotateX(-Math.PI / 2);
  const anneau = new THREE.Mesh(
    geometrie,
    new THREE.MeshStandardMaterial({
      color: 0xe6eeff,
      roughness: 0.52,
      metalness: 0.08,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.76,
    }),
  );
  anneau.name = 'Anneau';
  groupe.add(anneau);
  return groupe;
}

export function creerVaisseauRepli() {
  const groupe = new THREE.Group();
  const geomCoque = new THREE.ConeGeometry(0.75, 4.0, 8);
  geomCoque.rotateX(-Math.PI / 2);
  const coque = new THREE.Mesh(
    geomCoque,
    new THREE.MeshStandardMaterial({ color: 0xcbd6f2, roughness: 0.3, metalness: 0.65 }),
  );
  coque.name = 'Coque';

  const geomReacteurs = new THREE.CylinderGeometry(0.4, 0.48, 0.32, 12);
  geomReacteurs.rotateX(Math.PI / 2);
  const reacteurs = new THREE.Mesh(
    geomReacteurs,
    new THREE.MeshStandardMaterial({
      color: 0x99cdff,
      emissive: COULEUR_REACTEUR,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    }),
  );
  reacteurs.name = 'Reacteurs';
  reacteurs.position.z = 1.95;

  groupe.add(coque, reacteurs);
  return groupe;
}

export function creerPanache(rayon, longueur, couleur, opacite, texturePlume) {
  // Base du cône à z = 0, pointe vers +Z : un scale.z étire uniquement la flamme vers l'arrière.
  const geom = new THREE.ConeGeometry(rayon, longueur, 16, 1, true);
  geom.rotateX(Math.PI / 2);
  geom.translate(0, 0, longueur / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: couleur,
    map: texturePlume,
    transparent: true,
    opacity: opacite,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  return new THREE.Mesh(geom, mat);
}

export function preparerVaisseau(modele, texturePlume, estRepli = false) {
  const cibleCoque = modele.getObjectByName('Coque');
  if (cibleCoque) {
    for (const mat of listerMateriaux(cibleCoque)) {
      if ('envMapIntensity' in mat) mat.envMapIntensity = 1.25;
    }
  }

  const cibleReacteurs = modele.getObjectByName('Reacteurs');
  const materiauxReacteurs = (cibleReacteurs ? listerMateriaux(cibleReacteurs) : []).map((mat) => {
    if (mat.emissive && mat.emissive.getHex() === 0) {
      mat.emissive.setHex(COULEUR_REACTEUR);
    }
    const intensiteBase = mat.emissiveIntensity > 0 ? Math.max(mat.emissiveIntensity, 2.0) : 2.0;
    if ('emissiveIntensity' in mat) mat.emissiveIntensity = intensiteBase;
    return { mat, intensiteBase };
  });

  const groupeLueur = new THREE.Group();
  const panaches = [];
  const materiauxLueur = [];

  if (estRepli) {
    const pivot = new THREE.Group();
    pivot.position.set(0, 0, 2.05);
    const ext = creerPanache(0.4, 1.35, COULEUR_REACTEUR, 0.55, texturePlume);
    pivot.add(ext);
    groupeLueur.add(pivot);
    panaches.push(pivot);
    materiauxLueur.push({ mat: ext.material, baseOpacity: 0.55 });
  } else {
    // Coordonnées des deux tuyères de vaisseau.glb (X_NACELLE=±0.56, Y_TUYERE=-1.46 -> +1.46 glTF).
    for (const sgn of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sgn * 0.56, -0.01, 1.4);
      const ext = creerPanache(0.145, 1.05, COULEUR_REACTEUR, 0.58, texturePlume);
      const coeur = creerPanache(0.08, 0.72, 0xd8f1ff, 0.78, texturePlume);
      pivot.add(ext, coeur);
      groupeLueur.add(pivot);
      panaches.push(pivot);
      materiauxLueur.push({ mat: ext.material, baseOpacity: 0.58 }, { mat: coeur.material, baseOpacity: 0.78 });
    }
  }

  modele.add(groupeLueur);
  return { modele, materiauxReacteurs, panaches, materiauxLueur };
}

// active : planète dans la plage de dates ; marquee : halo de sélection (cible du pilote automatique, planète à portée).
export function appliquerEtatPlanete(ctrl, active, marquee) {
  for (const { mat, baseOpacity, toujoursTransparent } of ctrl.materiaux) {
    const opacite = active ? baseOpacity : Math.min(baseOpacity, OPACITE_HORS_PLAGE);
    const transparent = toujoursTransparent || opacite < 1;
    if (mat.transparent !== transparent) {
      mat.transparent = transparent;
      mat.needsUpdate = true;
    }
    mat.opacity = opacite;
    mat.depthWrite = !transparent;
  }

  if (ctrl.atmoMat) {
    ctrl.atmoMat.uniforms.uOpacite.value = active ? 1.0 : OPACITE_HORS_PLAGE;
  }

  ctrl.halo.visible = marquee;
  for (const { mat, baseOpacity } of ctrl.materiauxHalo) {
    mat.opacity = active ? baseOpacity : baseOpacity * 0.35;
  }
}

export function creerObjetPlanete(planete, { modeles, textureAnneau, segments, dirSoleil, active = true }) {
  const rayon = rayonPlanete(planete);
  const biome = biomeDe(planete.nom);
  const couleur = new THREE.Color(biome.espace.atmo);
  const graine = graineDepuisTexte(planete.id ?? planete.nom);
  const groupe = new THREE.Group();
  const corps = new THREE.Group();
  corps.scale.setScalar(rayon);

  const materiaux = [];
  const modelePlanete = modeles.planete ? clonerModele(modeles.planete) : creerPlaneteRepli(segments);
  const cibleSurface = modelePlanete.getObjectByName('Surface') ?? modelePlanete;
  cibleSurface.traverse((enfant) => {
    if (!enfant.isMesh || !enfant.material) return;
    const liste = Array.isArray(enfant.material) ? enfant.material : [enfant.material];
    const aCouleurSommet = Boolean(enfant.geometry?.attributes?.color);
    for (const mat of liste) {
      if (mat.color) mat.color.set(0xffffff);
      if (mat.emissive) mat.emissive.set(0x000000);
      if ('roughness' in mat) mat.roughness = 0.72;
      if ('metalness' in mat) mat.metalness = 0.05;
      if ('envMapIntensity' in mat) mat.envMapIntensity = 0.25;
      if (aCouleurSommet) mat.vertexColors = true;
      appliquerShaderPlanete(mat, graine, biome.espace, dirSoleil);
      mat.needsUpdate = true;
    }
  });
  for (const mat of listerMateriaux(modelePlanete)) {
    materiaux.push({ mat, baseOpacity: mat.opacity ?? 1, toujoursTransparent: false });
  }
  corps.add(modelePlanete);

  const { mesh: atmosphere, materiau: atmoMat } = creerCoquilleAtmosphere(couleur, segments, dirSoleil);
  corps.add(atmosphere);

  const aAnneau = biome.espace.anneau;
  if (aAnneau) {
    const modeleAnneau = modeles.anneau ? clonerModele(modeles.anneau) : creerAnneauRepli(segments);
    const teinteAnneau = biome.espace.vinyle
      ? new THREE.Color(0x2a2233)
      : new THREE.Color(0xebf2ff).lerp(new THREE.Color(biome.espace.couleurs[1]), 0.4);
    const cibleAnneau = modeleAnneau.getObjectByName('Anneau') ?? modeleAnneau;
    for (const mat of listerMateriaux(cibleAnneau)) {
      if (mat.color) mat.color.copy(teinteAnneau);
      mat.map = textureAnneau;
      mat.transparent = true;
      mat.depthWrite = false;
      mat.side = THREE.DoubleSide;
      if ('roughness' in mat) mat.roughness = 0.52;
      if ('metalness' in mat) mat.metalness = 0.08;
      if ('envMapIntensity' in mat) mat.envMapIntensity = 0.35;
      mat.needsUpdate = true;
      const baseOpacity = Math.min(0.82, Math.max(0.32, (mat.opacity ?? 0.65) * 1.15));
      materiaux.push({ mat, baseOpacity, toujoursTransparent: true });
    }
    const inclinaison = 0.22 + (graine % 1) * 0.22;
    const roulis = -0.28 + ((graine * 1.7) % 1) * 0.56;
    modeleAnneau.rotation.set(inclinaison, 0, roulis);
    corps.add(modeleAnneau);
  }

  // Halo distinct de l'anneau planétaire pour signaler la planète visée.
  const halo = new THREE.Group();
  const rayonHalo = aAnneau ? 2.22 : 1.44;
  const matTore = new THREE.MeshBasicMaterial({
    color: COULEUR_ACCENT,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    toneMapped: false,
  });
  const tore = new THREE.Mesh(new THREE.TorusGeometry(rayonHalo, 0.042, 10, segments * 2), matTore);
  tore.rotation.set(Math.PI / 2 - 0.18, 0, 0.18);

  const matAura = new THREE.MeshBasicMaterial({
    color: COULEUR_ACCENT,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    side: THREE.BackSide,
    toneMapped: false,
  });
  const aura = new THREE.Mesh(new THREE.SphereGeometry(1.18, 16, 16), matAura);
  halo.add(tore, aura);
  corps.add(halo);

  groupe.add(corps);

  const ctrl = {
    corps,
    rayon,
    halo,
    atmoMat,
    materiaux,
    materiauxHalo: [
      { mat: matTore, baseOpacity: 0.92 },
      { mat: matAura, baseOpacity: 0.18 },
    ],
  };
  appliquerEtatPlanete(ctrl, active, false);

  return { groupe, ctrl };
}
