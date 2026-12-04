// Sculptures de la planète Marbre : chaque œuvre est interprétée en 3D procédurale détaillée.
// Ce sont des évocations (formes, matières, échelle réduite), pas des copies numérisées des originaux.
// Chaque constructeur renvoie { groupe, collisions, animer?(t, ctx), preparer?(renderer, scene) }.
// L'œuvre est posée en retrait (z < 0) : le sentier passe devant, vers +Z local. Client uniquement.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { aleatoire, graineDe } from '@/lib/bruit';
import { sculptureDe } from '@/lib/evocations';
import { COURBURE, GLSL_COURBURE, courber } from './materiaux';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function textureCanvas(l, h, dessiner, { repeter = false, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = l;
  c.height = h;
  dessiner(c.getContext('2d'), l, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeter) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// Bruit 3D léger (somme de sinus à phases aléatoires) pour déformer les volumes.
function bruit3(alea, octaves = 4) {
  const f = Array.from({ length: octaves }, (_, k) => [1.2 + alea() * 2.5 * (k + 1), 1.2 + alea() * 2.5 * (k + 1), 1.2 + alea() * 2.5 * (k + 1), alea() * 6.28, 1 / (k + 1)]);
  return (x, y, z) => f.reduce((s, [a, b, c, ph, amp]) => s + Math.sin(a * x + ph) * Math.sin(b * y + ph * 1.3) * Math.sin(c * z + ph * 0.7) * amp, 0);
}

// Croissance ramifiée (hyphes, coraux) : liste de branches { points, rayon, debut }.
function croissance(alea, departs, { pas = 0.09, etapes = [18, 40], ramif = 0.07, profondeur = 3, biais = V(0, 1, 0), poidsBiais = 0.35, rayon = 0.02, limite } = {}) {
  const branches = [];
  const pile = departs.map((d) => ({ p: d.p.clone(), dir: d.dir.clone().normalize(), niveau: 0, debut: 0 }));
  while (pile.length && branches.length < 400) {
    const b = pile.pop();
    const points = [b.p.clone()];
    const dir = b.dir.clone();
    const n = Math.round(etapes[0] + alea() * (etapes[1] - etapes[0])) >> b.niveau;
    for (let i = 0; i < n; i++) {
      dir.x += (alea() - 0.5) * 0.7;
      dir.y += (alea() - 0.5) * 0.7;
      dir.z += (alea() - 0.5) * 0.7;
      dir.normalize().lerp(biais, poidsBiais * 0.3).normalize();
      const suivant = points.at(-1).clone().addScaledVector(dir, pas);
      if (limite && !limite(suivant)) break;
      points.push(suivant);
      if (b.niveau < profondeur && alea() < ramif) {
        const d2 = dir.clone().add(V(alea() - 0.5, alea() - 0.5, alea() - 0.5).multiplyScalar(1.6)).normalize();
        pile.push({ p: suivant.clone(), dir: d2, niveau: b.niveau + 1, debut: b.debut + i * pas });
      }
    }
    if (points.length >= 3) branches.push({ points, rayon: rayon * 0.62 ** b.niveau, debut: b.debut });
  }
  return branches;
}

function tubes(branches, { radial = 4, distance = false } = {}) {
  const geos = branches.map((b) => {
    const courbe = new THREE.CatmullRomCurve3(b.points);
    const g = new THREE.TubeGeometry(courbe, b.points.length * 2, b.rayon, radial, false);
    if (distance) {
      const L = courbe.getLength();
      const uv = g.attributes.uv;
      const a = new Float32Array(uv.count);
      for (let i = 0; i < uv.count; i++) a[i] = b.debut + uv.getX(i) * L;
      g.setAttribute('aDist', new THREE.BufferAttribute(a, 1));
    }
    return g;
  });
  return mergeGeometries(geos);
}

// Matériau lumineux à impulsions qui parcourent les filaments (attribut aDist).
function materiauImpulsions(base, lueur) {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    { uTemps: { value: 0 }, uBase: { value: new THREE.Color(base) }, uLueur: { value: new THREE.Color(lueur) } },
  ]);
  return new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    vertexShader: /* glsl */ `
      attribute float aDist;
      varying float vDist;
      #include <fog_pars_vertex>
      void main() {
        vDist = aDist;
        vec3 transformed = position;
        ${GLSL_COURBURE}
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTemps;
      uniform vec3 uBase;
      uniform vec3 uLueur;
      varying float vDist;
      #include <fog_pars_fragment>
      void main() {
        float f = fract(vDist * 0.45 - uTemps * 0.5);
        float impulsion = exp(-pow(f * 7.0, 2.0)) + exp(-pow((1.0 - f) * 7.0, 2.0));
        gl_FragColor = vec4(uBase * 0.65 + uLueur * impulsion * 1.8, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
}

const sansOmbre = (o) => {
  o.userData.sansOmbre = true;
  return o;
};

// ---------------------------------------------------------------------------
const SCULPTURES = {
  // Haricot d'acier poli : il reflète le ciel, le sol et le visiteur qui passe dessous.
  miroir({ mat, mobile }) {
    const g = new THREE.Group();
    const Z = -2.4;
    const geo = new THREE.SphereGeometry(1, mobile ? 96 : 160, mobile ? 48 : 80);
    const p = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      let x = Math.sign(v.x) * Math.abs(v.x) ** 0.8 * 3.7;
      let y = Math.sign(v.y) * Math.abs(v.y) ** 0.85 * 2.0;
      const z = Math.sign(v.z) * Math.abs(v.z) ** 0.8 * 2.1;
      if (y < 0) {
        y *= 0.95;
        // Arche (omphalos) sous le haricot : on peut passer dessous.
        const poids = Math.min(1, -y / 1.9) ** 0.7;
        y += 1.25 * Math.exp(-((x / 1.5) ** 2)) * poids;
      }
      x *= 1 + 0.04 * Math.sin(v.z * 3);
      p.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    const acier = courber(new THREE.MeshStandardMaterial({ color: '#f3f5f8', metalness: 1, roughness: 0.045, envMapIntensity: 1.1 }));
    const haricot = new THREE.Mesh(geo, acier);
    haricot.position.set(0, -geo.boundingBox.min.y - 0.02, Z);
    g.add(haricot);
    // Parvis de granit.
    const parvis = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.6, 0.08, 64), mat('#a7a29b', { rugosite: 0.55 }));
    parvis.position.set(0, 0.04, Z);
    parvis.receiveShadow = true;
    g.add(parvis);
    for (let k = 1; k < 4; k++) {
      const joint = new THREE.Mesh(new THREE.TorusGeometry(k * 1.05, 0.012, 4, 96), mat('#7d786f', { rugosite: 0.8 }));
      joint.rotation.x = Math.PI / 2;
      joint.position.set(0, 0.085, Z);
      g.add(sansOmbre(joint));
    }

    // Reflets : une caméra cubique capture le monde autour du haricot (rafraîchie quand on est près).
    const cible = new THREE.WebGLCubeRenderTarget(mobile ? 128 : 256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const cameraCube = new THREE.CubeCamera(0.3, 2000, cible); // le ciel est une sphère de 900 m
    let images = 0;
    const capturer = (renderer, scene) => {
      haricot.visible = false;
      haricot.getWorldPosition(cameraCube.position);
      cameraCube.position.y += 0.6;
      const ombres = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      cameraCube.update(renderer, scene);
      renderer.shadowMap.autoUpdate = ombres;
      haricot.visible = true;
      if (acier.envMap !== cible.texture) {
        acier.envMap = cible.texture;
        acier.needsUpdate = true;
      }
    };
    return {
      groupe: g,
      collisions: [{ x: 0, z: Z, r: 3.3 }],
      preparer: capturer,
      animer(t, ctx) {
        images += 1;
        if (!ctx?.renderer || ctx.reduit || mobile) return;
        if (ctx.distance < 16 && images % 10 === 0) capturer(ctx.renderer, ctx.scene);
      },
      liberer: () => cible.dispose(),
    };
  },

  // Tapis de graines de porcelaine peintes une à une, et une graine géante pour voir le détail du pinceau.
  graines({ mat, mobile, alea }) {
    const g = new THREE.Group();
    const Z = -1.9;
    const L = 5.0;
    const P = 3.0;
    const peinture = (fin) => (ctx, l, h) => {
      ctx.fillStyle = '#ece8df';
      ctx.fillRect(0, 0, l, h);
      for (let i = 0; i < l * h * 0.02; i++) {
        ctx.fillStyle = `rgba(150,140,125,${alea() * 0.15})`;
        ctx.fillRect(alea() * l, alea() * h, 1, 1);
      }
      // Bandes sombres peintes à la main dans le sens de la longueur, bords irréguliers.
      for (let k = 0; k < 7; k++) {
        const u0 = (k / 7 + alea() * 0.03) * l;
        const largeur = l * (0.035 + alea() * 0.03);
        ctx.fillStyle = '#26241f';
        ctx.beginPath();
        ctx.moveTo(u0, 0);
        for (let y = 0; y <= h; y += h / 24) ctx.lineTo(u0 + Math.sin(y * 0.3 + k) * largeur * 0.25 + (alea() - 0.5) * (fin ? 3 : 1), y);
        for (let y = h; y >= 0; y -= h / 24) ctx.lineTo(u0 + largeur + Math.sin(y * 0.27 + k) * largeur * 0.3 + (alea() - 0.5) * (fin ? 3 : 1), y);
        ctx.fill();
        if (fin) {
          // Coups de pinceau visibles : traînées plus claires dans la peinture.
          ctx.strokeStyle = 'rgba(90,85,78,0.6)';
          ctx.lineWidth = 1;
          for (let s = 0; s < 6; s++) {
            const x = u0 + alea() * largeur;
            ctx.beginPath();
            ctx.moveTo(x, alea() * h * 0.3);
            ctx.lineTo(x + (alea() - 0.5) * 4, h * (0.6 + alea() * 0.4));
            ctx.stroke();
          }
        }
      }
    };
    const texPetite = textureCanvas(64, 32, peinture(false));
    const texGrande = textureCanvas(512, 256, peinture(true));

    const graine = (rayon, long, epais, segs) => {
      const geo = new THREE.SphereGeometry(1, segs, Math.round(segs * 0.66));
      geo.scale(rayon, long, epais);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        if (y > 0) p.setX(i, p.getX(i) * (1 - 0.5 * (y / long) ** 1.5));
      }
      geo.computeVertexNormals();
      return geo;
    };

    // Monticule gris qui comble les vides entre les graines.
    const tas = (x, z) => 0.05 + 0.26 * Math.exp(-((x / 2.0) ** 2) - ((z / 1.2) ** 2));
    const geoTas = new THREE.PlaneGeometry(L, P, 40, 24);
    geoTas.rotateX(-Math.PI / 2);
    const pt = geoTas.attributes.position;
    for (let i = 0; i < pt.count; i++) pt.setY(i, tas(pt.getX(i), pt.getZ(i)) - 0.04);
    geoTas.computeVertexNormals();
    const fond = new THREE.Mesh(geoTas, mat('#77736c', { rugosite: 0.9 }));
    fond.position.set(0, 0.06, Z);
    g.add(sansOmbre(fond));
    // Cadre bas en béton clair.
    const beton = mat('#d9d4ca', { rugosite: 0.85 });
    for (const [l, p, x, z] of [
      [L + 0.3, 0.15, 0, -P / 2 - 0.08],
      [L + 0.3, 0.15, 0, P / 2 + 0.08],
      [0.15, P, -L / 2 - 0.08, 0],
      [0.15, P, L / 2 + 0.08, 0],
    ]) {
      const bord = new THREE.Mesh(new THREE.BoxGeometry(l, 0.12, p), beton);
      bord.position.set(x, 0.06, Z + z);
      g.add(bord);
    }

    const N = mobile ? 1800 : 5200;
    const geoGraine = graine(0.048, 0.12, 0.022, 10);
    geoGraine.rotateX(Math.PI / 2);
    const graines = new THREE.InstancedMesh(geoGraine, courber(new THREE.MeshStandardMaterial({ map: texPetite, roughness: 0.32 })), N);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const x = (alea() - 0.5) * (L - 0.15);
      const z = (alea() - 0.5) * (P - 0.15);
      const y = tas(x, z) + 0.02 - alea() * 0.03;
      e.set((alea() - 0.5) * 0.7, alea() * Math.PI * 2, (alea() - 0.5) * 0.7);
      q.setFromEuler(e);
      m.compose(V(x, y, z + Z), q, V(1, 1, 1).multiplyScalar(0.85 + alea() * 0.3));
      graines.setMatrixAt(i, m);
      graines.setColorAt(i, c.setScalar(0.85 + alea() * 0.15));
    }
    graines.castShadow = false;
    graines.receiveShadow = true;
    g.add(sansOmbre(graines));

    // Graine géante sur un socle, à gauche du sentier.
    const socle = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.0, 0.8), mat('#f2efe9', { rugosite: 0.6 }));
    socle.position.set(-3.2, 0.5, 0.3);
    g.add(socle);
    const geante = new THREE.Mesh(
      graine(0.3, 0.78, 0.13, 64),
      courber(new THREE.MeshPhysicalMaterial({ map: texGrande, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 })),
    );
    geante.position.set(-3.2, 1.85, 0.3);
    geante.rotation.set(0.1, 0.6, -0.18);
    g.add(geante);
    return {
      groupe: g,
      collisions: [
        { x: 0, z: Z, r: 2.6 },
        { x: -3.2, z: 0.3, r: 0.6 },
      ],
      animer(t) {
        geante.rotation.y = 0.6 + t * 0.25;
      },
    };
  },

  // Douze blocs de glace disposés en cadran : ils fondent goutte à goutte dans leurs flaques.
  glace({ alea, mobile }) {
    const g = new THREE.Group();
    const Z = -2.5;
    const R = 2.9;
    const matGlace = courber(
      new THREE.MeshPhysicalMaterial({
        color: '#d4f0ff',
        roughness: 0.07,
        transparent: true,
        opacity: 0.74,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
        ior: 1.31,
        emissive: '#0e2c3d',
        emissiveIntensity: 0.3,
        flatShading: true,
        envMapIntensity: 1.5,
      }),
    );
    const matCoeur = courber(new THREE.MeshStandardMaterial({ color: '#5fb4e2', transparent: true, opacity: 0.5, roughness: 0.3, depthWrite: false }));
    const matFlaque = courber(new THREE.MeshStandardMaterial({ color: '#1d4a66', roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.6 }));
    const matGoutte = courber(new THREE.MeshStandardMaterial({ color: '#cdeeff', roughness: 0.05, transparent: true, opacity: 0.85 }));
    const gouttes = [];
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const x = Math.sin(a) * R;
      const z = Z + Math.cos(a) * R;
      const geo = new THREE.IcosahedronGeometry(1, mobile ? 2 : 3);
      const n = bruit3(alea);
      const pos = geo.attributes.position;
      const v = new THREE.Vector3();
      const sx = 0.75 + alea() * 0.3;
      const sy = 0.6 + alea() * 0.45;
      const sz = 0.6 + alea() * 0.25;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        v.multiplyScalar(1 + 0.18 * n(v.x * 1.4, v.y * 1.4, v.z * 1.4));
        v.set(v.x * sx, v.y * sy, v.z * sz);
        if (v.y < -sy * 0.45) v.y = -sy * 0.45 + (v.y + sy * 0.45) * 0.15;
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      geo.computeVertexNormals();
      geo.computeBoundingBox();
      const bloc = new THREE.Mesh(geo, matGlace);
      bloc.position.set(x, -geo.boundingBox.min.y - 0.04, z);
      bloc.rotation.y = alea() * Math.PI;
      g.add(bloc);
      const coeur = new THREE.Mesh(geo, matCoeur);
      coeur.scale.setScalar(0.55);
      bloc.add(sansOmbre(coeur));
      const flaque = new THREE.Mesh(new THREE.CircleGeometry(0.85 + alea() * 0.35, 32), matFlaque);
      flaque.rotation.x = -Math.PI / 2;
      flaque.scale.set(1, 0.75 + alea() * 0.3, 1);
      flaque.position.set(x, 0.015, z);
      g.add(sansOmbre(flaque));
      // Une goutte par bloc et son onde sur la flaque.
      const goutte = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), matGoutte);
      const ang = alea() * Math.PI * 2;
      const bord = { x: x + Math.cos(ang) * sx * 0.75, z: z + Math.sin(ang) * sz * 0.75, h: 0.18 + alea() * 0.12 };
      const onde = new THREE.Mesh(
        new THREE.RingGeometry(0.03, 0.045, 24),
        courber(new THREE.MeshBasicMaterial({ color: '#e8f8ff', transparent: true, opacity: 0, depthWrite: false })),
      );
      onde.rotation.x = -Math.PI / 2;
      onde.position.set(bord.x, 0.025, bord.z);
      g.add(sansOmbre(goutte), sansOmbre(onde));
      gouttes.push({ goutte, onde, bord, periode: 1.3 + alea() * 1.6, phase: alea() * 3 });
    }
    return {
      groupe: g,
      collisions: [{ x: 0, z: Z, r: 3.8 }],
      animer(t) {
        for (const d of gouttes) {
          const u = ((t + d.phase) % d.periode) / d.periode;
          const chute = Math.min(1, u / 0.25);
          d.goutte.visible = u < 0.25;
          d.goutte.position.set(d.bord.x, d.bord.h * (1 - chute * chute), d.bord.z);
          const o = Math.max(0, (u - 0.25) / 0.75);
          d.onde.scale.setScalar(1 + o * 9);
          d.onde.material.opacity = u >= 0.25 ? 0.6 * (1 - o) : 0;
        }
      },
    };
  },

  // Arc monumental emballé de toile bleu argenté, sanglé de cordes rouges.
  empaquete({ alea }) {
    const g = new THREE.Group();
    const Z = -3.4;
    const W = 6.2;
    const H = 6.6;
    const D = 3.0;
    const ouverture = 1.15;
    const naissance = 3.2;
    const forme = new THREE.Shape();
    forme.moveTo(-W / 2, 0);
    forme.lineTo(-ouverture, 0);
    forme.lineTo(-ouverture, naissance);
    forme.absarc(0, naissance, ouverture, Math.PI, 0, true);
    forme.lineTo(ouverture, 0);
    forme.lineTo(W / 2, 0);
    forme.lineTo(W / 2, H);
    forme.lineTo(-W / 2, H);
    forme.closePath();
    const geo = new THREE.ExtrudeGeometry(forme, { depth: D, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.14, bevelSegments: 3, curveSegments: 28 });
    geo.translate(0, 0, -D / 2);

    // Plis de la toile : carte de normales et ombrage des creux, à partir d'un profil de drapé.
    const T = 512;
    const plis = Array.from({ length: 7 }, () => [2 + alea() * 9, alea() * 6.28, 0.3 + alea() * 0.7]);
    const relief = (x, y) =>
      plis.reduce((s, [f, ph, a]) => s + Math.sin((x / T) * Math.PI * 2 * f + ph + Math.sin((y / T) * 6.28 * 1.5 + ph) * 0.6) * a, 0);
    const champ = new Float32Array(T * T);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) champ[y * T + x] = relief(x, y);
    const normales = textureCanvas(
      T,
      T,
      (ctx) => {
        const img = ctx.createImageData(T, T);
        for (let y = 0; y < T; y++)
          for (let x = 0; x < T; x++) {
            const dx = champ[y * T + ((x + 1) % T)] - champ[y * T + ((x + T - 1) % T)];
            const dy = champ[((y + 1) % T) * T + x] - champ[((y + T - 1) % T) * T + x];
            const n = V(-dx * 2.2, -dy * 2.2, 1).normalize();
            const i = (y * T + x) * 4;
            img.data[i] = (n.x * 0.5 + 0.5) * 255;
            img.data[i + 1] = (n.y * 0.5 + 0.5) * 255;
            img.data[i + 2] = (n.z * 0.5 + 0.5) * 255;
            img.data[i + 3] = 255;
          }
        ctx.putImageData(img, 0, 0);
      },
      { repeter: true, srgb: false },
    );
    const creux = textureCanvas(
      T,
      T,
      (ctx) => {
        const img = ctx.createImageData(T, T);
        for (let i = 0; i < T * T; i++) {
          const v = 200 + Math.max(-1, Math.min(1, champ[i] / 2.5)) * 55;
          img.data.set([v, v, v * 1.02, 255], i * 4);
        }
        ctx.putImageData(img, 0, 0);
      },
      { repeter: true },
    );
    for (const t of [normales, creux]) t.repeat.set(0.42, 0.22);
    const toile = courber(
      new THREE.MeshPhysicalMaterial({
        color: '#b4c3d6',
        map: creux,
        normalMap: normales,
        normalScale: new THREE.Vector2(1.4, 1.4),
        metalness: 0.55,
        roughness: 0.36,
        sheen: 1,
        sheenColor: new THREE.Color('#e6efff'),
        sheenRoughness: 0.35,
      }),
    );
    const arc = new THREE.Mesh(geo, toile);
    arc.position.z = Z;
    g.add(arc);
    // Corniches emballées.
    for (const [y, h] of [
      [4.55, 0.32],
      [H - 0.05, 0.26],
    ]) {
      const corniche = new THREE.Mesh(new THREE.BoxGeometry(W + 0.55, h, D + 0.55, 24, 2, 12), toile);
      corniche.position.set(0, y, Z);
      g.add(corniche);
    }

    // Cordes rouges : boucles horizontales autour des piles puis de l'attique, et montants verticaux.
    const boucle = (cx, largeur, profondeur, y) => {
      const lx = largeur / 2;
      const lz = profondeur / 2;
      const ch = 0.12;
      const pts = [
        [-lx + ch, -lz],
        [lx - ch, -lz],
        [lx, -lz + ch],
        [lx, lz - ch],
        [lx - ch, lz],
        [-lx + ch, lz],
        [-lx, lz - ch],
        [-lx, -lz + ch],
      ].map(([x, z]) => V(cx + x, y + (alea() - 0.5) * 0.04, Z + z));
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.05), 96, 0.032, 5, true);
    };
    const cordes = [];
    const ext = 0.32;
    for (const y of [0.45, 1.25, 2.05, 2.85, 3.65]) {
      for (const s of [-1, 1]) cordes.push(boucle((s * (W / 2 + ouverture)) / 2, W / 2 - ouverture + ext, D + ext, y));
    }
    for (const y of [4.85, 5.45, 6.05]) cordes.push(boucle(0, W + ext, D + ext, y));
    for (const x of [-2.75, -1.6, 1.6, 2.75])
      for (const s of [-1, 1]) {
        const z = Z + s * (D / 2 + ext / 2);
        cordes.push(new THREE.TubeGeometry(new THREE.LineCurve3(V(x, 0.05, z), V(x, H + 0.05, z)), 8, 0.03, 5, false));
      }
    for (const x of [-0.5, 0.5])
      for (const s of [-1, 1]) {
        const z = Z + s * (D / 2 + ext / 2);
        cordes.push(new THREE.TubeGeometry(new THREE.LineCurve3(V(x, naissance + ouverture + 0.05, z), V(x, H + 0.05, z)), 6, 0.03, 5, false));
      }
    g.add(new THREE.Mesh(mergeGeometries(cordes), courber(new THREE.MeshStandardMaterial({ color: '#c41d2a', roughness: 0.65 }))));
    // Dallage de la place.
    const dalle = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.06, 5.2), courber(new THREE.MeshStandardMaterial({ color: '#cbc4b7', roughness: 0.8 })));
    dalle.position.set(0, 0.03, Z);
    dalle.receiveShadow = true;
    g.add(sansOmbre(dalle));
    return {
      groupe: g,
      collisions: [
        { x: -2.15, z: Z, r: 1.85 },
        { x: 2.15, z: Z, r: 1.85 },
      ],
    };
  },

  // Formes cultivées en mycélium, parcourues d'un réseau d'hyphes où circulent des impulsions lumineuses.
  mycelium({ mat, alea, mobile }) {
    const g = new THREE.Group();
    const Z = -2.3;
    const lit = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.85, 0.26, 48), mat('#3a2a1e', { rugosite: 1 }));
    lit.position.set(0, 0.13, Z);
    g.add(lit);
    const feutre = textureCanvas(
      256,
      256,
      (ctx, l, h) => {
        ctx.fillStyle = '#e9dfca';
        ctx.fillRect(0, 0, l, h);
        for (let i = 0; i < 2600; i++) {
          ctx.strokeStyle = `rgba(${150 + alea() * 60},${130 + alea() * 50},${100 + alea() * 40},${0.15 + alea() * 0.3})`;
          ctx.lineWidth = 0.6 + alea();
          const x = alea() * l;
          const y = alea() * h;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + (alea() - 0.5) * 14, y + (alea() - 0.5) * 14, x + (alea() - 0.5) * 20, y + (alea() - 0.5) * 20);
          ctx.stroke();
        }
      },
      { repeter: true },
    );
    feutre.repeat.set(3, 2);
    const matFeutre = courber(new THREE.MeshStandardMaterial({ map: feutre, bumpMap: feutre, bumpScale: 0.6, roughness: 1, side: THREE.DoubleSide }));
    const formes = [
      { x: -1.0, z: Z - 0.3, h: 2.5, r: 0.55, k: 0.3 },
      { x: 1.0, z: Z + 0.3, h: 1.8, r: 0.48, k: 2.1 },
      { x: 0.1, z: Z - 1.1, h: 3.2, r: 0.62, k: 4.0 },
    ];
    const rayonA = (f, y) => f.r * (0.6 + 0.32 * Math.sin((y / f.h) * Math.PI * 1.2 + f.k) + 0.1 * Math.sin(y * 4.1 + f.k * 2));
    for (const f of formes) {
      const profil = [];
      for (let i = 0; i <= 28; i++) {
        const y = (i / 28) * f.h;
        profil.push(new THREE.Vector2(rayonA(f, y), y));
      }
      // Lèvre du vase, qui rentre vers l'intérieur.
      profil.push(new THREE.Vector2(rayonA(f, f.h) * 0.8, f.h + 0.04), new THREE.Vector2(rayonA(f, f.h) * 0.6, f.h - 0.08));
      const vase = new THREE.Mesh(new THREE.LatheGeometry(profil, mobile ? 32 : 56), matFeutre);
      vase.position.set(f.x, 0.25, f.z);
      g.add(vase);
    }
    // Carpophores en console sur les flancs des formes.
    const geoChapeau = new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    geoChapeau.scale(0.11, 0.04, 0.09);
    geoChapeau.translate(0, 0, 0.06);
    const nb = mobile ? 30 : 60;
    const chapeaux = new THREE.InstancedMesh(geoChapeau, mat('#d8c39b', { rugosite: 0.8 }), nb);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const c = new THREE.Color();
    for (let i = 0; i < nb; i++) {
      const f = formes[i % formes.length];
      const y = 0.2 + alea() * f.h * 0.9;
      const a = alea() * Math.PI * 2;
      const r = rayonA(f, y);
      q.setFromEuler(new THREE.Euler(0, -a + Math.PI / 2, 0));
      m.compose(V(f.x + Math.cos(a) * r, 0.25 + y, f.z + Math.sin(a) * r), q, V(1, 1, 1).multiplyScalar(0.6 + alea()));
      chapeaux.setMatrixAt(i, m);
      chapeaux.setColorAt(i, c.set('#e6d3ad').multiplyScalar(0.8 + alea() * 0.25));
    }
    g.add(chapeaux);

    // Réseau d'hyphes : il part du lit et grimpe le long des formes.
    const departs = [];
    for (let i = 0; i < (mobile ? 16 : 28); i++) {
      const f = formes[i % formes.length];
      const a = alea() * Math.PI * 2;
      const r = rayonA(f, 0) + 0.04;
      departs.push({ p: V(f.x + Math.cos(a) * r, 0.27, f.z + Math.sin(a) * r), dir: V(Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3) });
    }
    for (let i = 0; i < 10; i++) {
      const a = alea() * Math.PI * 2;
      const r = 0.8 + alea() * 1.7;
      departs.push({ p: V(Math.cos(a) * r, 0.27, Z + Math.sin(a) * r), dir: V(alea() - 0.5, 0.15, alea() - 0.5) });
    }
    const dansZone = (p) => {
      if (p.y < 0.26 || Math.hypot(p.x, p.z - Z) > 2.65) return false;
      // Les hyphes restent collées à la surface des formes (ou au lit) : ni dedans, ni dans le vide.
      let proche = Infinity;
      for (const f of formes) {
        const y = p.y - 0.25;
        if (y > f.h + 0.1) continue;
        const d = Math.hypot(p.x - f.x, p.z - f.z) - rayonA(f, Math.max(0, y));
        if (d < -0.02) return false;
        proche = Math.min(proche, d);
      }
      return p.y < 0.45 || proche < 0.22;
    };
    const branches = croissance(alea, departs, { pas: 0.08, etapes: [22, 46], ramif: 0.09, rayon: 0.026, poidsBiais: 0.5, limite: dansZone });
    const matHyphes = materiauImpulsions('#c9a86a', '#7ff3ff');
    const hyphes = new THREE.Mesh(tubes(branches, { distance: true }), matHyphes);
    g.add(sansOmbre(hyphes));
    return {
      groupe: g,
      collisions: [{ x: 0, z: Z, r: 2.8 }],
      animer(t) {
        matHyphes.uniforms.uTemps.value = t;
      },
    };
  },

  // Pavillon imprimé en 3D, couche par couche, en régolithe lunaire : portes en arc et voûte ajourée.
  regolithe({ mat, alea, mobile }) {
    const g = new THREE.Group();
    const Z = -2.7;
    const R = 3.0;
    const H = 3.3;
    const dh = mobile ? 0.11 : 0.075;
    const echantillons = 160;
    const portes = Array.from({ length: 5 }, (_, k) => Math.PI / 2 + (k * Math.PI * 2) / 5);
    const ecart = (a, b) => Math.abs(((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const ouvert = (theta, h) => {
      if (h < 2.0) {
        const demi = 0.3 * Math.sqrt(1 - (h / 2.0) ** 2) + 0.02;
        if (portes.some((p) => ecart(theta, p) < demi)) return true;
      }
      if (h > 2.25 && h < 2.95) {
        const v = ((h - 2.25) / 0.7) * 2;
        const u = (theta / (Math.PI * 2)) * 22 + Math.floor(v) * 0.5;
        if (Math.abs((u % 1) - 0.5) + Math.abs((v % 1) - 0.5) * 0.9 < 0.3) return true;
      }
      return false;
    };
    const couches = [];
    for (let h = 0.04; h < H - 0.22; h += dh) {
      const r = R * (1 - (h / H) ** 2.2) ** 0.5 + (alea() - 0.5) * 0.012;
      const plein = Array.from({ length: echantillons }, (_, i) => !ouvert((i / echantillons) * Math.PI * 2, h));
      // Séquences pleines consécutives (en tenant compte du bouclage).
      const debut = plein.findIndex((p) => !p);
      if (debut < 0) {
        couches.push(new THREE.TorusGeometry(r, dh * 0.56, 5, 96).rotateX(-Math.PI / 2).translate(0, h, 0));
        continue;
      }
      let i = 0;
      while (i < echantillons) {
        const k = (debut + i) % echantillons;
        if (!plein[k]) {
          i += 1;
          continue;
        }
        let n = 0;
        while (n < echantillons && plein[(k + n) % echantillons]) n += 1;
        const theta0 = (k / echantillons) * Math.PI * 2;
        const arc = (n / echantillons) * Math.PI * 2;
        const seg = new THREE.TorusGeometry(r, dh * 0.56, 5, Math.max(2, Math.round(n / 2)), arc);
        seg.rotateX(-Math.PI / 2);
        seg.rotateY(-(theta0 + arc));
        seg.translate(0, h, 0);
        couches.push(seg);
        i += n;
      }
    }
    // Bourrelet de l'oculus au sommet.
    const rh = R * (1 - ((H - 0.22) / H) ** 2.2) ** 0.5;
    couches.push(new THREE.TorusGeometry(rh, 0.07, 8, 48).rotateX(-Math.PI / 2).translate(0, H - 0.2, 0));
    const pavillon = new THREE.Mesh(mergeGeometries(couches), mat('#a59f92', { rugosite: 0.95 }));
    pavillon.position.z = Z;
    g.add(pavillon);
    const sol = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.7, 0.06, 48), mat('#8c8578', { rugosite: 1 }));
    sol.position.set(0, 0.03, Z);
    sol.receiveShadow = true;
    g.add(sansOmbre(sol));
    // Fragments de régolithe éparpillés.
    for (let i = 0; i < 12; i++) {
      const a = alea() * Math.PI * 2;
      const r = 3.2 + alea() * 0.9;
      const caillou = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08 + alea() * 0.12, 0), mat('#7d776b', { rugosite: 1 }));
      caillou.position.set(Math.cos(a) * r, 0.06, Z + Math.sin(a) * r);
      caillou.rotation.set(alea() * 3, alea() * 3, 0);
      g.add(caillou);
    }
    return { groupe: g, collisions: [{ x: 0, z: Z, r: 3.1 }] };
  },

  // Récif de céramique poreuse : colonnes ajourées, coraux, poissons et bulles.
  recif({ mat, alea, mobile }) {
    const g = new THREE.Group();
    const Z = -2.4;
    const bassin = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.1, 0.5, 48, 1, true), mat('#d8d2c4', { rugosite: 0.8, double: true }));
    bassin.position.set(0, 0.25, Z);
    g.add(bassin);
    const rebord = new THREE.Mesh(new THREE.TorusGeometry(3.0, 0.08, 8, 64), mat('#e9e3d6', { rugosite: 0.6 }));
    rebord.rotation.x = Math.PI / 2;
    rebord.position.set(0, 0.5, Z);
    g.add(rebord);
    const sable = new THREE.Mesh(new THREE.CircleGeometry(3.0, 48), mat('#d9c9a3', { rugosite: 1 }));
    sable.rotation.x = -Math.PI / 2;
    sable.position.set(0, 0.06, Z);
    g.add(sansOmbre(sable));
    const eau = new THREE.Mesh(
      new THREE.CircleGeometry(2.98, 48),
      courber(new THREE.MeshStandardMaterial({ color: '#1f86a8', transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.2, depthWrite: false })),
    );
    eau.rotation.x = -Math.PI / 2;
    eau.position.set(0, 0.42, Z);
    g.add(sansOmbre(eau));

    // Céramique ajourée : les pores sont de vrais trous (carte alpha), on voit à travers.
    const pores = textureCanvas(
      256,
      256,
      (ctx, l, h) => {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, l, h);
        ctx.fillStyle = '#000';
        for (let i = 0; i < 70; i++) {
          ctx.beginPath();
          ctx.ellipse(alea() * l, alea() * h, 4 + alea() * 11, 4 + alea() * 9, alea() * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      { repeter: true, srgb: false },
    );
    pores.repeat.set(3, 2);
    const ceramique = courber(new THREE.MeshStandardMaterial({ color: '#eee6d8', roughness: 0.6, alphaMap: pores, alphaTest: 0.5, side: THREE.DoubleSide }));
    const colonnes = [
      { x: -1.1, z: Z + 0.2, h: 2.4, r: 0.55 },
      { x: 0.9, z: Z - 0.4, h: 3.0, r: 0.6 },
      { x: 0.0, z: Z + 1.1, h: 1.5, r: 0.45 },
      { x: -0.3, z: Z - 1.4, h: 2.0, r: 0.5 },
    ];
    for (const [i, col] of colonnes.entries()) {
      const profil = [];
      for (let k = 0; k <= 24; k++) {
        const y = (k / 24) * col.h;
        profil.push(new THREE.Vector2(col.r * (0.55 + 0.4 * Math.sin((y / col.h) * Math.PI * 1.5 + i) ** 2), y));
      }
      const colonne = new THREE.Mesh(new THREE.LatheGeometry(profil, mobile ? 28 : 48), ceramique);
      colonne.position.set(col.x, 0.06, col.z);
      g.add(colonne);
    }
    // Coraux branchus, une teinte par massif.
    const teintes = ['#ff7a59', '#ff4f9a', '#b46cff', '#ffd23f'];
    teintes.forEach((teinte, k) => {
      const departs = Array.from({ length: mobile ? 3 : 5 }, () => {
        const col = colonnes[Math.floor(alea() * colonnes.length)];
        const surColonne = alea() < 0.5;
        const a = alea() * Math.PI * 2;
        return surColonne
          ? { p: V(col.x + Math.cos(a) * col.r * 0.5, 0.06 + col.h, col.z + Math.sin(a) * col.r * 0.5), dir: V(Math.cos(a), 1.2, Math.sin(a)) }
          : { p: V(Math.cos(a) * (1.4 + alea()), 0.08, Z + Math.sin(a) * (1.4 + alea())), dir: V(0, 1, 0) };
      });
      const branches = croissance(alea, departs, { pas: 0.07, etapes: [8, 14], ramif: 0.25, profondeur: 3, rayon: 0.045, poidsBiais: 0.6 });
      if (branches.length) g.add(new THREE.Mesh(tubes(branches, { radial: 6 }), mat(teinte, { rugosite: 0.7, emissif: teinte, intensite: 0.08 * k })));
    });
    // Coraux cerveaux : sillons sinueux sur une sphère.
    const geoCerveau = new THREE.IcosahedronGeometry(1, mobile ? 4 : 5);
    const pc = geoCerveau.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pc.count; i++) {
      v.fromBufferAttribute(pc, i);
      const sillon = Math.sin(v.x * 13 + Math.sin(v.z * 9) * 2.2) * Math.sin(v.y * 11 + v.z * 4);
      v.multiplyScalar(1 + 0.05 * Math.sign(sillon) * Math.abs(sillon) ** 0.4);
      v.y = Math.max(v.y, -0.2);
      pc.setXYZ(i, v.x, v.y, v.z);
    }
    geoCerveau.computeVertexNormals();
    for (const [x, z, s] of [
      [1.9, Z + 0.9, 0.38],
      [-1.9, Z - 0.8, 0.3],
      [1.4, Z - 1.6, 0.26],
    ]) {
      const cerveau = new THREE.Mesh(geoCerveau, mat('#c7d36a', { rugosite: 0.75 }));
      cerveau.scale.setScalar(s);
      cerveau.position.set(x, 0.06 + s * 0.2, z);
      g.add(cerveau);
    }
    // Gorgones en éventail (maillage ajouré).
    const reseau = textureCanvas(
      256,
      256,
      (ctx, l, h) => {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, l, h);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3;
        for (let k = 0; k < 15; k++) {
          const a = Math.PI * (0.1 + (k / 14) * 0.8);
          ctx.beginPath();
          ctx.moveTo(l / 2, h);
          ctx.quadraticCurveTo(l / 2 + Math.cos(a) * l * 0.3, h - Math.sin(a) * h * 0.5, l / 2 + Math.cos(a) * l * 0.48, h - Math.sin(a) * h * 0.95);
          ctx.stroke();
        }
        ctx.lineWidth = 1.5;
        for (let r = 30; r < h; r += 16) {
          ctx.beginPath();
          ctx.arc(l / 2, h, r, Math.PI * 1.08, Math.PI * 1.92);
          ctx.stroke();
        }
      },
      { srgb: false },
    );
    for (const [x, z, ry] of [
      [-2.1, Z + 0.6, 0.6],
      [2.2, Z - 0.2, -0.5],
    ]) {
      const gorgone = new THREE.Mesh(
        new THREE.PlaneGeometry(1.3, 1.5),
        courber(new THREE.MeshStandardMaterial({ color: '#9b4dff', alphaMap: reseau, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 })),
      );
      gorgone.position.set(x, 0.8, z);
      gorgone.rotation.y = ry;
      g.add(gorgone);
    }
    // Poissons et bulles : la vie revenue sur le récif.
    const geoPoisson = mergeGeometries([
      new THREE.SphereGeometry(1, 10, 6).scale(0.05, 0.08, 0.16),
      new THREE.ConeGeometry(0.07, 0.1, 4).rotateX(-Math.PI / 2).scale(0.3, 1, 1).translate(0, 0, -0.19),
    ]);
    const nbPoissons = mobile ? 10 : 22;
    const poissons = new THREE.InstancedMesh(geoPoisson, mat('#ffffff', { rugosite: 0.4 }), nbPoissons);
    const bancs = Array.from({ length: nbPoissons }, (_, i) => ({ r: 1.5 + alea() * 1.3, h: 0.9 + alea() * 1.8, v: (0.35 + alea() * 0.3) * (i % 3 === 0 ? -1 : 1), ph: alea() * 6.28 }));
    const couleurs = ['#ffd23f', '#3fa7ff', '#ff7a33', '#f4f4f4'];
    bancs.forEach((_, i) => poissons.setColorAt(i, new THREE.Color(couleurs[i % couleurs.length])));
    g.add(sansOmbre(poissons));
    const nbBulles = mobile ? 12 : 26;
    const bulles = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 10, 6),
      courber(new THREE.MeshStandardMaterial({ color: '#e8fbff', transparent: true, opacity: 0.45, roughness: 0.05 })),
      nbBulles,
    );
    const infosBulles = Array.from({ length: nbBulles }, () => ({ x: (alea() - 0.5) * 3.6, z: Z + (alea() - 0.5) * 3.6, v: 0.25 + alea() * 0.35, ph: alea() * 4, s: 0.02 + alea() * 0.04 }));
    g.add(sansOmbre(bulles));
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const placer = (t) => {
      bancs.forEach((b, i) => {
        const a = b.ph + t * b.v;
        const x = Math.cos(a) * b.r;
        const z = Z + Math.sin(a) * b.r;
        const y = b.h + Math.sin(t * 1.3 + b.ph) * 0.12;
        q.setFromAxisAngle(V(0, 1, 0), -a + (b.v > 0 ? 0 : Math.PI));
        m.compose(V(x, y, z), q, V(1, 1, 1));
        poissons.setMatrixAt(i, m);
      });
      poissons.instanceMatrix.needsUpdate = true;
      infosBulles.forEach((b, i) => {
        const y = ((t * b.v + b.ph) % 3.4) + 0.1;
        m.compose(V(b.x + Math.sin(t * 2 + b.ph) * 0.05, y, b.z), q.identity(), V(b.s, b.s, b.s));
        bulles.setMatrixAt(i, m);
      });
      bulles.instanceMatrix.needsUpdate = true;
    };
    placer(0);
    return { groupe: g, collisions: [{ x: 0, z: Z, r: 3.15 }], animer: placer };
  },

  // L'Oubli : une silhouette de lumière qui ne se forme que si on la regarde, et se disperse sinon.
  oubli({ mat, alea, mobile }) {
    const g = new THREE.Group();
    const Z = -2.0;
    const socle = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.5, 0.3, 48), mat('#1b1a22', { rugosite: 0.4, metal: 0.3 }));
    socle.position.set(0, 0.15, Z);
    g.add(socle);
    const anneau = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.03, 6, 64),
      courber(new THREE.MeshBasicMaterial({ color: '#ffe3b0', transparent: true, opacity: 0.4, toneMapped: false })),
    );
    anneau.rotation.x = Math.PI / 2;
    anneau.position.set(0, 0.31, Z);
    g.add(sansOmbre(anneau));

    // Silhouette (≈ 3 m) : capsules du corps ; le bras droit se tend vers le visiteur.
    const E = 1.65;
    const parties = [
      [V(0, 1.66, 0), V(0, 1.66, 0), 0.11, 1, 1.15],
      [V(0, 1.5, 0), V(0, 1.58, 0), 0.05, 1, 1],
      [V(0, 1.02, 0), V(0, 1.4, 0), 0.16, 1.3, 0.72],
      [V(0, 0.9, 0), V(0, 1.0, 0), 0.15, 1.15, 0.8],
      [V(-0.21, 1.4, 0), V(-0.3, 1.12, -0.02), 0.05, 1, 1],
      [V(-0.3, 1.12, -0.02), V(-0.34, 0.86, 0.04), 0.045, 1, 1],
      [V(0.21, 1.4, 0), V(0.28, 1.18, 0.12), 0.05, 1, 1],
      [V(0.28, 1.18, 0.12), V(0.33, 1.3, 0.46), 0.045, 1, 1],
      [V(-0.09, 0.9, 0), V(-0.1, 0.5, 0.02), 0.07, 1, 1],
      [V(-0.1, 0.5, 0.02), V(-0.1, 0.08, 0), 0.055, 1, 1],
      [V(0.09, 0.9, 0), V(0.11, 0.5, -0.03), 0.07, 1, 1],
      [V(0.11, 0.5, -0.03), V(0.12, 0.08, -0.06), 0.055, 1, 1],
      [V(-0.1, 0.03, 0), V(-0.1, 0.03, 0.13), 0.04, 1, 1],
      [V(0.12, 0.03, -0.06), V(0.12, 0.03, 0.07), 0.04, 1, 1],
    ];
    const poids = parties.map(([a, b, r]) => (a.distanceTo(b) + r * 2) * r);
    const total = poids.reduce((s, p) => s + p, 0);
    const N = mobile ? 3500 : 9000;
    const positions = new Float32Array(N * 3);
    const dispersions = new Float32Array(N * 3);
    const phases = new Float32Array(N);
    const dir = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      let choix = alea() * total;
      let k = 0;
      while (choix > poids[k] && k < parties.length - 1) choix -= poids[k++];
      const [a, b, r, sx, sz] = parties[k];
      dir.set(alea() * 2 - 1, alea() * 2 - 1, alea() * 2 - 1).normalize();
      const p = a.clone().lerp(b, alea()).add(V(dir.x * r * sx, dir.y * r, dir.z * r * sz));
      positions.set([p.x * E, 0.3 + p.y * E, Z + p.z * E], i * 3);
      dir.set(alea() * 2 - 1, alea() * 1.2 + 0.4, alea() * 2 - 1)
        .normalize()
        .multiplyScalar(1.2 + alea() * 3.5);
      dispersions.set([dir.x, dir.y, dir.z], i * 3);
      phases[i] = alea() * 6.28;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aDisp', new THREE.BufferAttribute(dispersions, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    const uniforms = { uCohesion: { value: 0 }, uTemps: { value: 0 }, uEchelle: { value: 600 } };
    const points = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          attribute vec3 aDisp;
          attribute float aPhase;
          uniform float uCohesion;
          uniform float uTemps;
          uniform float uEchelle;
          varying float vAlpha;
          void main() {
            float perte = pow(1.0 - uCohesion, 1.4);
            vec3 p = position + aDisp * perte
              + vec3(sin(uTemps * 0.6 + aPhase), cos(uTemps * 0.5 + aPhase * 1.3), sin(uTemps * 0.7 + aPhase * 0.7)) * (0.015 + 0.25 * perte);
            vec4 monde = modelMatrix * vec4(p, 1.0);
            vec2 ecart = monde.xz - cameraPosition.xz;
            monde.y -= dot(ecart, ecart) * ${COURBURE.toFixed(5)};
            vec4 mv = viewMatrix * monde;
            float dist = max(-mv.z, 0.01);
            gl_PointSize = clamp(0.035 * uEchelle / dist, 1.0, 6.0);
            vAlpha = mix(0.25, 0.85, uCohesion) * (0.65 + 0.35 * sin(uTemps * 2.0 + aPhase * 5.0));
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vAlpha;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            if (d > 0.5) discard;
            gl_FragColor = vec4(mix(vec3(1.0, 0.86, 0.5), vec3(0.78, 0.5, 0.16), d * 2.0), vAlpha * (1.0 - d * 1.4));
            #include <colorspace_fragment>
          }
        `,
      }),
    );
    points.frustumCulled = false;
    g.add(sansOmbre(points));
    const centre = new THREE.Vector3();
    const avant = new THREE.Vector3();
    const versFigure = new THREE.Vector3();
    let cohesion = 0;
    return {
      groupe: g,
      collisions: [{ x: 0, z: Z, r: 1.6 }],
      animer(t, ctx) {
        uniforms.uTemps.value = t;
        if (ctx?.echelle) uniforms.uEchelle.value = ctx.echelle;
        let cible = 1;
        if (ctx?.camera && !ctx.reduit) {
          socle.getWorldPosition(centre);
          centre.y += 1.6;
          ctx.camera.getWorldDirection(avant);
          versFigure.subVectors(centre, ctx.camera.position);
          const d = versFigure.length();
          cible = d < 34 && avant.dot(versFigure.normalize()) > 0.85 ? 1 : 0;
          const dt = ctx.dt ?? 0.016;
          cohesion += (cible - cohesion) * Math.min(1, dt * (cible ? 0.7 : 0.35));
        } else cohesion = 1;
        uniforms.uCohesion.value = cohesion;
        anneau.material.opacity = 0.15 + cohesion * 0.6;
      },
    };
  },

  // Repli : nœud de bronze poli sur un socle.
  abstraite({ mat }) {
    const g = new THREE.Group();
    const socle = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 1.2), mat('#f1ece4', { rugosite: 0.3 }));
    socle.position.set(0, 0.55, -1.2);
    g.add(socle);
    const noeud = new THREE.Mesh(new THREE.TorusKnotGeometry(0.55, 0.17, 220, 24), mat('#b0793e', { rugosite: 0.28, metal: 0.85 }));
    noeud.position.set(0, 2.0, -1.2);
    g.add(noeud);
    return {
      groupe: g,
      collisions: [{ x: 0, z: -1.2, r: 0.9 }],
      animer(t) {
        noeud.rotation.y = t * 0.3;
      },
    };
  },
};

export function creerSculpture(oeuvre, mat, { mobile = false } = {}) {
  const alea = aleatoire(graineDe(oeuvre.id));
  const construire = SCULPTURES[sculptureDe(oeuvre)] ?? SCULPTURES.abstraite;
  return construire({ oeuvre, mat, alea, mobile });
}
