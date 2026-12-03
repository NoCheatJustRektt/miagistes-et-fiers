'use client';

// Chargé uniquement côté client (next/dynamic, ssr: false) : les imports Three.js/GSAP sont sûrs ici.
import { useEffect, useMemo, useRef } from 'react';
import ForceGraph3D from '3d-force-graph';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import SpriteText from 'three-spritetext';
import gsap from 'gsap';
import { couleurAnnee } from '@/lib/couleurs';
import { dansPlage, idDe } from '@/lib/graphe';
import styles from './Espace3D.module.css';

const OPACITE_HORS_PLAGE = 0.1;
const SEUIL_MOBILE = 700;
const SEUIL_ANNEAU = 4;
const DUREE_PIVOT_S = 0.6;
const COULEUR_ACCENT = 0x7fb2ff;
const COULEUR_REACTEUR = 0x62b4ff;
const DIR_SOLEIL = new THREE.Vector3(180, 110, 140).normalize();
const URL_MODELES = {
  planete: '/models/planete.glb',
  anneau: '/models/anneau.glb',
  vaisseau: '/models/vaisseau.glb',
};

const cacheModeles = new Map();

const echapper = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const formaterPeriode = (p) => (p.anneeMin === p.anneeMax ? `${p.anneeMin}` : `${p.anneeMin}–${p.anneeMax}`);

const formaterNbOeuvres = (n) => `${n} œuvre${n > 1 ? 's' : ''}`;

const estPlaneteActive = (planete, plage) => planete.oeuvres.some((o) => dansPlage(o, plage));

const rayonPlanete = (planete) => 4.2 + Math.sqrt(Math.max(1, planete.oeuvres.length)) * 2.1;

function graineDepuisTexte(texte) {
  let h = 2166136261;
  const s = String(texte ?? '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 100;
}

function formaterInfobulleRoute(route, parId) {
  const nomA = parId.get(idDe(route.source))?.nom ?? idDe(route.source);
  const nomB = parId.get(idDe(route.target))?.nom ?? idDe(route.target);
  const raisons = [...new Set((route.liens ?? []).map((l) => l.raison).filter(Boolean))];
  const titre = `<strong>${echapper(nomA)} ↔ ${echapper(nomB)}</strong>`;
  if (raisons.length === 0) {
    const n = route.liens?.length ?? 0;
    return `${titre}<br/>${n} lien${n > 1 ? 's' : ''}`;
  }
  const lignes = raisons.map((r) => `<li>${echapper(r)}</li>`).join('');
  return `${titre}<ul style="margin:4px 0 0;padding-left:16px">${lignes}</ul>`;
}

async function chargerModele(loader, url) {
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
function clonerModele(modele) {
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

function libererMateriau(mat) {
  if (!mat) return;
  if (Array.isArray(mat)) {
    mat.forEach(libererMateriau);
    return;
  }
  if (mat.map && !mat.map.userData?.partagee) mat.map.dispose();
  mat.dispose();
}

function libererObjet(obj) {
  if (!obj) return;
  obj.traverse((enfant) => {
    if (enfant.geometry) enfant.geometry.dispose();
    if (enfant.material) libererMateriau(enfant.material);
  });
}

function listerMateriaux(racine) {
  const resultats = [];
  racine.traverse((enfant) => {
    if (!enfant.isMesh || !enfant.material) return;
    const liste = Array.isArray(enfant.material) ? enfant.material : [enfant.material];
    for (const mat of liste) resultats.push(mat);
  });
  return resultats;
}

function creerTextureAnneau() {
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

function creerTexturePlume() {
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

// Ajoute bandes atmosphériques, grain de relief, contraste océan/continent et rim Fresnel côté jour
// directement dans le MeshStandardMaterial pour garder un rendu net à toute distance sans texture lourde.
function appliquerShaderPlanete(mat, graine, couleurBase) {
  const teinteAtmo = couleurBase.clone().lerp(new THREE.Color(0xd8ecff), 0.42);
  mat.customProgramCacheKey = () => 'planete-surface-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGraine = { value: graine };
    shader.uniforms.uSoleilDir = { value: DIR_SOLEIL };
    shader.uniforms.uTeinteAtmo = { value: teinteAtmo };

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
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 pPlanete = normalize(vPosLocale);
        vec3 decalGraine = vec3(uGraine * 1.13, uGraine * 0.71, uGraine * 1.49);
        float motif = fbm3(pPlanete * 3.2 + decalGraine);
        float detail = fbm3(pPlanete * 8.5 + decalGraine * 0.5);
        float bandes = 0.5 + 0.5 * sin(pPlanete.y * (9.5 + mod(uGraine, 6.0)) + motif * 5.2);
        float nuages = smoothstep(0.58, 0.84, fbm3(pPlanete * vec3(2.8, 5.2, 2.8) + decalGraine * 1.7));
        float calotte = smoothstep(0.80, 0.96, abs(pPlanete.y) + (motif - 0.5) * 0.12);
        float modulation = mix(0.76, 1.16, 0.55 * motif + 0.30 * bandes + 0.15 * detail);
        diffuseColor.rgb *= modulation;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 1.25, vec3(0.95, 0.97, 1.0), 0.35), nuages * 0.24 + calotte * 0.22);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float zoneLisse = smoothstep(0.52, 0.32, motif);
        roughnessFactor = clamp(mix(0.82, 0.40, zoneLisse), 0.28, 0.92);`,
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

function creerCoquilleAtmosphere(couleur, segments) {
  const couleurAtmo = couleur.clone().lerp(new THREE.Color(0xcce4ff), 0.38);
  const materiau = new THREE.ShaderMaterial({
    uniforms: {
      uCouleur: { value: couleurAtmo },
      uSoleilDir: { value: DIR_SOLEIL },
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

function creerPlaneteRepli(segments) {
  const groupe = new THREE.Group();
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(1, segments, segments),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.06 }),
  );
  sphere.name = 'Surface';
  groupe.add(sphere);
  return groupe;
}

function creerAnneauRepli(segments) {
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

function creerVaisseauRepli() {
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

function creerPanache(rayon, longueur, couleur, opacite, texturePlume) {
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

function preparerVaisseau(modele, texturePlume, estRepli = false) {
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

function creerTextureEtoile() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const degrade = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  degrade.addColorStop(0, 'rgba(255,255,255,1)');
  degrade.addColorStop(0.35, 'rgba(225,238,255,0.8)');
  degrade.addColorStop(1, 'rgba(225,238,255,0)');
  ctx.fillStyle = degrade;
  ctx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(canvas);
}

function creerChampEtoiles(nbEtoiles) {
  const positions = new Float32Array(nbEtoiles * 3);
  const couleurs = new Float32Array(nbEtoiles * 3);
  const palette = [
    new THREE.Color('#f5f7ff'),
    new THREE.Color('#b9d4ff'),
    new THREE.Color('#ffe7b8'),
    new THREE.Color('#d8d2ff'),
  ];

  // Générateur déterministe pour un ciel équilibré d'une visite à l'autre.
  let graine = 20260406;
  const alea = () => {
    graine = (graine * 1664525 + 1013904223) >>> 0;
    return graine / 4294967296;
  };

  for (let i = 0; i < nbEtoiles; i++) {
    const theta = alea() * Math.PI * 2;
    const cosPhi = 2 * alea() - 1;
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
    const rayon = 800 + alea() * 1400;
    positions[i * 3] = rayon * sinPhi * Math.cos(theta);
    positions[i * 3 + 1] = rayon * cosPhi;
    positions[i * 3 + 2] = rayon * sinPhi * Math.sin(theta);

    const teinte = palette[Math.floor(alea() * palette.length)];
    const eclat = 0.65 + alea() * 0.35;
    couleurs[i * 3] = teinte.r * eclat;
    couleurs[i * 3 + 1] = teinte.g * eclat;
    couleurs[i * 3 + 2] = teinte.b * eclat;
  }

  const geometrie = new THREE.BufferGeometry();
  geometrie.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometrie.setAttribute('color', new THREE.BufferAttribute(couleurs, 3));

  const texture = creerTextureEtoile();
  const materiau = new THREE.PointsMaterial({
    size: 11,
    map: texture,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    sizeAttenuation: true,
    toneMapped: false,
  });

  const points = new THREE.Points(geometrie, materiau);
  points.frustumCulled = false;
  return {
    points,
    liberer() {
      geometrie.dispose();
      materiau.dispose();
      texture.dispose();
    },
  };
}

function appliquerEtatPlanete(ctrl, active, courante) {
  const facteur = active ? 1 : OPACITE_HORS_PLAGE;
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

  ctrl.label.material.opacity = facteur;
  ctrl.halo.visible = courante;
  for (const { mat, baseOpacity } of ctrl.materiauxHalo) {
    mat.opacity = active ? baseOpacity : baseOpacity * 0.35;
  }
}

function creerObjetPlanete(planete, { modeles, textureAnneau, segments, active, courante }) {
  const rayon = rayonPlanete(planete);
  const couleur = new THREE.Color(couleurAnnee(planete.anneeMoyenne));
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
      if (mat.color) mat.color.copy(couleur);
      if (mat.emissive) {
        mat.emissive.copy(couleur);
        // Émissif discret : préserve la lisibilité du terminateur jour/nuit sous l'éclairage solaire.
        mat.emissiveIntensity = 0.05;
      }
      if ('roughness' in mat) mat.roughness = 0.72;
      if ('metalness' in mat) mat.metalness = 0.05;
      if ('envMapIntensity' in mat) mat.envMapIntensity = 0.25;
      if (aCouleurSommet) mat.vertexColors = true;
      appliquerShaderPlanete(mat, graine, couleur);
      mat.needsUpdate = true;
    }
  });
  for (const mat of listerMateriaux(modelePlanete)) {
    materiaux.push({ mat, baseOpacity: mat.opacity ?? 1, toujoursTransparent: false });
  }
  corps.add(modelePlanete);

  const { mesh: atmosphere, materiau: atmoMat } = creerCoquilleAtmosphere(couleur, segments);
  corps.add(atmosphere);

  const aAnneau = planete.oeuvres.length >= SEUIL_ANNEAU;
  if (aAnneau) {
    const modeleAnneau = modeles.anneau ? clonerModele(modeles.anneau) : creerAnneauRepli(segments);
    const teinteAnneau = new THREE.Color(0xebf2ff).lerp(couleur, 0.36);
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

  // Halo distinct de l'anneau planétaire pour signaler la planète d'où l'on vient.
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

  // L'année reste toujours écrite en texte au-dessus de la planète (accessibilité daltonisme).
  const label = new SpriteText(
    `${planete.nom} · ${formaterPeriode(planete)}\n${formaterNbOeuvres(planete.oeuvres.length)}`,
    3.8,
    '#f2f2f2',
  );
  label.fontFace = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  label.fontWeight = '600';
  label.backgroundColor = 'rgba(5, 6, 13, 0.78)';
  label.borderColor = couleurAnnee(planete.anneeMoyenne);
  label.borderWidth = 0.35;
  label.borderRadius = 1.6;
  label.padding = [2.4, 1.3];
  label.material.depthWrite = false;
  label.material.toneMapped = false;
  label.position.set(0, rayon + 6.2, 0);

  groupe.add(corps, label);

  const ctrl = {
    corps,
    label,
    halo,
    atmoMat,
    materiaux,
    materiauxHalo: [
      { mat: matTore, baseOpacity: 0.92 },
      { mat: matAura, baseOpacity: 0.18 },
    ],
  };
  appliquerEtatPlanete(ctrl, active, courante);

  return { groupe, ctrl };
}

export default function Espace3D({ galaxie, plage, planeteCouranteId, cibleId, reduit, onSauter }) {
  const conteneurRef = useRef(null);
  const grapheRef = useRef(null);
  const objetsPlanetesRef = useRef(new Map());
  const vaisseauRef = useRef(null);
  const cameraInitialiseeRef = useRef(false);
  const tweensSautRef = useRef([]);
  const mobileRef = useRef(false);

  const onSauterRef = useRef(onSauter);
  const plageRef = useRef(plage);
  const planeteCouranteIdRef = useRef(planeteCouranteId);
  const cibleIdRef = useRef(cibleId);
  const reduitRef = useRef(reduit);
  const appliquerSautRef = useRef(() => {});

  useEffect(() => {
    onSauterRef.current = onSauter;
    plageRef.current = plage;
    planeteCouranteIdRef.current = planeteCouranteId;
    cibleIdRef.current = cibleId;
    reduitRef.current = reduit;
  });

  // Création de la scène 3D (une fois par galaxie).
  useEffect(() => {
    const el = conteneurRef.current;
    if (!el) return undefined;

    let demonte = false;
    cameraInitialiseeRef.current = false;
    objetsPlanetesRef.current.clear();

    const mobile = window.innerWidth < SEUIL_MOBILE;
    mobileRef.current = mobile;
    const segments = mobile ? 16 : 28;
    const modeles = { planete: null, anneau: null, vaisseau: null };
    const textureAnneau = creerTextureAnneau();
    const texturePlume = creerTexturePlume();

    const donnees = structuredClone({ nodes: galaxie.planetes, links: galaxie.routes });
    const parId = new Map(donnees.nodes.map((n) => [n.id, n]));

    const construireNoeud = (planete) => {
      const { groupe, ctrl } = creerObjetPlanete(planete, {
        modeles,
        textureAnneau,
        segments,
        active: estPlaneteActive(planete, plageRef.current),
        courante: planete.id === planeteCouranteIdRef.current,
      });
      objetsPlanetesRef.current.set(planete.id, ctrl);
      return groupe;
    };

    const graphe = new ForceGraph3D(el, { controlType: 'orbit' })
      .graphData(donnees)
      .backgroundColor('#05060d')
      .showNavInfo(false)
      .enableNodeDrag(false)
      .warmupTicks(120)
      .cooldownTicks(1)
      .nodeThreeObject(construireNoeud)
      .nodeThreeObjectExtend(false)
      .nodeLabel((n) => `<strong>${echapper(n.nom)}</strong> · ${formaterPeriode(n)} (${formaterNbOeuvres(n.oeuvres.length)})`)
      .linkOpacity(1)
      .linkWidth((l) => 0.45 + Math.min(l.liens?.length ?? 1, 6) * 0.4)
      .linkHoverPrecision(3)
      .linkLabel((l) => formaterInfobulleRoute(l, parId))
      .linkDirectionalParticleSpeed(0.004)
      .linkDirectionalParticleWidth(1.5)
      .linkDirectionalParticleColor(() => 'rgba(185, 220, 255, 0.9)')
      .onNodeClick((n) => onSauterRef.current(n.id))
      .width(el.clientWidth)
      .height(el.clientHeight);

    graphe.d3Force('link')?.distance(72);
    graphe.d3Force('charge')?.strength(-220);
    // Rappel gravitationnel doux : évite que des composantes connexes sans route entre elles ne s'éloignent à l'infini.
    graphe.d3Force('gravite', (alpha) => {
      for (const n of donnees.nodes) {
        n.vx -= (n.x ?? 0) * alpha * 0.08;
        n.vy -= (n.y ?? 0) * alpha * 0.14;
        n.vz -= (n.z ?? 0) * alpha * 0.08;
      }
    });

    const renderer = graphe.renderer();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const scene = graphe.scene();
    const camera = graphe.camera();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    scene.environment = envRT.texture;

    // Remplace l'AmbientLight(Math.PI) par défaut de 3d-force-graph par un soleil directionnel qui sculpte les planètes.
    const soleil = new THREE.DirectionalLight(0xfff4e2, 3.2);
    soleil.position.copy(DIR_SOLEIL).multiplyScalar(300);
    const contreJour = new THREE.DirectionalLight(0x4b79cc, 0.45);
    contreJour.position.copy(DIR_SOLEIL).multiplyScalar(-240);
    const ambiante = new THREE.HemisphereLight(0x324672, 0x080c18, 0.36);
    graphe.lights([soleil, contreJour, ambiante]);

    const controls = graphe.controls();
    if (controls && 'enableDamping' in controls) {
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
    }

    const etoiles = creerChampEtoiles(mobile ? 700 : 2200);
    scene.add(etoiles.points);

    // Three.js ne rend les enfants de la caméra (le vaisseau) que si la caméra est dans la scène.
    scene.add(camera);
    const vaisseauAncre = new THREE.Group();
    vaisseauAncre.position.set(0, mobile ? -2.4 : -3.6, mobile ? -12.5 : -11.5);
    vaisseauAncre.scale.setScalar(mobile ? 0.58 : 0.72);
    vaisseauAncre.rotation.x = 0.22;

    const vaisseauPivot = new THREE.Group();
    const vaisseauActif = preparerVaisseau(creerVaisseauRepli(), texturePlume, true);
    vaisseauPivot.add(vaisseauActif.modele);
    vaisseauAncre.add(vaisseauPivot);

    // Éclairage de proximité sur la caméra pour sculpter le vaisseau sans éclairer les planètes lointaines.
    const lumiereCoque = new THREE.PointLight(0xe4eeff, 3.6, 22);
    lumiereCoque.position.set(2.4, 0.6, -8.8);
    const lumiereReacteurs = new THREE.PointLight(COULEUR_REACTEUR, 2.0, 12);
    lumiereReacteurs.position.set(0, mobile ? -2.4 : -3.6, -9.2);

    camera.add(vaisseauAncre, lumiereCoque, lumiereReacteurs);

    vaisseauRef.current = {
      ancre: vaisseauAncre,
      pivot: vaisseauPivot,
      actuel: vaisseauActif,
      lumiereReacteurs,
    };

    const placerCameraInitiale = () => {
      if (demonte || cameraInitialiseeRef.current) return;
      const noeuds = graphe.graphData().nodes;
      if (!noeuds.length || noeuds[0].x === undefined) return;
      cameraInitialiseeRef.current = true;

      const courante = planeteCouranteIdRef.current
        ? noeuds.find((n) => n.id === planeteCouranteIdRef.current)
        : null;

      if (courante) {
        const px = courante.x ?? 0;
        const py = courante.y ?? 0;
        const pz = courante.z ?? 0;
        const norm = Math.hypot(px, py, pz);
        const ux = norm > 1 ? px / norm : 0;
        const uy = norm > 1 ? py / norm : 0;
        const uz = norm > 1 ? pz / norm : 1;
        const dist = rayonPlanete(courante) * 4.5 + 52;
        graphe.cameraPosition(
          { x: px + ux * dist, y: py + uy * dist + 18, z: pz + uz * dist },
          { x: px, y: py, z: pz },
          0,
        );
      } else {
        // Cadrage direct depuis les positions simulées : onEngineStop s'exécute avant la copie dans obj.position.
        let cx = 0;
        let cy = 0;
        let cz = 0;
        for (const n of noeuds) {
          cx += n.x ?? 0;
          cy += n.y ?? 0;
          cz += n.z ?? 0;
        }
        cx /= noeuds.length;
        cy /= noeuds.length;
        cz /= noeuds.length;

        let rayonGalaxie = 40;
        for (const n of noeuds) {
          const d = Math.hypot((n.x ?? 0) - cx, (n.y ?? 0) - cy, (n.z ?? 0) - cz) + rayonPlanete(n) * 2.4;
          if (d > rayonGalaxie) rayonGalaxie = d;
        }

        const vFov = (camera.fov * Math.PI) / 180;
        const hFov = 2 * Math.atan(Math.tan(vFov / 2) * (camera.aspect || 1));
        const dist = (rayonGalaxie / Math.sin(Math.min(vFov, hFov) / 2)) * 1.15;
        // Léger décalage à droite du point visé sur bureau pour laisser respirer la scène à gauche du menu Destinations.
        const decalX = mobileRef.current ? 0 : rayonGalaxie * 0.18;
        graphe.cameraPosition(
          { x: cx + decalX, y: cy + dist * 0.24, z: cz + dist * 0.97 },
          { x: cx + decalX, y: cy, z: cz },
          0,
        );
      }

      controls?.update?.();
      if (cibleIdRef.current) appliquerSautRef.current();
    };

    graphe.onEngineStop(placerCameraInitiale);
    grapheRef.current = graphe;

    const loader = new GLTFLoader();
    Promise.all([
      chargerModele(loader, URL_MODELES.planete),
      chargerModele(loader, URL_MODELES.anneau),
      chargerModele(loader, URL_MODELES.vaisseau),
    ]).then(([mPlanete, mAnneau, mVaisseau]) => {
      if (demonte) return;
      if (mPlanete || mAnneau) {
        modeles.planete = mPlanete;
        modeles.anneau = mAnneau;
        objetsPlanetesRef.current.clear();
        graphe.nodeThreeObject((p) => construireNoeud(p));
      }
      if (mVaisseau && vaisseauRef.current) {
        const ancien = vaisseauRef.current.actuel;
        vaisseauPivot.remove(ancien.modele);
        libererObjet(ancien.modele);
        const nouveau = preparerVaisseau(clonerModele(mVaisseau), texturePlume, false);
        vaisseauPivot.add(nouveau.modele);
        vaisseauRef.current.actuel = nouveau;
        if (cibleIdRef.current) appliquerSautRef.current();
      }
    });

    const observateur = new ResizeObserver(() => {
      const estMobile = window.innerWidth < SEUIL_MOBILE;
      mobileRef.current = estMobile;
      graphe.width(el.clientWidth).height(el.clientHeight);
      graphe.renderer().setPixelRatio(Math.min(window.devicePixelRatio || 1, estMobile ? 1 : 2));
      vaisseauAncre.position.set(0, estMobile ? -2.4 : -3.6, estMobile ? -12.5 : -11.5);
      vaisseauAncre.scale.setScalar(estMobile ? 0.58 : 0.72);
      lumiereReacteurs.position.set(0, estMobile ? -2.4 : -3.6, -9.2);
    });
    observateur.observe(el);

    return () => {
      demonte = true;
      observateur.disconnect();
      tweensSautRef.current.forEach((tw) => tw.kill());
      tweensSautRef.current = [];
      scene.remove(etoiles.points);
      etoiles.liberer();
      camera.remove(vaisseauAncre, lumiereCoque, lumiereReacteurs);
      libererObjet(vaisseauAncre);
      scene.remove(camera);
      scene.environment = null;
      envRT.dispose();
      pmrem.dispose();
      textureAnneau.dispose();
      texturePlume.dispose();
      objetsPlanetesRef.current.clear();
      vaisseauRef.current = null;
      graphe._destructor();
      grapheRef.current = null;
    };
  }, [galaxie]);

  // Atténuation hors plage, halo de planète courante et trafic des routes.
  useEffect(() => {
    const graphe = grapheRef.current;
    if (!graphe) return;

    const actifs = new Map(galaxie.planetes.map((p) => [p.id, estPlaneteActive(p, plage)]));
    for (const p of galaxie.planetes) {
      const ctrl = objetsPlanetesRef.current.get(p.id);
      if (ctrl) appliquerEtatPlanete(ctrl, actifs.get(p.id), p.id === planeteCouranteId);
    }

    const routeActive = (l) => Boolean(actifs.get(idDe(l.source)) && actifs.get(idDe(l.target)));
    const mobile = mobileRef.current;

    graphe
      .linkColor((l) => (routeActive(l) ? 'rgba(145, 190, 255, 0.55)' : 'rgba(145, 190, 255, 0.08)'))
      .linkDirectionalParticles((l) => {
        if (reduit || !routeActive(l)) return 0;
        return mobile ? 1 : Math.min(4, Math.max(1, l.liens?.length ?? 1));
      });
  }, [galaxie, plage, planeteCouranteId, reduit]);

  // Oscillation du vaisseau et rotation lente des planètes (désactivées si reduit).
  useEffect(() => {
    const vaisseau = vaisseauRef.current;
    if (!vaisseau) return undefined;

    if (reduit) {
      vaisseau.pivot.position.set(0, 0, 0);
      vaisseau.pivot.rotation.set(0, 0, 0);
      return undefined;
    }

    let rafId = 0;
    let precedent = performance.now();
    const animer = (maintenant) => {
      const dt = Math.min(0.1, (maintenant - precedent) / 1000);
      precedent = maintenant;
      const t = maintenant / 1000;
      const amp = mobileRef.current ? 0.6 : 1;

      vaisseau.pivot.position.y = Math.sin(t * 1.4) * 0.14 * amp;
      vaisseau.pivot.rotation.z = Math.sin(t * 0.95) * 0.038 * amp;
      vaisseau.pivot.rotation.x = Math.cos(t * 1.1) * 0.015 * amp;

      for (const ctrl of objetsPlanetesRef.current.values()) {
        ctrl.corps.rotation.y += dt * 0.08;
      }
      rafId = requestAnimationFrame(animer);
    };

    rafId = requestAnimationFrame(animer);
    return () => cancelAnimationFrame(rafId);
  }, [galaxie, reduit]);

  // Saut en hyperespace : pivot sur place de la caméra (~0,6 s) et poussée des réacteurs.
  useEffect(() => {
    const appliquerSaut = () => {
      const graphe = grapheRef.current;
      const vaisseau = vaisseauRef.current;
      if (!graphe || !vaisseau) return;

      tweensSautRef.current.forEach((tw) => tw.kill());
      tweensSautRef.current = [];

      const { materiauxReacteurs, panaches, materiauxLueur } = vaisseau.actuel;
      const { lumiereReacteurs } = vaisseau;

      if (!cibleId) {
        graphe.enableNavigationControls(true);
        for (const { mat, intensiteBase } of materiauxReacteurs) {
          if ('emissiveIntensity' in mat) mat.emissiveIntensity = intensiteBase;
        }
        for (const p of panaches) p.scale.set(1, 1, 1);
        for (const { mat, baseOpacity } of materiauxLueur) {
          mat.opacity = baseOpacity;
        }
        lumiereReacteurs.intensity = 2.0;
        return;
      }

      if (!cameraInitialiseeRef.current) return;

      const cible = graphe.graphData().nodes.find((n) => n.id === cibleId);
      if (!cible) return;

      graphe.enableNavigationControls(false);

      const intensifier = (duree) => {
        for (const { mat, intensiteBase } of materiauxReacteurs) {
          if (!('emissiveIntensity' in mat)) continue;
          const cibleIntensite = Math.max(5.5, intensiteBase * 3.0);
          if (duree === 0) {
            mat.emissiveIntensity = cibleIntensite;
          } else {
            tweensSautRef.current.push(gsap.to(mat, { emissiveIntensity: cibleIntensite, duration: duree, ease: 'power2.in' }));
          }
        }
        if (duree === 0) {
          for (const p of panaches) p.scale.set(1.35, 1.35, 2.7);
          for (const { mat } of materiauxLueur) mat.opacity = 1;
          lumiereReacteurs.intensity = 7.5;
        } else {
          tweensSautRef.current.push(
            ...panaches.map((p) => gsap.to(p.scale, { x: 1.35, y: 1.35, z: 2.7, duration: duree, ease: 'power2.in' })),
            ...materiauxLueur.map(({ mat }) => gsap.to(mat, { opacity: 1, duration: duree, ease: 'power2.in' })),
            gsap.to(lumiereReacteurs, { intensity: 7.5, duration: duree, ease: 'power2.in' }),
          );
        }
      };

      const camera = graphe.camera();
      const controls = graphe.controls();
      const cibleVec = new THREE.Vector3(cible.x ?? 0, cible.y ?? 0, cible.z ?? 0);

      intensifier(reduit ? 0 : 0.45);

      if (camera.position.distanceToSquared(cibleVec) < 1e-4) return;

      const direction = cibleVec.clone().sub(camera.position).normalize();
      const haut = Math.abs(direction.dot(camera.up)) > 0.99 ? new THREE.Vector3(0, 0, 1) : camera.up;
      const matrice = new THREE.Matrix4().lookAt(camera.position, cibleVec, haut);
      const qDebut = camera.quaternion.clone();
      const qFin = new THREE.Quaternion().setFromRotationMatrix(matrice);

      if (reduit) {
        camera.quaternion.copy(qFin);
        controls?.target?.copy(cibleVec);
        return;
      }

      const etatPivot = { t: 0 };
      tweensSautRef.current.push(
        gsap.to(etatPivot, {
          t: 1,
          duration: DUREE_PIVOT_S,
          ease: 'power2.inOut',
          onUpdate: () => {
            camera.quaternion.slerpQuaternions(qDebut, qFin, etatPivot.t);
          },
          onComplete: () => {
            controls?.target?.copy(cibleVec);
          },
        }),
      );
    };

    appliquerSautRef.current = appliquerSaut;
    appliquerSaut();

    return () => {
      tweensSautRef.current.forEach((tw) => tw.kill());
      tweensSautRef.current = [];
    };
  }, [galaxie, cibleId, reduit]);

  const planetesMenu = useMemo(
    () =>
      galaxie.planetes.map((p) => ({
        ...p,
        active: estPlaneteActive(p, plage),
        periode: formaterPeriode(p),
        nbTexte: formaterNbOeuvres(p.oeuvres.length),
      })),
    [galaxie.planetes, plage],
  );

  return (
    <div className={styles.espace}>
      <div
        ref={conteneurRef}
        className={styles.canvas}
        role="img"
        aria-label="Carte spatiale 3D des planètes thématiques du musée. Cliquez sur une planète pour lancer un saut, ou utilisez le menu Destinations au clavier."
      />

      <nav className={styles.destinations} aria-label="Destinations">
        <h2 className={styles.titre}>Destinations</h2>
        <ul className={styles.liste}>
          {planetesMenu.map((p) => {
            const estCourante = p.id === planeteCouranteId;
            const classes = [
              styles.bouton,
              estCourante ? styles.courante : '',
              !p.active ? styles.attenuee : '',
            ]
              .filter(Boolean)
              .join(' ');
            const couleur = couleurAnnee(p.anneeMoyenne);

            return (
              <li key={p.id}>
                <button
                  type="button"
                  className={classes}
                  aria-current={estCourante ? 'location' : undefined}
                  onClick={() => onSauter(p.id)}
                >
                  <span className={styles.entetePlanete}>
                    <span className={styles.pastille} style={{ background: couleur, color: couleur }} aria-hidden="true" />
                    <span className={styles.nom}>{p.nom}</span>
                    {estCourante && <span className={styles.badgeCourante}>Ici</span>}
                  </span>
                  <span className={styles.details}>
                    <span>{p.periode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{p.nbTexte}</span>
                    {!p.active && <span className={styles.badgeAttenuee}>atténuée</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
