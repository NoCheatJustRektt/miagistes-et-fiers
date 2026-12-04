// Scènes génératives : une composition animée par œuvre, dessinée au canvas 2D.
// Ce sont des évocations originales (paysages, silhouettes, motifs) : aucune image protégée n'est
// reproduite. Les présentoirs les mettent en scène selon leur médium (toile, mur, tirage, écran…).
// Signature : dessiner(ctx, W, H, t, u) ; t = temps (s), u = progression de l'activation (0 à 1)
// pour les scènes qui la gèrent elles-mêmes (gere: true). Client uniquement (canvas).
import { hacherTexte } from './evocations';

export function alea(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

// --- Outils de dessin ---
const TAU = Math.PI * 2;
function degrade(ctx, W, H, arrets, horizontal = false) {
  const g = horizontal ? ctx.createLinearGradient(0, 0, W, 0) : ctx.createLinearGradient(0, 0, 0, H);
  arrets.forEach((c, i) => g.addColorStop(i / (arrets.length - 1), c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}
function crete(ctx, W, H, y0, amp, couleur, graine, { freq = 1, bas = H } = {}) {
  const r = alea(graine);
  const ondes = Array.from({ length: 5 }, (_, k) => [(1 + r() * 3) * freq * (k + 1), r() * TAU, 1 / (k + 1.3)]);
  ctx.fillStyle = couleur;
  ctx.beginPath();
  ctx.moveTo(0, bas);
  for (let x = 0; x <= W; x += 4) {
    const v = ondes.reduce((s, [f, ph, a]) => s + Math.sin((x / W) * f * TAU + ph) * a, 0);
    ctx.lineTo(x, y0 - v * amp);
  }
  ctx.lineTo(W, bas);
  ctx.fill();
}
function disque(ctx, x, y, r, couleur, halo = 0) {
  if (halo) {
    const g = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * (1 + halo));
    g.addColorStop(0, couleur);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * (1 + halo), 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = couleur;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}
// Silhouette humaine simple, debout (h = hauteur en pixels) ; pas = phase de marche.
function personnage(ctx, x, y, h, couleur, { pas = 0, bras = 0, robe = false } = {}) {
  ctx.fillStyle = couleur;
  ctx.strokeStyle = couleur;
  ctx.lineCap = 'round';
  const e = h / 8;
  disque(ctx, x, y - h + e * 0.9, e * 0.85, couleur);
  ctx.lineWidth = e * 1.1;
  ctx.beginPath();
  ctx.moveTo(x, y - h + e * 2);
  ctx.lineTo(x, y - h * 0.45);
  ctx.stroke();
  if (robe) {
    ctx.beginPath();
    ctx.moveTo(x - e * 0.5, y - h * 0.7);
    ctx.lineTo(x + e * 0.5, y - h * 0.7);
    ctx.lineTo(x + e * 1.6, y - h * 0.12);
    ctx.lineTo(x - e * 1.6, y - h * 0.12);
    ctx.fill();
  }
  ctx.lineWidth = e * 0.7;
  const s = Math.sin(pas) * e * 1.4;
  ctx.beginPath();
  ctx.moveTo(x, y - h * 0.45);
  ctx.lineTo(x + s, y);
  ctx.moveTo(x, y - h * 0.45);
  ctx.lineTo(x - s, y);
  ctx.moveTo(x, y - h + e * 2.4);
  ctx.lineTo(x - e * 1.3 - s * 0.5, y - h * 0.5 - bras * e * 3);
  ctx.moveTo(x, y - h + e * 2.4);
  ctx.lineTo(x + e * 1.3 + s * 0.5, y - h * 0.5 - bras * e * 3);
  ctx.stroke();
}
function etoiles(ctx, W, H, graine, n, t = 0, couleur = '#fff') {
  const r = alea(graine);
  ctx.fillStyle = couleur;
  for (let i = 0; i < n; i++) {
    const x = r() * W;
    const y = r() * H;
    ctx.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(t * (0.5 + r()) + i));
    ctx.fillRect(x, y, r() < 0.1 ? 2 : 1, r() < 0.1 ? 2 : 1);
  }
  ctx.globalAlpha = 1;
}
function pluie(ctx, W, H, graine, n, t, couleur, angle = 0.15, vitesse = 1) {
  const r = alea(graine);
  ctx.strokeStyle = couleur;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const x = r() * W;
    const y = (r() * H + t * H * vitesse * (0.8 + r() * 0.4)) % H;
    ctx.moveTo(x, y);
    ctx.lineTo(x - angle * 14, y + 14);
  }
  ctx.stroke();
}
function flocons(ctx, W, H, graine, n, t, couleur = '#fff', vitesse = 0.08) {
  const r = alea(graine);
  ctx.fillStyle = couleur;
  for (let i = 0; i < n; i++) {
    const x = (r() * W + Math.sin(t + i) * 8) % W;
    const y = (r() * H + t * H * vitesse * (0.5 + r())) % H;
    ctx.globalAlpha = 0.5 + r() * 0.5;
    ctx.beginPath();
    ctx.arc(x, y, 1 + r() * 2, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function vagues(ctx, W, H, y0, couleur, t, amp = 6, freq = 3, phase = 0) {
  ctx.fillStyle = couleur;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 6) ctx.lineTo(x, y0 + Math.sin((x / W) * freq * TAU + t * 1.4 + phase) * amp + Math.sin((x / W) * freq * 2.3 * TAU - t + phase) * amp * 0.4);
  ctx.lineTo(W, H);
  ctx.fill();
}
function arbreRond(ctx, x, y, h, tronc, feuillage) {
  ctx.fillStyle = tronc;
  ctx.fillRect(x - h * 0.04, y - h * 0.5, h * 0.08, h * 0.5);
  ctx.fillStyle = feuillage;
  for (const [dx, dy, s] of [
    [0, -0.7, 0.32],
    [-0.18, -0.55, 0.24],
    [0.18, -0.55, 0.25],
    [0, -0.9, 0.2],
  ]) {
    ctx.beginPath();
    ctx.arc(x + dx * h, y + dy * h, s * h, 0, TAU);
    ctx.fill();
  }
}
function texte(ctx, chaine, x, y, taille, couleur, { poids = 800, police = 'system-ui, sans-serif', align = 'left', base = 'alphabetic' } = {}) {
  ctx.font = `${poids} ${taille}px ${police}`;
  ctx.fillStyle = couleur;
  ctx.textAlign = align;
  ctx.textBaseline = base;
  ctx.fillText(chaine, x, y);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}
// Visage stylisé (ovale, yeux, nez, bouche) en aplats : couleurs [peau, ombre, trait].
function visage(ctx, cx, cy, s, [peau, ombre, trait], { regard = 0 } = {}) {
  ctx.fillStyle = peau;
  ctx.beginPath();
  ctx.ellipse(cx, cy, s * 0.72, s, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = ombre;
  ctx.beginPath();
  ctx.ellipse(cx + s * 0.25, cy, s * 0.47, s * 0.98, 0, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  ctx.fillStyle = trait;
  for (const dx of [-0.28, 0.28]) {
    ctx.beginPath();
    ctx.ellipse(cx + dx * s, cy - s * 0.12, s * 0.13, s * 0.06, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(cx + dx * s + regard * s * 0.05, cy - s * 0.12, s * 0.03, 0, TAU);
    ctx.fill();
    ctx.fillStyle = trait;
  }
  ctx.strokeStyle = trait;
  ctx.lineWidth = Math.max(1.5, s * 0.03);
  ctx.beginPath();
  ctx.moveTo(cx, cy - s * 0.05);
  ctx.lineTo(cx + s * 0.06, cy + s * 0.25);
  ctx.lineTo(cx - s * 0.04, cy + s * 0.28);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx, cy + s * 0.52, s * 0.2, s * 0.06, 0, 0, TAU);
  ctx.fill();
}
function grain(ctx, W, H, graine, force = 0.08) {
  const r = alea(graine);
  for (let i = 0; i < (W * H) / 60; i++) {
    ctx.fillStyle = r() < 0.5 ? `rgba(0,0,0,${r() * force})` : `rgba(255,255,255,${r() * force})`;
    ctx.fillRect(r() * W, r() * H, 1.5, 1.5);
  }
}
// Points de trame (halftone) sur toute l'image.
function trame(ctx, W, H, couleur, pas = 8, taille = 0.35) {
  ctx.fillStyle = couleur;
  for (let y = 0; y < H; y += pas)
    for (let x = (y / pas) % 2 ? pas / 2 : 0; x < W; x += pas) {
      ctx.beginPath();
      ctx.arc(x, y, pas * taille, 0, TAU);
      ctx.fill();
    }
}
const lisse = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

// --- Scènes, par identifiant d'œuvre ---
let toileBin = null;
const SCENES = {
  // Littérature
  'trois-corps'(ctx, W, H, t) {
    degrade(ctx, W, H, ['#05030c', '#1a0b25', '#6a1f1a']);
    etoiles(ctx, W, H * 0.7, 3, 220, t);
    // Trois soleils sur des orbites qui ne se répètent jamais.
    [
      [1, 0.7, 0],
      [1.37, 0.52, 2],
      [0.81, 1.13, 4],
    ].forEach(([a, b, ph], i) => {
      const x = W * (0.5 + 0.28 * Math.sin(t * 0.21 * a + ph) * Math.cos(t * 0.13 * b));
      const y = H * (0.3 + 0.16 * Math.cos(t * 0.17 * b + ph));
      disque(ctx, x, y, H * (0.035 + i * 0.01), ['#ffe7a8', '#ffb36b', '#fff4e0'][i], 2.5);
    });
    crete(ctx, W, H, H * 0.78, H * 0.05, '#1b0d0d', 11);
    // Antenne parabolique sur la falaise.
    ctx.strokeStyle = '#0b0606';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(W * 0.78, H * 0.75);
    ctx.lineTo(W * 0.78, H * 0.6);
    ctx.stroke();
    ctx.fillStyle = '#0b0606';
    ctx.beginPath();
    ctx.ellipse(W * 0.78, H * 0.56, W * 0.07, H * 0.05, -0.5, 0, Math.PI);
    ctx.fill();
  },
  'la-route'(ctx, W, H, t) {
    degrade(ctx, W, H, ['#5d5a57', '#8b8783', '#3d3a37']);
    crete(ctx, W, H, H * 0.55, H * 0.03, '#4b4845', 5);
    ctx.fillStyle = '#2b2927';
    ctx.beginPath();
    ctx.moveTo(W * 0.48, H * 0.55);
    ctx.lineTo(W * 0.52, H * 0.55);
    ctx.lineTo(W * 0.85, H);
    ctx.lineTo(W * 0.15, H);
    ctx.fill();
    const r = alea(9);
    ctx.strokeStyle = '#1f1d1b';
    for (let i = 0; i < 9; i++) {
      const x = r() * W;
      const h = H * (0.15 + r() * 0.2);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, H * 0.6);
      ctx.lineTo(x, H * 0.6 - h);
      ctx.lineTo(x + h * 0.2, H * 0.6 - h * 1.2);
      ctx.moveTo(x, H * 0.6 - h * 0.6);
      ctx.lineTo(x - h * 0.25, H * 0.6 - h * 0.85);
      ctx.stroke();
    }
    const avance = (t * 0.01) % 0.1;
    personnage(ctx, W * (0.46 + avance), H * 0.82, H * 0.2, '#141312', { pas: t * 3 });
    personnage(ctx, W * (0.5 + avance), H * 0.82, H * 0.13, '#141312', { pas: t * 3 + 1 });
    disque(ctx, W * (0.48 + avance), H * 0.72, 2.5, '#ff9a3c', 4);
    flocons(ctx, W, H, 4, 90, t, '#c9c5c0', 0.04);
  },
  'les-annees'(ctx, W, H, t, u) {
    ctx.fillStyle = '#e9dcc0';
    ctx.fillRect(0, 0, W, H);
    const r = alea(7);
    const annees = ['1941', '1956', '1968', '1981', '1995', '2006'];
    annees.forEach((a, i) => {
      ctx.save();
      ctx.translate(W * (0.13 + (i % 3) * 0.34) + (r() - 0.5) * 30, H * (0.27 + Math.floor(i / 3) * 0.45));
      ctx.rotate((r() - 0.5) * 0.3 + Math.sin(t * 0.3 + i) * 0.01);
      ctx.fillStyle = '#fbf6ea';
      ctx.fillRect(-W * 0.13, -H * 0.18, W * 0.26, H * 0.36);
      const teinte = 30 + i * 18;
      ctx.fillStyle = `hsl(${teinte}, 25%, ${45 + i * 4}%)`;
      ctx.fillRect(-W * 0.115, -H * 0.16, W * 0.23, H * 0.25);
      personnage(ctx, -W * 0.03, H * 0.08, H * 0.18, `hsl(${teinte}, 20%, 22%)`, { robe: i % 2 === 0 });
      personnage(ctx, W * 0.04, H * 0.08, H * 0.15, `hsl(${teinte}, 20%, 28%)`);
      texte(ctx, a, -W * 0.1, H * 0.15, H * 0.05, '#4a3b2a', { poids: 500, police: 'Georgia, serif' });
      ctx.restore();
    });
    void u;
  },
  'arabe-du-futur'(ctx, W, H, t) {
    const bandes = [
      ['#f5d76e', '#c9a43a'],
      ['#f2a7a7', '#c46a6a'],
      ['#9cc3e6', '#4d7fae'],
    ];
    bandes.forEach(([fond, trait], i) => {
      const x0 = (i * W) / 3;
      ctx.fillStyle = fond;
      ctx.fillRect(x0, 0, W / 3, H);
      ctx.fillStyle = trait;
      if (i === 0) {
        crete(ctx, W, H, H * 0.75, H * 0.03, trait, 2);
        ctx.fillRect(x0 + W * 0.12, H * 0.45, 6, H * 0.3);
        for (let k = 0; k < 5; k++) {
          ctx.beginPath();
          ctx.ellipse(x0 + W * 0.12 + 3, H * 0.45, W * 0.04, 6, (k / 5) * Math.PI, 0, TAU);
          ctx.fill();
        }
      } else if (i === 1) {
        ctx.fillRect(x0 + W * 0.05, H * 0.5, W * 0.23, H * 0.5);
        ctx.fillRect(x0 + W * 0.2, H * 0.25, W * 0.025, H * 0.3);
        disque(ctx, x0 + W * 0.212, H * 0.25, W * 0.02, trait);
      } else {
        ctx.fillRect(x0 + W * 0.16, H * 0.3, W * 0.04, H * 0.5);
        ctx.fillStyle = '#fff';
        ctx.fillRect(x0 + W * 0.16, H * 0.4, W * 0.04, H * 0.06);
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0, 0, W / 3, H);
        ctx.clip();
        pluie(ctx, W, H, 8, 120, t, 'rgba(40,70,110,0.5)', 0.3);
        ctx.restore();
      }
      ctx.strokeStyle = '#222';
      ctx.lineWidth = 3;
      ctx.strokeRect(x0 + 4, 4, W / 3 - 8, H - 8);
    });
    // Le petit garçon blond traverse les trois pays.
    const x = ((t * 0.04) % 1) * W;
    personnage(ctx, x, H * 0.88, H * 0.22, '#222', { pas: t * 4 });
    disque(ctx, x, H * 0.88 - H * 0.22 + H * 0.025, H * 0.03, '#f7e27a');
  },
  hades(ctx, W, H, t) {
    degrade(ctx, W, H, ['#14040a', '#3c0a1c', '#7a1414']);
    for (let i = 0; i < 6; i++) {
      const x = W * (0.08 + i * 0.17);
      ctx.fillStyle = '#2a0c14';
      ctx.fillRect(x, H * (0.25 + (i % 2) * 0.1), W * 0.06, H);
      ctx.fillRect(x - 6, H * (0.25 + (i % 2) * 0.1), W * 0.06 + 12, 10);
    }
    const r = alea(4);
    for (let i = 0; i < 60; i++) {
      const x = r() * W;
      const y = H - ((t * 60 * (0.5 + r()) + r() * H) % H);
      disque(ctx, x, y, 1.5 + r() * 2, r() < 0.5 ? '#ff6a2b' : '#ffd166', 1.5);
    }
    ctx.fillStyle = '#c91f3a';
    ctx.fillRect(0, H * 0.88, W, H * 0.12);
    const x = W * (0.2 + ((t * 0.15) % 1) * 0.6);
    personnage(ctx, x, H * 0.86, H * 0.26, '#0e0507', { pas: t * 8, bras: 0.6 });
    ctx.strokeStyle = '#6fd36f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, H * 0.86 - H * 0.26 + H * 0.03, H * 0.04, Math.PI, TAU);
    ctx.stroke();
  },
  'the-hill-we-climb'(ctx, W, H, t) {
    degrade(ctx, W, H, ['#2b3a6b', '#e98a5b', '#ffd59a']);
    disque(ctx, W * 0.5, H * 0.62, H * 0.12, '#fff1c9', 3);
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#fff6d8';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI + Math.sin(t * 0.2) * 0.05;
      ctx.beginPath();
      ctx.moveTo(W * 0.5, H * 0.62);
      ctx.lineTo(W * 0.5 + Math.cos(Math.PI + a) * W, H * 0.62 + Math.sin(Math.PI + a) * W);
      ctx.lineTo(W * 0.5 + Math.cos(Math.PI + a + 0.08) * W, H * 0.62 + Math.sin(Math.PI + a + 0.08) * W);
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#3b2a3f';
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.quadraticCurveTo(W * 0.5, H * 0.45, W, H);
    ctx.fill();
    personnage(ctx, W * 0.5, H * 0.72, H * 0.17, '#1a1020', { robe: true, bras: 0.3 + 0.1 * Math.sin(t) });
  },
  'mille-mains'(ctx, W, H, t) {
    ctx.fillStyle = '#f6efe0';
    ctx.fillRect(0, 0, W, H);
    const r = alea(12);
    const encres = ['#1d3557', '#9d0208', '#2a9d8f', '#6a4c93', '#3a3a3a', '#e76f51'];
    ctx.save();
    ctx.translate(W / 2, H / 2);
    for (let i = 0; i < 160; i++) {
      const a = i * 0.21 + t * 0.05;
      const d = 8 + i * 1.6;
      ctx.save();
      ctx.rotate(a);
      ctx.strokeStyle = encres[i % encres.length];
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(d, 0);
      for (let k = 0; k < 6; k++) ctx.lineTo(d + k * 5, Math.sin(k * 2 + r() * 6) * 2.5);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    texte(ctx, 'chapitre ' + (1 + (Math.floor(t * 0.5) % 300)), W * 0.04, H * 0.92, H * 0.05, '#333', { poids: 500, police: 'Georgia, serif' });
  },
  'atlas-des-voix'(ctx, W, H, t) {
    degrade(ctx, W, H, ['#0d1b2a', '#1b263b']);
    const r = alea(21);
    ctx.fillStyle = '#2f4a63';
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.ellipse(W * (0.12 + r() * 0.76), H * (0.25 + r() * 0.5), W * (0.05 + r() * 0.1), H * (0.06 + r() * 0.12), r() * 3, 0, TAU);
      ctx.fill();
    }
    const ecritures = ['ꦲꦤ', 'ᐃᓄ', 'ߒߞߏ', 'ⴰⵎⴰ', 'ᠮᠣᠩ', 'ᏣᎳᎩ', 'ꤊꤢ', 'ᨅᨔ'];
    for (let i = 0; i < 16; i++) {
      const x = W * (0.1 + r() * 0.8);
      const y = H * (0.2 + r() * 0.6);
      const ph = (t * 0.5 + r()) % 1;
      ctx.strokeStyle = `rgba(255, 209, 102, ${1 - ph})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, ph * 30, 0, TAU);
      ctx.stroke();
      disque(ctx, x, y, 3, '#ffd166', 2);
      texte(ctx, ecritures[i % ecritures.length], x + 6, y - 6, 13, 'rgba(240,240,255,0.85)', { poids: 400 });
    }
  },

  // Cinéma
  'persepolis-film'(ctx, W, H, t) {
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, W, H);
    etoiles(ctx, W, H * 0.6, 8, 120, t);
    ctx.strokeStyle = '#f2f2f2';
    ctx.lineWidth = 2;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      for (let a = 0; a < TAU * 2; a += 0.1) {
        const rr = 8 + a * 6;
        ctx.lineTo(W * (0.2 + k * 0.2) + Math.cos(a + t * 0.3) * rr, H * 0.25 + Math.sin(a + t * 0.3) * rr * 0.5);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#f2f2f2';
    const r = alea(5);
    for (let x = 0; x < W; x += W / 18) {
      const h = H * (0.15 + r() * 0.2);
      ctx.fillRect(x, H * 0.85 - h, W / 20, h);
      if (r() < 0.3) {
        ctx.beginPath();
        ctx.arc(x + W / 40, H * 0.85 - h, W / 40, Math.PI, TAU);
        ctx.fill();
      }
    }
    ctx.fillRect(0, H * 0.85, W, H * 0.15);
    // Fillette voilée.
    ctx.fillStyle = '#0a0a0a';
    ctx.beginPath();
    ctx.ellipse(W * 0.5, H * 0.72, W * 0.03, H * 0.06, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(W * 0.47, H * 0.75);
    ctx.lineTo(W * 0.53, H * 0.75);
    ctx.lineTo(W * 0.55, H * 0.92);
    ctx.lineTo(W * 0.45, H * 0.92);
    ctx.fill();
    ctx.fillStyle = '#f2f2f2';
    ctx.beginPath();
    ctx.ellipse(W * 0.5, H * 0.725, W * 0.016, H * 0.03, 0, 0, TAU);
    ctx.fill();
  },
  avatar(ctx, W, H, t) {
    degrade(ctx, W, H, ['#020617', '#06243a', '#0a3b3a']);
    for (let i = 0; i < 3; i++) {
      const x = W * (0.2 + i * 0.3);
      const y = H * (0.18 + Math.sin(t * 0.3 + i) * 0.02);
      ctx.fillStyle = '#0d2a2a';
      ctx.beginPath();
      ctx.ellipse(x, y, W * 0.08, H * 0.05, 0, 0, Math.PI);
      ctx.lineTo(x, y + H * 0.15);
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,230,255,0.35)';
      ctx.beginPath();
      ctx.moveTo(x - 5, y + 4);
      ctx.lineTo(x - 5, y + H * 0.3);
      ctx.stroke();
    }
    const r = alea(13);
    for (let i = 0; i < 7; i++) {
      const x = r() * W;
      ctx.fillStyle = '#041717';
      ctx.fillRect(x, H * 0.3, W * 0.03, H);
      for (let k = 0; k < 18; k++) disque(ctx, x + r() * W * 0.03, H * (0.35 + r() * 0.6), 1.5, `rgba(${80 + r() * 80},255,${200 + r() * 55},${0.5 + 0.5 * Math.sin(t * 2 + k)})`, 1.5);
    }
    for (let i = 0; i < 40; i++) {
      const x = (r() * W + Math.sin(t * 0.5 + i) * 20) % W;
      const y = H - ((t * 12 * (0.3 + r()) + r() * H) % H);
      disque(ctx, x, y, 2, 'rgba(255,255,255,0.9)', 3);
    }
  },
  lemonade(ctx, W, H, t) {
    degrade(ctx, W, H, ['#f7d34a', '#f2b33a', '#d98a26']);
    disque(ctx, W * 0.75, H * 0.3, H * 0.09, '#fff6c2', 2);
    ctx.fillStyle = '#3a2a12';
    ctx.fillRect(W * 0.2, H * 0.3, W * 0.03, H * 0.5);
    ctx.fillStyle = '#4a3a1a';
    for (const [x, y, s] of [
      [0.21, 0.3, 0.16],
      [0.1, 0.38, 0.12],
      [0.33, 0.36, 0.13],
    ]) {
      ctx.beginPath();
      ctx.ellipse(W * x, H * y, W * s, H * 0.09, 0, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(120,120,90,0.6)';
    for (let i = 0; i < 20; i++) {
      const x = W * (0.08 + i * 0.019);
      ctx.beginPath();
      ctx.moveTo(x, H * 0.38);
      ctx.lineTo(x + Math.sin(t + i) * 3, H * (0.48 + (i % 4) * 0.02));
      ctx.stroke();
    }
    vagues(ctx, W, H, H * 0.8, '#b9752a', t, 3, 2);
    for (let i = 0; i < 5; i++) personnage(ctx, W * (0.45 + i * 0.09), H * 0.8, H * 0.24, '#fff8e6', { robe: true });
  },
  'spider-verse'(ctx, W, H, t) {
    degrade(ctx, W, H, ['#160b3a', '#3a0d5c', '#ff2d6f']);
    const r = alea(31);
    const dessinerVille = (dx, couleur) => {
      ctx.fillStyle = couleur;
      for (let x = 0; x < W; x += W / 14) {
        const h = H * (0.3 + r() * 0.4);
        ctx.fillRect(x + dx, H - h, W / 16, h);
      }
    };
    dessinerVille(-4, 'rgba(0,230,255,0.6)');
    dessinerVille(4, 'rgba(255,30,80,0.6)');
    dessinerVille(0, '#0c0718');
    ctx.globalAlpha = 0.25;
    trame(ctx, W, H, '#ff2d6f', 9, 0.3);
    ctx.globalAlpha = 1;
    // Un personnage tombe la tête en bas, en tournant.
    ctx.save();
    ctx.translate(W * 0.5, H * (0.2 + ((t * 0.12) % 0.6)));
    ctx.rotate(Math.PI + Math.sin(t) * 0.4);
    personnage(ctx, 0, 0, H * 0.2, '#e11d48', { bras: 1 });
    ctx.restore();
    texte(ctx, 'FWIP !', W * 0.62, H * 0.2, H * 0.11, '#ffe600', { poids: 900 });
  },
  parasite(ctx, W, H, t) {
    degrade(ctx, W, H, ['#2b3138', '#4a525b']);
    ctx.fillStyle = '#5c8a4a';
    ctx.fillRect(W * 0.45, H * 0.32, W * 0.55, H * 0.06);
    ctx.fillStyle = '#d8dde2';
    ctx.fillRect(W * 0.55, H * 0.12, W * 0.38, H * 0.2);
    ctx.fillStyle = '#9fc9e8';
    ctx.fillRect(W * 0.57, H * 0.15, W * 0.34, H * 0.13);
    // Escaliers qui descendent vers le demi-sous-sol.
    ctx.fillStyle = '#6a6e72';
    for (let i = 0; i < 12; i++) ctx.fillRect(W * (0.45 - i * 0.035), H * (0.38 + i * 0.04), W * 0.04, H * 0.04);
    ctx.fillStyle = '#3a3d40';
    ctx.fillRect(0, H * 0.86, W * 0.3, H * 0.14);
    ctx.fillStyle = '#e2c46b';
    ctx.fillRect(W * 0.05, H * 0.88, W * 0.12, H * 0.08);
    const niveau = H * (0.95 - 0.06 * lisse((t % 20) / 20));
    vagues(ctx, W, H, niveau, 'rgba(70,90,80,0.75)', t, 2, 4);
    pluie(ctx, W, H, 7, 160, t, 'rgba(200,210,220,0.45)', 0.2, 1.6);
  },
  'anatomie-chute'(ctx, W, H, t) {
    degrade(ctx, W, H, ['#a9b9c9', '#e8eef3']);
    crete(ctx, W, H, H * 0.45, H * 0.08, '#c9d4de', 14);
    crete(ctx, W, H, H * 0.62, H * 0.04, '#f4f7fa', 15);
    ctx.fillStyle = '#5a3a26';
    ctx.fillRect(W * 0.55, H * 0.42, W * 0.25, H * 0.22);
    ctx.fillStyle = '#f4f7fa';
    ctx.beginPath();
    ctx.moveTo(W * 0.52, H * 0.44);
    ctx.lineTo(W * 0.675, H * 0.3);
    ctx.lineTo(W * 0.83, H * 0.44);
    ctx.fill();
    ctx.fillStyle = '#2b2b2b';
    for (const x of [0.59, 0.66, 0.73]) ctx.fillRect(W * x, H * 0.48, W * 0.04, H * 0.06);
    ctx.fillStyle = '#7a5a3a';
    ctx.beginPath();
    ctx.ellipse(W * 0.35, H * 0.78, W * 0.035, H * 0.025, 0, 0, TAU);
    ctx.fill();
    disque(ctx, W * 0.38, H * 0.765, H * 0.02, '#7a5a3a');
    flocons(ctx, W, H, 2, 140, t, '#ffffff', 0.05);
  },
  flow(ctx, W, H, t) {
    degrade(ctx, W, H, ['#7fb7c9', '#cfe3e0']);
    crete(ctx, W, H, H * 0.55, H * 0.08, '#6c9a8e', 17);
    // Tête de statue qui émerge des eaux.
    ctx.fillStyle = '#9aa39a';
    ctx.beginPath();
    ctx.ellipse(W * 0.2, H * 0.62, W * 0.06, H * 0.12, 0, Math.PI, TAU);
    ctx.fill();
    vagues(ctx, W, H, H * 0.65, '#3f7f93', t, 5, 3);
    const x = W * 0.55 + Math.sin(t * 0.4) * W * 0.05;
    const y = H * 0.68 + Math.sin(t * 1.4) * 4;
    ctx.fillStyle = '#6b4a2a';
    ctx.beginPath();
    ctx.moveTo(x - W * 0.1, y);
    ctx.lineTo(x + W * 0.1, y);
    ctx.lineTo(x + W * 0.07, y + H * 0.06);
    ctx.lineTo(x - W * 0.07, y + H * 0.06);
    ctx.fill();
    ctx.fillRect(x - 2, y - H * 0.3, 4, H * 0.3);
    ctx.fillStyle = '#f3ede0';
    ctx.beginPath();
    ctx.moveTo(x + 3, y - H * 0.28);
    ctx.lineTo(x + W * 0.09, y - H * 0.04);
    ctx.lineTo(x + 3, y - H * 0.04);
    ctx.fill();
    // Le chat noir à la proue.
    ctx.fillStyle = '#1b1b22';
    ctx.beginPath();
    ctx.ellipse(x - W * 0.06, y - H * 0.03, W * 0.025, H * 0.03, 0, 0, TAU);
    ctx.fill();
    disque(ctx, x - W * 0.07, y - H * 0.075, H * 0.022, '#1b1b22');
    ctx.beginPath();
    ctx.moveTo(x - W * 0.082, y - H * 0.09);
    ctx.lineTo(x - W * 0.078, y - H * 0.12);
    ctx.lineTo(x - W * 0.07, y - H * 0.095);
    ctx.lineTo(x - W * 0.062, y - H * 0.12);
    ctx.lineTo(x - W * 0.058, y - H * 0.09);
    ctx.fill();
    vagues(ctx, W, H, H * 0.75, 'rgba(47,104,122,0.85)', t, 4, 4, 2);
  },
  silence(ctx, W, H, t) {
    ctx.fillStyle = '#07070c';
    ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W / 2, H * 0.4, 10, W / 2, H * 0.4, H * 0.6);
    g.addColorStop(0, 'rgba(255,230,190,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Deux mains qui signent, avec leur traînée de lumière.
    for (const [cote, ph] of [
      [-1, 0],
      [1, 1.7],
    ]) {
      for (let k = 12; k >= 0; k--) {
        const tt = t - k * 0.05;
        const x = W * (0.5 + cote * (0.12 + 0.08 * Math.sin(tt * 1.3 + ph)));
        const y = H * (0.45 + 0.15 * Math.sin(tt * 0.9 + ph * 2));
        ctx.globalAlpha = k === 0 ? 1 : 0.08 * (1 - k / 12);
        ctx.fillStyle = '#ffe6c2';
        ctx.beginPath();
        ctx.ellipse(x, y, W * 0.03, H * 0.06, Math.sin(tt + ph) * 0.6, 0, TAU);
        ctx.fill();
        if (k === 0)
          for (let d = 0; d < 4; d++) {
            ctx.fillRect(x - W * 0.025 + d * W * 0.014, y - H * 0.13 + Math.abs(Math.sin(tt * 2 + d)) * H * 0.04, W * 0.01, H * 0.07);
          }
      }
    }
    ctx.globalAlpha = 1;
  },
  archipel(ctx, W, H, t) {
    const dx = ((t * 20) % (W * 2)) - W * 0.5;
    degrade(ctx, W, H, ['#8fd3ff', '#d7f1ff']);
    vagues(ctx, W, H, H * 0.6, '#2a7fb8', t, 3, 5);
    const styles = [
      (x) => {
        ctx.fillStyle = '#3a8f3a';
        for (let i = 0; i < 8; i++) for (let j = 0; j < 4 - Math.abs(i - 3.5) / 1.5; j++) ctx.fillRect(x + i * 12, H * 0.6 - j * 12 - 12, 12, 12);
      },
      (x) => {
        ctx.fillStyle = 'rgba(214,120,60,0.6)';
        for (let k = 0; k < 5; k++) {
          ctx.beginPath();
          ctx.ellipse(x + 50, H * 0.6, 60 - k * 8, 28 - k * 4, 0, Math.PI, TAU);
          ctx.fill();
        }
      },
      (x) => {
        ctx.fillStyle = '#111';
        ctx.beginPath();
        ctx.moveTo(x, H * 0.6);
        ctx.lineTo(x + 40, H * 0.4);
        ctx.lineTo(x + 70, H * 0.5);
        ctx.lineTo(x + 100, H * 0.6);
        ctx.fill();
      },
      (x) => {
        ['#e63946', '#f4a261', '#2a9d8f'].forEach((c, k) => {
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.moveTo(x + k * 25, H * 0.6);
          ctx.lineTo(x + 30 + k * 25, H * 0.42 + k * 8);
          ctx.lineTo(x + 60 + k * 25, H * 0.6);
          ctx.fill();
        });
      },
    ];
    for (let i = 0; i < 8; i++) styles[i % 4](((i * W * 0.32 - dx) % (W * 2.6)) - W * 0.3);
    vagues(ctx, W, H, H * 0.66, 'rgba(30,95,140,0.8)', t, 3, 6, 1);
  },

  // Bande dessinée
  monstres(ctx, W, H, t) {
    ctx.fillStyle = '#fbfaf3';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#9cc3e6';
    for (let y = H * 0.1; y < H; y += H / 18) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#e88';
    ctx.beginPath();
    ctx.moveTo(W * 0.1, 0);
    ctx.lineTo(W * 0.1, H);
    ctx.stroke();
    // Tête de louve dessinée au stylo bille, hachure par hachure.
    const r = alea(3);
    ctx.strokeStyle = '#1f3f9a';
    ctx.lineWidth = 0.8;
    const cx = W * 0.55;
    const cy = H * 0.5;
    for (let i = 0; i < 1400; i++) {
      const a = r() * TAU;
      const d = Math.sqrt(r());
      let x = cx + Math.cos(a) * d * W * 0.2;
      let y = cy + Math.sin(a) * d * H * 0.36;
      if (Math.sin(a) < -0.5 && Math.abs(Math.cos(a)) > 0.3) y -= H * 0.12 * (1 - d);
      const l = 3 + r() * 6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      x += Math.cos(a + 1.2) * l;
      y += Math.sin(a + 1.2) * l;
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#fbfaf3';
    for (const dx of [-0.07, 0.07]) {
      ctx.beginPath();
      ctx.ellipse(cx + dx * W, cy - H * 0.05, W * 0.03, H * 0.035, 0, 0, TAU);
      ctx.fill();
      disque(ctx, cx + dx * W + Math.sin(t) * 3, cy - H * 0.05, H * 0.015, '#111');
    }
    texte(ctx, 'mon journal', W * 0.13, H * 0.15, H * 0.06, '#1f3f9a', { poids: 400, police: '"Comic Sans MS", cursive' });
  },
  'enfants-du-delta'(ctx, W, H, t) {
    degrade(ctx, W, H, ['#ffe2b8', '#bfe3e0']);
    const r = alea(23);
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = `rgba(${90 + r() * 40},${150 + r() * 60},${150 + r() * 50},0.25)`;
      ctx.beginPath();
      ctx.ellipse(r() * W, H * (0.6 + r() * 0.35), W * 0.2, H * 0.05, 0, 0, TAU);
      ctx.fill();
    }
    for (let i = 0; i < 5; i++) {
      const x = W * (0.1 + i * 0.19);
      const y = H * 0.55 + Math.sin(t + i) * 3;
      ctx.fillStyle = '#7a5530';
      for (const p of [0.02, 0.1]) ctx.fillRect(x + W * p, y, 3, H * 0.15);
      ctx.fillStyle = ['#e76f51', '#2a9d8f', '#e9c46a', '#8ab17d', '#f4a261'][i];
      ctx.fillRect(x, y - H * 0.1, W * 0.12, H * 0.1);
      ctx.fillStyle = '#6b4226';
      ctx.beginPath();
      ctx.moveTo(x - 6, y - H * 0.1);
      ctx.lineTo(x + W * 0.06, y - H * 0.18);
      ctx.lineTo(x + W * 0.12 + 6, y - H * 0.1);
      ctx.fill();
    }
    vagues(ctx, W, H, H * 0.72, 'rgba(70,140,150,0.6)', t, 3, 3);
    const xb = W * (0.2 + ((t * 0.03) % 0.6));
    ctx.fillStyle = '#5a3a20';
    ctx.beginPath();
    ctx.ellipse(xb, H * 0.8, W * 0.07, H * 0.02, 0, 0, Math.PI);
    ctx.fill();
    personnage(ctx, xb - 10, H * 0.8, H * 0.1, '#2b2b2b');
    personnage(ctx, xb + 12, H * 0.8, H * 0.08, '#2b2b2b', { bras: 1 });
  },

  // Art numérique
  'hatsune-miku'(ctx, W, H, t) {
    degrade(ctx, W, H, ['#03141a', '#073a44']);
    for (let i = 0; i < 48; i++) {
      const h = H * (0.08 + 0.3 * Math.abs(Math.sin(t * 3 + i * 0.5) * Math.sin(t * 1.3 + i * 0.13)));
      ctx.fillStyle = i % 6 === 0 ? '#ff5fa2' : '#39d0c6';
      ctx.fillRect((i * W) / 48 + 1, H * 0.95 - h, W / 48 - 2, h);
    }
    for (const sens of [-1, 1]) {
      ctx.strokeStyle = '#39d0c6';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let k = 0; k <= 30; k++) {
        const y = H * 0.15 + k * H * 0.022;
        ctx.lineTo(W * 0.5 + sens * (W * 0.1 + Math.sin(k * 0.3 + t * 2) * W * 0.05 + k * 2), y);
      }
      ctx.stroke();
    }
    disque(ctx, W * 0.5, H * 0.2, H * 0.08, '#e8fbff', 1.5);
  },
  biophilia(ctx, W, H, t) {
    degrade(ctx, W, H, ['#120a2e', '#2a1760']);
    ctx.save();
    ctx.translate(W * 0.3, H * 0.55);
    const r = alea(6);
    for (let i = 0; i < 22; i++) {
      const a = r() * TAU;
      const l = H * (0.1 + r() * 0.3) * (0.8 + 0.2 * Math.sin(t + i));
      ctx.fillStyle = ['#8a5cff', '#45f0ff', '#ffe0f7'][i % 3];
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a - 0.1) * l * 0.6, Math.sin(a - 0.1) * l * 0.6);
      ctx.lineTo(Math.cos(a) * l, Math.sin(a) * l);
      ctx.lineTo(Math.cos(a + 0.1) * l * 0.6, Math.sin(a + 0.1) * l * 0.6);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    // Double hélice.
    for (let k = 0; k < 40; k++) {
      const y = H * 0.08 + k * H * 0.021;
      const a = k * 0.4 + t * 2;
      const x1 = W * 0.75 + Math.sin(a) * W * 0.08;
      const x2 = W * 0.75 - Math.sin(a) * W * 0.08;
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.lineTo(x2, y);
      ctx.stroke();
      disque(ctx, x1, y, 3, '#45f0ff');
      disque(ctx, x2, y, 3, '#ff7ad9');
    }
  },
  'hockney-ipad'(ctx, W, H, t) {
    degrade(ctx, W, H, ['#a8d8ff', '#e6f4ff']);
    ctx.fillStyle = '#7bc96f';
    ctx.fillRect(0, H * 0.5, W, H * 0.5);
    ctx.fillStyle = '#c8a2e8';
    ctx.beginPath();
    ctx.moveTo(W * 0.47, H * 0.5);
    ctx.lineTo(W * 0.53, H * 0.5);
    ctx.lineTo(W * 0.75, H);
    ctx.lineTo(W * 0.25, H);
    ctx.fill();
    const r = alea(8);
    for (const cote of [-1, 1])
      for (let i = 0; i < 6; i++) {
        const p = i / 6;
        const x = W * (0.5 + cote * (0.1 + p * 0.45));
        const y = H * (0.5 + p * 0.45);
        const h = H * (0.15 + p * 0.45);
        ctx.fillStyle = '#5a3d2b';
        ctx.fillRect(x - 2 - p * 4, y - h * 0.4, 4 + p * 8, h * 0.4);
        for (let k = 0; k < 30; k++) {
          ctx.fillStyle = k % 3 === 0 ? '#ffffff' : ['#3f9b3f', '#62c462', '#a3e05a'][k % 3];
          const sx = x + (r() - 0.5) * h * 0.6;
          const sy = y - h * 0.4 - r() * h * 0.6;
          ctx.fillRect(sx, sy + Math.sin(t + k) * 1.5, 4 + p * 8, 2 + p * 4);
        }
      }
  },
  'edmond-de-belamy'(ctx, W, H, t) {
    ctx.fillStyle = '#2a2018';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.filter = 'blur(6px)';
    ctx.fillStyle = '#0c0a08';
    ctx.beginPath();
    ctx.ellipse(W * 0.45, H * 0.85, W * 0.25, H * 0.35, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#e8e0cf';
    ctx.beginPath();
    ctx.ellipse(W * 0.45, H * 0.58, W * 0.08, H * 0.05, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#b48e6e';
    ctx.beginPath();
    ctx.ellipse(W * 0.45 + Math.sin(t * 0.7) * 3, H * 0.38, W * 0.09, H * 0.17, Math.sin(t * 0.4) * 0.05, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#5a4030';
    ctx.beginPath();
    ctx.ellipse(W * 0.43, H * 0.4, W * 0.04, H * 0.07, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    texte(ctx, 'min G max D Ex[log(D(x))] + Ez[log(1 − D(G(z)))]', W * 0.42, H * 0.95, H * 0.032, '#a08a6a', { poids: 400, police: 'Georgia, serif' });
  },
  'teamlab-borderless'(ctx, W, H, t) {
    ctx.fillStyle = '#05040a';
    ctx.fillRect(0, 0, W, H);
    const r = alea(15);
    for (let i = 0; i < 26; i++) {
      const x = r() * W;
      const y = r() * H;
      const vie = (t * 0.25 + r()) % 1;
      const taille = H * 0.06 * Math.sin(vie * Math.PI);
      const teinte = r() * 360;
      for (let p = 0; p < 6; p++) {
        const a = (p / 6) * TAU + t * 0.2;
        ctx.fillStyle = `hsla(${teinte}, 90%, 65%, ${0.8 * Math.sin(vie * Math.PI)})`;
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * taille * 0.6, y + Math.sin(a) * taille * 0.6, taille * 0.5, taille * 0.25, a, 0, TAU);
        ctx.fill();
      }
      disque(ctx, x, y, taille * 0.2, '#fff8d0');
      if (vie > 0.8) for (let p = 0; p < 4; p++) disque(ctx, x + (vie - 0.8) * 200 * Math.cos(p), y + (vie - 0.8) * 160, 2, `hsla(${teinte},90%,70%,0.6)`);
    }
  },
  everydays(ctx, W, H, t, u) {
    const r = alea(42);
    const cols = 80;
    const lignes = 50;
    const l = W / cols;
    const h = H / lignes;
    for (let j = 0; j < lignes; j++)
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        const visible = (k * 7919) % (cols * lignes) < u * cols * lignes;
        const teinte = (r() * 360 + Math.floor(t * 0.5 + k * 0.001) * 37) % 360;
        ctx.fillStyle = visible ? `hsl(${teinte}, ${50 + r() * 40}%, ${25 + r() * 45}%)` : '#0d0d12';
        ctx.fillRect(i * l, j * h, l - 0.5, h - 0.5);
      }
  },
  unsupervised(ctx, W, H, t) {
    ctx.fillStyle = '#05050c';
    ctx.fillRect(0, 0, W, H);
    const r = alea(9);
    ctx.lineWidth = 2;
    for (let i = 0; i < 260; i++) {
      let x = r() * W;
      let y = r() * H;
      const teinte = (200 + x * 0.3 + t * 20) % 360;
      ctx.strokeStyle = `hsla(${teinte}, 85%, 60%, 0.5)`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 14; k++) {
        const a = Math.sin(x * 0.012 + t * 0.4) * 2 + Math.cos(y * 0.015 - t * 0.3) * 2;
        x += Math.cos(a) * 6;
        y += Math.sin(a) * 6;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  },
  'chant-des-cachalots'(ctx, W, H, t) {
    degrade(ctx, W, H, ['#03203a', '#020c1b']);
    for (let k = 0; k < 6; k++) {
      const ph = (t * 0.3 + k / 6) % 1;
      ctx.strokeStyle = `rgba(59,182,224,${1 - ph})`;
      ctx.beginPath();
      ctx.arc(W * 0.2, H * 0.5, ph * W * 0.6, 0, TAU);
      ctx.stroke();
    }
    const x = W * (0.3 + ((t * 0.03) % 0.7));
    ctx.fillStyle = '#111d2a';
    ctx.beginPath();
    ctx.ellipse(x, H * 0.55, W * 0.16, H * 0.07, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - W * 0.15, H * 0.55);
    ctx.lineTo(x - W * 0.22, H * 0.5 + Math.sin(t * 2) * 8);
    ctx.lineTo(x - W * 0.22, H * 0.6 + Math.sin(t * 2) * 8);
    ctx.fill();
  },
  'musee-sans-murs'(ctx, W, H, t) {
    degrade(ctx, W, H, ['#d9dee6', '#9aa5b3']);
    ctx.fillStyle = '#7b8594';
    for (let i = 0; i < 6; i++) ctx.fillRect(W * (i * 0.18), H * (0.2 + (i % 2) * 0.1), W * 0.15, H);
    const tableaux = [
      ['#d4a24c', '#2b4c7e'],
      ['#c0392b', '#f1c40f'],
      ['#27ae60', '#8e44ad'],
    ];
    tableaux.forEach(([a, b], i) => {
      const x = W * (0.15 + i * 0.28);
      const y = H * (0.35 + Math.sin(t + i) * 0.03);
      ctx.fillStyle = '#c9a23a';
      ctx.fillRect(x - 6, y - 6, W * 0.18 + 12, H * 0.26 + 12);
      ctx.fillStyle = a;
      ctx.fillRect(x, y, W * 0.18, H * 0.26);
      disque(ctx, x + W * 0.09, y + H * 0.13, H * 0.07, b);
      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 2;
      const c = 12;
      for (const [cx, cy, sx, sy] of [
        [x - 12, y - 12, 1, 1],
        [x + W * 0.18 + 12, y - 12, -1, 1],
        [x - 12, y + H * 0.26 + 12, 1, -1],
        [x + W * 0.18 + 12, y + H * 0.26 + 12, -1, -1],
      ]) {
        ctx.beginPath();
        ctx.moveTo(cx + sx * c, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + sy * c);
        ctx.stroke();
      }
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.arc(x + W * 0.2 + 14, y + 10, 4 + k * 5 + (t * 6) % 5, -0.7, 0.7);
        ctx.stroke();
      }
    });
  },
  constellations(ctx, W, H, t) {
    degrade(ctx, W, H, ['#020414', '#0b1a3a']);
    etoiles(ctx, W, H * 0.8, 2, 120, t);
    const figures = [
      (k, n) => [Math.cos((k / n) * TAU) * 0.2, Math.sin((k / n) * TAU) * 0.2],
      (k, n) => {
        const a = (k / n) * TAU;
        return [0.25 * Math.sin(a) ** 3, -0.2 * (0.8 * Math.cos(a) - 0.3 * Math.cos(2 * a) - 0.1 * Math.cos(3 * a))];
      },
      (k, n) => {
        const a = (k / n) * TAU;
        const rr = 0.1 + 0.12 * (k % 2);
        return [Math.cos(a - Math.PI / 2) * rr * 1.4, Math.sin(a - Math.PI / 2) * rr * 1.4];
      },
    ];
    const n = 80;
    const cycle = (t / 5) % figures.length;
    const a = Math.floor(cycle);
    const m = lisse((cycle - a) * 2 - 0.6);
    for (let k = 0; k < n; k++) {
      const [x1, y1] = figures[a](k, n);
      const [x2, y2] = figures[(a + 1) % figures.length](k, n);
      disque(ctx, W * (0.5 + x1 + (x2 - x1) * m), H * (0.42 + y1 + (y2 - y1) * m), 2, '#bfe6ff', 2);
    }
    ctx.fillStyle = '#050710';
    const r = alea(3);
    for (let x = 0; x < W; x += W / 24) {
      const h = H * (0.08 + r() * 0.15);
      ctx.fillRect(x, H - h, W / 25, h);
    }
  },
  'l-oubli'(ctx, W, H, t) {
    SCENES['hockney-ipad'](ctx, W, H, t);
    const r = alea(77);
    const cellule = 16;
    for (let y = 0; y < H; y += cellule)
      for (let x = 0; x < W; x += cellule) {
        const f = 0.5 + 0.5 * Math.sin(t * 0.4 + x * 0.01 + y * 0.013 + r() * 2);
        if (f > 0.45) {
          ctx.fillStyle = `rgba(230,225,215,${Math.min(1, (f - 0.45) * 2.2)})`;
          ctx.fillRect(x, y, cellule, cellule);
        }
      }
  },

  // Peinture
  'vitrail-richter'(ctx, W, H, t, u) {
    const r = alea(72);
    const palette = Array.from({ length: 72 }, (_, i) => `hsl(${(i * 137.5) % 360}, ${55 + (i % 4) * 10}%, ${35 + (i % 5) * 8}%)`);
    const n = 40;
    const c = W / n;
    for (let j = 0; j < Math.ceil(H / c); j++)
      for (let i = 0; i < n; i++) {
        const k = palette[Math.floor(r() * 72)];
        const ordre = r();
        if (ordre > u) continue;
        ctx.fillStyle = k;
        ctx.fillRect(i * c, j * c, c - 1, c - 1);
        const eclat = 0.5 + 0.5 * Math.sin(t * 0.8 + i * 0.3 + j * 0.2);
        ctx.fillStyle = `rgba(255,255,255,${eclat * 0.12})`;
        ctx.fillRect(i * c, j * c, c - 1, c - 1);
      }
  },
  'love-is-in-the-bin'(ctx, W, H, t, u) {
    // Toile d'un cœur-ballon au pochoir ; à l'activation, la moitié basse passe à la broyeuse.
    if (!toileBin || toileBin.width !== W || toileBin.height !== H) {
      toileBin = document.createElement('canvas');
      toileBin.width = W;
      toileBin.height = H;
    }
    const toile = toileBin;
    const c = toile.getContext('2d');
    c.fillStyle = '#f1eee6';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#d71920';
    const bx = W * 0.62;
    const by = H * 0.32 + Math.sin(t) * 3;
    const s = H * 0.13;
    c.beginPath();
    c.moveTo(bx, by + s * 0.9);
    c.bezierCurveTo(bx - s * 1.4, by - s * 0.2, bx - s * 0.6, by - s * 1.2, bx, by - s * 0.4);
    c.bezierCurveTo(bx + s * 0.6, by - s * 1.2, bx + s * 1.4, by - s * 0.2, bx, by + s * 0.9);
    c.fill();
    c.strokeStyle = '#111';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(bx, by + s * 0.9);
    c.quadraticCurveTo(bx - W * 0.08, H * 0.6, bx - W * 0.2, H * 0.62);
    c.stroke();
    personnage(c, W * 0.4, H * 0.85, H * 0.3, '#111', { robe: true, bras: 0.6 });
    for (let i = 0; i < 40; i++) {
      c.fillStyle = 'rgba(17,17,17,0.6)';
      c.fillRect(W * 0.2 + i * 6, H * 0.86 - (i % 3) * 3, 2, 8 + (i % 4) * 3);
    }
    texte(c, 'il y a toujours de l’espoir', W * 0.06, H * 0.08, H * 0.045, '#333', { poids: 600 });
    const v = lisse(u);
    const coupe = H * (1 - 0.6 * v);
    // Fond du cadre, visible entre les lanières.
    ctx.fillStyle = '#2a2018';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(toile, 0, 0, W, coupe, 0, 0, W, coupe);
    const bandes = 26;
    const lb = W / bandes;
    for (let i = 0; i < bandes; i++) {
      const x = i * lb;
      const decalage = v * (6 + 18 * Math.abs(Math.sin(i * 1.7)));
      ctx.save();
      ctx.translate(x + lb / 2, coupe);
      ctx.rotate(v * 0.05 * Math.sin(i * 2.3 + t));
      ctx.drawImage(toile, x, coupe, lb, H - coupe, -lb / 2 + 2, decalage, lb - 4, H - coupe);
      ctx.restore();
    }
    // Lame de la broyeuse.
    if (v > 0 && v < 1) {
      ctx.fillStyle = '#1a1a1a';
      ctx.fillRect(0, coupe - 4, W, 8);
    }
  },
  'portraits-obama'(ctx, W, H, t) {
    ctx.fillStyle = '#2f5e2a';
    ctx.fillRect(0, 0, W, H);
    const r = alea(44);
    for (let i = 0; i < 320; i++) {
      ctx.fillStyle = ['#3f7a35', '#4f9440', '#2a5223', '#5fa84d'][i % 4];
      ctx.beginPath();
      ctx.ellipse(r() * W, r() * H, 10 + r() * 14, 5 + r() * 6, r() * 3, 0, TAU);
      ctx.fill();
    }
    for (let i = 0; i < 40; i++) disque(ctx, r() * W, r() * H, 4 + r() * 3 + Math.sin(t + i) * 0.5, ['#e9e4f2', '#f3c84b', '#7a5cc9'][i % 3]);
    ctx.fillStyle = '#121418';
    ctx.beginPath();
    ctx.moveTo(W * 0.36, H);
    ctx.lineTo(W * 0.38, H * 0.55);
    ctx.quadraticCurveTo(W * 0.5, H * 0.42, W * 0.62, H * 0.55);
    ctx.lineTo(W * 0.64, H);
    ctx.fill();
    ctx.fillStyle = '#f5f5f5';
    ctx.beginPath();
    ctx.moveTo(W * 0.47, H * 0.48);
    ctx.lineTo(W * 0.5, H * 0.6);
    ctx.lineTo(W * 0.53, H * 0.48);
    ctx.fill();
    disque(ctx, W * 0.5, H * 0.36, H * 0.11, '#5b3a29');
  },
  'gravite-zero'(ctx, W, H, t) {
    degrade(ctx, W, H, ['#0b0b26', '#1b1446']);
    const r = alea(39);
    for (let i = 0; i < 55; i++) {
      const x = W * r() + Math.sin(t * 0.3 + i) * 12;
      const y = H * r() + Math.cos(t * 0.25 + i * 1.3) * 10;
      const rr = 4 + r() * 18;
      const teinte = ['#ff4d6d', '#ffd166', '#06d6a0', '#118ab2', '#f78c6b', '#c77dff'][i % 6];
      const g = ctx.createRadialGradient(x - rr * 0.3, y - rr * 0.3, rr * 0.1, x, y, rr);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.25, teinte);
      g.addColorStop(1, '#00000000');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, rr, 0, TAU);
      ctx.fill();
    }
  },

  // Street art
  hope(ctx, W, H) {
    const [rouge, beige, bleu, bleuClair] = ['#c8102e', '#f2dfb4', '#13385e', '#7aa6c2'];
    ctx.fillStyle = beige;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = rouge;
    ctx.fillRect(0, 0, W * 0.5, H);
    ctx.fillStyle = bleuClair;
    ctx.fillRect(W * 0.5, 0, W * 0.5, H * 0.8);
    // Profil géométrique tourné vers le haut, en trois tons.
    ctx.fillStyle = bleu;
    ctx.beginPath();
    ctx.moveTo(W * 0.3, H * 0.8);
    ctx.lineTo(W * 0.34, H * 0.2);
    ctx.lineTo(W * 0.55, H * 0.08);
    ctx.lineTo(W * 0.66, H * 0.2);
    ctx.lineTo(W * 0.7, H * 0.38);
    ctx.lineTo(W * 0.66, H * 0.5);
    ctx.lineTo(W * 0.62, H * 0.66);
    ctx.lineTo(W * 0.5, H * 0.8);
    ctx.fill();
    ctx.fillStyle = beige;
    ctx.beginPath();
    ctx.moveTo(W * 0.5, H * 0.18);
    ctx.lineTo(W * 0.62, H * 0.24);
    ctx.lineTo(W * 0.66, H * 0.38);
    ctx.lineTo(W * 0.58, H * 0.62);
    ctx.lineTo(W * 0.5, H * 0.5);
    ctx.fill();
    ctx.fillStyle = rouge;
    ctx.beginPath();
    ctx.moveTo(W * 0.5, H * 0.5);
    ctx.lineTo(W * 0.58, H * 0.62);
    ctx.lineTo(W * 0.5, H * 0.72);
    ctx.fill();
    ctx.fillStyle = bleu;
    ctx.fillRect(0, H * 0.8, W, H * 0.2);
    texte(ctx, 'HOPE', W / 2, H * 0.97, H * 0.17, beige, { poids: 900, align: 'center' });
  },
  'women-are-heroes'(ctx, W, H) {
    degrade(ctx, W, H, ['#9cc9e8', '#e8f3fa']);
    const r = alea(18);
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = ['#d98b5f', '#e9c46a', '#a8c5a0', '#e5989b', '#cfcfcf'][Math.floor(r() * 5)];
        ctx.fillRect(i * W * 0.11 + j * 8, H * (0.25 + j * 0.15), W * 0.1, H * 0.14);
      }
    // Les yeux géants, en noir et blanc, collés en bandes sur les façades.
    for (let b = 0; b < 9; b++) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(b * W * 0.11 + 4, H * 0.28, W * 0.1, H * 0.36);
      ctx.clip();
      ctx.fillStyle = '#d6d6d6';
      ctx.fillRect(0, H * 0.28, W, H * 0.36);
      for (const cx of [0.3, 0.7]) {
        ctx.fillStyle = '#f5f5f5';
        ctx.beginPath();
        ctx.ellipse(W * cx, H * 0.46, W * 0.16, H * 0.1, 0, 0, TAU);
        ctx.fill();
        disque(ctx, W * cx, H * 0.46, H * 0.085, '#3b3b3b');
        disque(ctx, W * cx, H * 0.46, H * 0.04, '#0a0a0a');
        disque(ctx, W * cx - 8, H * 0.43, 5, '#fff');
        ctx.strokeStyle = '#222';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.ellipse(W * cx, H * 0.46, W * 0.16, H * 0.1, 0, Math.PI * 1.05, Math.PI * 1.95);
        ctx.stroke();
      }
      ctx.restore();
    }
  },
  etnias(ctx, W, H, t) {
    const palettes = [
      ['#f94144', '#f3722c', '#f9c74f'],
      ['#90be6d', '#43aa8b', '#577590'],
      ['#f72585', '#7209b7', '#4cc9f0'],
      ['#ffbe0b', '#fb5607', '#8338ec'],
      ['#06d6a0', '#118ab2', '#ef476f'],
    ];
    palettes.forEach((pal, i) => {
      const x0 = (i * W) / 5;
      const r = alea(100 + i);
      for (let k = 0; k < 40; k++) {
        ctx.fillStyle = pal[k % 3];
        ctx.beginPath();
        ctx.moveTo(x0 + r() * (W / 5), r() * H);
        ctx.lineTo(x0 + r() * (W / 5), r() * H);
        ctx.lineTo(x0 + r() * (W / 5), r() * H);
        ctx.fill();
      }
      ctx.globalAlpha = 0.85;
      visage(ctx, x0 + W / 10, H * 0.5, H * 0.3, ['#8d5524', '#6b3e1d', '#1b1b1b'], { regard: Math.sin(t + i) });
      ctx.globalAlpha = 1;
    });
  },
  'jr-pyramide'(ctx, W, H) {
    ctx.fillStyle = '#e9e9e9';
    ctx.fillRect(0, 0, W, H);
    const r = alea(29);
    // Carrière de pierre en trompe-l'œil : blocs en perspective vers un point de fuite.
    for (let i = 0; i < 70; i++) {
      const g = 60 + r() * 140;
      ctx.fillStyle = `rgb(${g},${g},${g})`;
      const x = r() * W;
      const y = H * 0.45 + r() * H * 0.55;
      const s = 10 + (y / H) * 60;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + s, y - s * 0.3);
      ctx.lineTo(x + s * 1.3, y + s * 0.4);
      ctx.lineTo(x + s * 0.2, y + s * 0.6);
      ctx.fill();
    }
    ctx.strokeStyle = '#555';
    for (let k = -8; k <= 8; k++) {
      ctx.beginPath();
      ctx.moveTo(W / 2, H * 0.42);
      ctx.lineTo(W / 2 + k * W * 0.12, H);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(150,180,200,0.85)';
    ctx.beginPath();
    ctx.moveTo(W * 0.35, H * 0.45);
    ctx.lineTo(W * 0.5, H * 0.1);
    ctx.lineTo(W * 0.65, H * 0.45);
    ctx.fill();
    ctx.strokeStyle = '#2a3a44';
    for (let k = 1; k < 8; k++) {
      ctx.beginPath();
      ctx.moveTo(W * (0.5 - k * 0.019), H * (0.1 + k * 0.044));
      ctx.lineTo(W * (0.5 + k * 0.019), H * (0.1 + k * 0.044));
      ctx.stroke();
    }
  },
  'fresque-huit-milliards'(ctx, W, H, t, u) {
    // De loin, un visage ; de près, des milliers de petits autoportraits colorés.
    const n = 64;
    const c = W / n;
    const r = alea(8);
    for (let j = 0; j < Math.ceil(H / c); j++)
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5) / n - 0.5;
        const y = (j + 0.5) / (H / c) - 0.5;
        const dansVisage = (x / 0.22) ** 2 + ((y + 0.02) / 0.42) ** 2 < 1;
        const yeux = Math.abs(Math.abs(x) - 0.08) < 0.035 && Math.abs(y + 0.08) < 0.03;
        const bouche = Math.abs(x) < 0.07 && Math.abs(y - 0.17) < 0.02;
        const lum = yeux || bouche ? 18 : dansVisage ? 62 - y * 30 : 30;
        const ordre = r();
        if (ordre > u * 1.2) continue;
        ctx.fillStyle = `hsl(${r() * 360}, 45%, ${lum + (r() - 0.5) * 14}%)`;
        ctx.fillRect(i * c, j * c, c - 1, c - 1);
        ctx.fillStyle = `hsla(30, 40%, ${lum + 20}%, 0.6)`;
        ctx.beginPath();
        ctx.arc(i * c + c / 2, j * c + c * 0.4, c * 0.18, 0, TAU);
        ctx.fill();
      }
    void t;
  },
  'gardiens-verts'(ctx, W, H, t, u) {
    ctx.fillStyle = '#a7a39b';
    ctx.fillRect(0, 0, W, H);
    grain(ctx, W, H, 5, 0.12);
    const r = alea(61);
    const pousse = 0.15 + 0.85 * u;
    for (let i = 0; i < 900; i++) {
      const a = r() * TAU;
      const d = Math.sqrt(r());
      const x = W * 0.5 + Math.cos(a) * d * W * 0.25;
      const y = H * 0.5 + Math.sin(a) * d * H * 0.45;
      const yeux = Math.hypot(Math.abs(x - W * 0.5) - W * 0.08, y - H * 0.4) < H * 0.06;
      const bouche = Math.abs(x - W * 0.5) < W * 0.08 && Math.abs(y - H * 0.68) < H * 0.03;
      if (yeux || bouche) continue;
      if (d > pousse) continue;
      ctx.fillStyle = ['#3f6b2a', '#5b8a3a', '#7aa84a', '#a8c66c', '#c4b454'][i % 5];
      ctx.beginPath();
      ctx.arc(x, y, 3 + r() * 6 + Math.sin(t + i) * 0.5, 0, TAU);
      ctx.fill();
    }
  },

  // Photographie
  genesis(ctx, W, H, t) {
    degrade(ctx, W, H, ['#4a4a4a', '#d9d9d9', '#8a8a8a']);
    const r = alea(4);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.2 + r() * 0.3})`;
      ctx.beginPath();
      ctx.ellipse(r() * W + Math.sin(t * 0.1) * 10, H * (0.1 + r() * 0.25), W * 0.2, H * 0.05, 0, 0, TAU);
      ctx.fill();
    }
    crete(ctx, W, H, H * 0.48, H * 0.18, '#2a2a2a', 33, { freq: 1.4 });
    crete(ctx, W, H, H * 0.62, H * 0.08, '#4a4a4a', 34);
    ctx.fillStyle = '#e8e8e8';
    ctx.beginPath();
    ctx.moveTo(W * 0.45, H * 0.62);
    ctx.quadraticCurveTo(W * 0.3, H * 0.8, W * 0.5, H);
    ctx.lineTo(W * 0.6, H);
    ctx.quadraticCurveTo(W * 0.42, H * 0.8, W * 0.5, H * 0.62);
    ctx.fill();
    ctx.fillStyle = '#111';
    for (let i = 0; i < 14; i++) {
      const x = (W * (0.2 + r() * 0.5) + t * 15) % W;
      const y = H * (0.2 + r() * 0.15);
      ctx.beginPath();
      ctx.moveTo(x - 5, y);
      ctx.quadraticCurveTo(x, y - 4 + Math.sin(t * 6 + i) * 3, x + 5, y);
      ctx.stroke();
    }
  },
  amazonia(ctx, W, H, t) {
    ctx.fillStyle = '#1e1e1e';
    ctx.fillRect(0, 0, W, H);
    const r = alea(12);
    for (let i = 0; i < 500; i++) {
      const g = 40 + r() * 70;
      ctx.fillStyle = `rgb(${g},${g},${g})`;
      ctx.beginPath();
      ctx.arc(r() * W, r() * H, 6 + r() * 14, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = '#d8d8d8';
    ctx.lineWidth = 14;
    ctx.beginPath();
    for (let y = -10; y <= H + 10; y += 8) ctx.lineTo(W * 0.5 + Math.sin(y * 0.02) * W * 0.18 + Math.sin(y * 0.05) * 20, y);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = 'rgba(240,240,240,0.18)';
      ctx.beginPath();
      ctx.ellipse(((r() * W + t * 8) % (W * 1.4)) - W * 0.2, r() * H, W * 0.25, H * 0.07, 0, 0, TAU);
      ctx.fill();
    }
  },
  'lumiere-artemis'(ctx, W, H) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    etoiles(ctx, W, H * 0.4, 6, 60);
    disque(ctx, W * 0.8, H * 0.15, H * 0.05, '#cfcfcf');
    disque(ctx, W * 0.81, H * 0.15, H * 0.045, '#000');
    const r = alea(5);
    for (let k = 0; k < 5; k++) {
      const y = H * (0.45 + k * 0.12);
      ctx.fillStyle = '#0a0a0a';
      ctx.fillRect(0, y, W, H);
      ctx.strokeStyle = `rgba(255,255,255,${0.9 - k * 0.12})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 10) ctx.lineTo(x, y - Math.abs(Math.sin(x * 0.01 + k * 2 + r())) * H * 0.06);
      ctx.stroke();
      for (let c = 0; c < 3; c++) {
        const cx = r() * W;
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.beginPath();
        ctx.ellipse(cx, y + 20, 30 + r() * 40, 8, 0, Math.PI, TAU);
        ctx.stroke();
      }
    }
  },

  // Jeu vidéo
  minecraft(ctx, W, H, t) {
    ctx.fillStyle = '#7ec0ee';
    ctx.fillRect(0, 0, W, H);
    const b = W / 32;
    ctx.fillStyle = '#fff';
    ctx.fillRect(((t * 10) % (W + 200)) - 100, H * 0.12, b * 5, b * 2);
    ctx.fillStyle = '#ffe066';
    ctx.fillRect(W * 0.82, H * 0.08, b * 2, b * 2);
    const r = alea(9);
    const hauteurs = Array.from({ length: 32 }, (_, i) => 5 + Math.round(Math.sin(i * 0.4) * 1.5 + r()));
    hauteurs.forEach((h, i) => {
      for (let k = 0; k < h; k++) {
        ctx.fillStyle = k === h - 1 ? '#5daa3a' : k > h - 4 ? '#8b5a2b' : '#7a7a7a';
        ctx.fillRect(i * b, H - (k + 1) * b, b - 1, b - 1);
      }
    });
    // Une maison se construit bloc par bloc.
    const blocs = [];
    for (let y = 0; y < 4; y++) for (let x = 0; x < 5; x++) if (!(y < 2 && x === 2)) blocs.push([12 + x, y]);
    for (let x = 0; x < 7; x++) blocs.push([11 + x, 4]);
    const n = Math.floor((t * 2) % (blocs.length + 6));
    blocs.slice(0, n).forEach(([x, y]) => {
      ctx.fillStyle = y === 4 ? '#7b4a2a' : '#b5885a';
      ctx.fillRect(x * b, H - (hauteurs[x] + y + 1) * b, b - 1, b - 1);
    });
  },
  journey(ctx, W, H, t) {
    degrade(ctx, W, H, ['#f3a65a', '#ffd9a0']);
    ctx.fillStyle = '#c96f3a';
    ctx.beginPath();
    ctx.moveTo(W * 0.55, H * 0.55);
    ctx.lineTo(W * 0.7, H * 0.15);
    ctx.lineTo(W * 0.85, H * 0.55);
    ctx.fill();
    disque(ctx, W * 0.7, H * 0.15, 4, '#fffbe6', 6);
    for (let k = 0; k < 4; k++) crete(ctx, W, H, H * (0.6 + k * 0.1), H * 0.04, ['#e8a463', '#d98c4a', '#c97a3c', '#b4692f'][k], 40 + k);
    const x = W * (0.2 + ((t * 0.04) % 0.5));
    const y = H * 0.78;
    ctx.fillStyle = '#7a2a2a';
    ctx.beginPath();
    ctx.moveTo(x - 6, y);
    ctx.lineTo(x + 6, y);
    ctx.lineTo(x, y - 24);
    ctx.fill();
    ctx.strokeStyle = '#d4202a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y - 20);
    for (let k = 1; k < 8; k++) ctx.lineTo(x - k * 6, y - 20 + Math.sin(t * 5 - k) * 4);
    ctx.stroke();
  },
  'breath-of-the-wild'(ctx, W, H, t) {
    degrade(ctx, W, H, ['#8fc3e8', '#e6f2e0']);
    crete(ctx, W, H, H * 0.45, H * 0.08, '#9db8c8', 51);
    ctx.fillStyle = '#5a6a7a';
    ctx.fillRect(W * 0.62, H * 0.3, W * 0.05, H * 0.12);
    disque(ctx, W * 0.645, H * 0.3, W * 0.02, 'rgba(200,40,80,0.5)', 3);
    crete(ctx, W, H, H * 0.6, H * 0.06, '#8fbf6a', 52);
    crete(ctx, W, H, H * 0.75, H * 0.04, '#6fa84e', 53);
    const r = alea(7);
    ctx.strokeStyle = '#4f8a3a';
    for (let i = 0; i < 120; i++) {
      const x = r() * W;
      const y = H * (0.78 + r() * 0.22);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.sin(t * 2 + x * 0.05) * 4, y - 10);
      ctx.stroke();
    }
    const x = ((t * 25) % (W + 100)) - 50;
    const y = H * 0.3 + Math.sin(t) * 10;
    ctx.fillStyle = '#e8d6a8';
    ctx.beginPath();
    ctx.ellipse(x, y, 22, 7, 0, Math.PI, TAU);
    ctx.fill();
    personnage(ctx, x, y + 26, 22, '#2a4a8a');
  },
  'outer-wilds'(ctx, W, H, t) {
    ctx.fillStyle = '#05060f';
    ctx.fillRect(0, 0, W, H);
    etoiles(ctx, W, H, 12, 150, t);
    const boucle = t % 22;
    const nova = boucle > 19;
    const rSoleil = H * 0.08 * (nova ? 1 + (boucle - 19) * 3 : 1);
    disque(ctx, W / 2, H / 2, rSoleil, nova ? '#cfe8ff' : '#ffb347', 1.5);
    [0.16, 0.24, 0.33, 0.42].forEach((d, i) => {
      ctx.strokeStyle = 'rgba(255,255,255,0.15)';
      ctx.beginPath();
      ctx.ellipse(W / 2, H / 2, W * d, H * d * 1.1, 0, 0, TAU);
      ctx.stroke();
      const a = t * (0.6 - i * 0.12) + i;
      disque(ctx, W / 2 + Math.cos(a) * W * d, H / 2 + Math.sin(a) * H * d * 1.1, 4 + i, ['#d98c4a', '#4aa3d9', '#7ad94a', '#c46ad9'][i]);
    });
    const restant = Math.max(0, 22 - boucle);
    texte(ctx, `${String(Math.floor(restant)).padStart(2, '0')}:${String(Math.floor((restant % 1) * 60)).padStart(2, '0')}`, W * 0.04, H * 0.1, H * 0.07, '#ffb347', { poids: 700, police: 'monospace' });
  },
  'gaia-commune'(ctx, W, H, t) {
    ctx.fillStyle = '#0e3b4a';
    ctx.fillRect(0, 0, W, H);
    const r = alea(30);
    ctx.fillStyle = '#c9b27a';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(W * (0.12 + r() * 0.76), H * (0.3 + r() * 0.45), W * (0.06 + r() * 0.1), H * (0.07 + r() * 0.12), r() * 3, 0, TAU);
      ctx.fill();
    }
    const n = Math.floor((t * 6) % 160);
    const r2 = alea(31);
    for (let i = 0; i < n; i++) {
      const x = W * (0.12 + r2() * 0.76);
      const y = H * (0.25 + r2() * 0.55);
      ctx.fillStyle = '#2f9e44';
      ctx.beginPath();
      ctx.moveTo(x, y - 8);
      ctx.lineTo(x + 5, y + 2);
      ctx.lineTo(x - 5, y + 2);
      ctx.fill();
    }
    texte(ctx, `${(n * 6250000).toLocaleString('fr-FR')} arbres`, W * 0.04, H * 0.1, H * 0.06, '#d8f3dc', { poids: 700, police: 'monospace' });
  },
};

// Repli : composition abstraite propre à l'œuvre.
function sceneAbstraite(id) {
  const g = hacherTexte(id);
  return (ctx, W, H, t) => {
    const r = alea(g);
    degrade(ctx, W, H, [`hsl(${g % 360},40%,15%)`, `hsl(${(g >> 3) % 360},50%,35%)`]);
    for (let i = 0; i < 30; i++) disque(ctx, r() * W + Math.sin(t + i) * 6, r() * H, 6 + r() * 30, `hsla(${r() * 360},70%,60%,0.5)`);
  };
}

// Scènes qui gèrent elles-mêmes l'activation (u) : sinon le médium s'en charge.
const GERE_U = new Set(['love-is-in-the-bin', 'everydays', 'vitrail-richter', 'fresque-huit-milliards', 'gardiens-verts']);
// Scènes en couleur même en photographie.
export const PHOTO_COULEUR = new Set(['fresque-huit-milliards', 'women-are-heroes']);

export function sceneDe(oeuvre) {
  return { dessiner: SCENES[oeuvre.id] ?? sceneAbstraite(oeuvre.id), gereU: GERE_U.has(oeuvre.id) };
}

// Texte des livres et légendes de BD : évocations écrites pour le musée (pas des citations).
export const TEXTES = {
  'trois-corps':
    'Une antenne géante pointée vers les étoiles. Un message part, et des années plus tard une réponse revient : un avertissement. Au-dessus du désert, trois soleils dansent sans jamais trouver l’équilibre.',
  'la-route':
    'Le ciel est gris de cendre. Un père et son fils avancent sur la route, un chariot rempli de tout ce qu’il leur reste. Chaque soir, le père promet à l’enfant de garder la petite flamme allumée.',
  'les-annees':
    'Des photos jaunies, des chansons à la radio, des repas de fête. Une vie racontée au « on » plutôt qu’au « je » : celle de toute une génération, de l’après-guerre jusqu’au nouveau siècle.',
  'arabe-du-futur':
    'Un petit garçon aux cheveux blonds grandit entre le soleil de Libye, les villages de Syrie et la pluie de Bretagne. Il observe les adultes et leurs rêves de futur, avec ses yeux d’enfant.',
  hades:
    'Chaque fois qu’il tombe, il se relève au bord du fleuve et recommence. Les salles changent, les dieux de l’Olympe lui tendent la main, et le prince des Enfers cherche toujours la sortie.',
  'the-hill-we-climb':
    'Au lever du jour, une jeune voix monte les marches. Elle parle d’un pays blessé qui peut encore se réparer, d’une colline à gravir ensemble, et de la lumière qu’il faut avoir le courage de regarder.',
  'mille-mains':
    'Chapitre un, écrit à Dakar. Chapitre deux, à Lima. Chapitre trois, à Oulan-Bator. Cent mille mains se passent le stylo, et chaque semaine les lecteurs votent pour choisir la suite.',
  'atlas-des-voix':
    'Une berceuse murmurée au bord d’un fleuve, un chant de pêche, une prière du soir. Mille langues que l’on croyait perdues se répondent de page en page, et chaque mot traduit reste vivant.',
  'persepolis-film': 'Téhéran, à la fin des années 1970. Une petite fille regarde son pays changer.',
  'enfants-du-delta': 'Quand l’eau a monté, les enfants ont reconstruit le village… sur l’eau.',
  monstres: 'Chicago, 1968. Dans mon journal, je suis une louve. Personne ne me fait peur.',
  'spider-verse': 'Dans chaque univers, quelqu’un porte le masque. Ce soir, c’est mon tour.',
};

// Onomatopées des planches de BD.
export const ONOMATOPEES = {
  'persepolis-film': ['…', 'BOUM', 'CHUT'],
  'arabe-du-futur': ['HA HA', 'PLOUF', 'VROUM'],
  monstres: ['GRRR', 'AOUUU', 'TOC TOC'],
  'spider-verse': ['FWIP !', 'BAM !', 'ZWOOSH'],
  'enfants-du-delta': ['PLIC', 'HOP !', 'SPLASH'],
};

export const sceneDediee = (oeuvre) => Object.hasOwn(SCENES, oeuvre.id);

// Descriptions des scènes (texte alternatif des images d'évocation).
const ALTS = {
  'trois-corps': 'trois soleils errants au-dessus d’un désert rouge, une antenne parabolique sur la falaise',
  'la-route': 'un adulte et un enfant marchent sur une route grise, entre des arbres morts, sous une neige de cendre',
  'les-annees': 'six photographies de famille jaunies, datées de 1941 à 2006, posées en désordre',
  'arabe-du-futur': 'trois bandes de couleur pour trois pays, traversées par un petit garçon aux cheveux blonds',
  hades: 'un héros court entre des colonnes rouges, au-dessus d’un fleuve de feu et d’étincelles',
  'the-hill-we-climb': 'une jeune silhouette au sommet d’une colline, face à un soleil levant qui rayonne',
  'mille-mains': 'une spirale de traits d’écriture de toutes les couleurs, comme des mains qui se passent le stylo',
  'atlas-des-voix': 'une carte nocturne où des points lumineux émettent des ondes, entourés d’écritures du monde',
  'persepolis-film': 'une ville en noir et blanc sous un ciel en spirales, une fillette voilée au premier plan',
  avatar: 'une forêt bioluminescente aux montagnes flottantes et aux graines lumineuses',
  lemonade: 'des femmes en robes blanches sous un grand arbre, dans une lumière dorée',
  'spider-verse': 'une ville néon décalée en deux couleurs, un héros masqué tombe la tête en bas',
  parasite: 'une maison moderne en hauteur et un escalier qui descend vers un sous-sol inondé sous la pluie',
  'anatomie-chute': 'un chalet isolé dans la montagne enneigée, un chien couché dans la neige',
  flow: 'un petit voilier avec un chat noir à la proue, sur une eau qui a englouti une statue',
  silence: 'deux mains qui signent dans le noir en laissant des traînées de lumière',
  archipel: 'des îles dessinées chacune dans un style différent qui défilent sur la mer',
  monstres: 'une tête de louve dessinée au stylo bille sur une page de cahier',
  'enfants-du-delta': 'un village de maisons sur pilotis et une barque d’enfants sur l’eau',
  'hatsune-miku': 'deux longues couettes turquoise qui ondulent au-dessus d’un égaliseur lumineux',
  biophilia: 'un cristal violet et une double hélice d’ADN qui tournent dans la nuit',
  'hockney-ipad': 'une allée d’arbres printaniers peinte à grands aplats colorés',
  'edmond-de-belamy': 'un portrait flou d’homme en habit sombre, comme peint par une machine',
  'teamlab-borderless': 'des fleurs de lumière qui naissent, s’ouvrent et s’éparpillent dans le noir',
  everydays: 'une mosaïque de milliers de petites images colorées qui se remplit',
  unsupervised: 'des flux de couleurs qui s’enroulent comme des rêves de machine',
  'chant-des-cachalots': 'un cachalot dans l’océan sombre, entouré d’ondes sonores',
  'musee-sans-murs': 'trois tableaux encadrés qui flottent, entourés de repères de réalité augmentée',
  constellations: 'des points lumineux dans le ciel nocturne qui forment un cercle, un cœur, une étoile',
  'l-oubli': 'une allée d’arbres colorés qui s’efface par plaques, comme un souvenir',
  'vitrail-richter': 'une grille de carrés de verre de couleurs tirées au hasard',
  'love-is-in-the-bin': 'une fillette au pochoir lâche un ballon rouge en forme de cœur ; la toile peut passer à la broyeuse',
  'portraits-obama': 'une silhouette en costume sombre assise devant un mur de feuillage fleuri',
  'gravite-zero': 'des gouttes de peinture colorées qui flottent en apesanteur',
  hope: 'un portrait stylisé en trois tons, rouge, beige et bleu, au-dessus du mot HOPE',
  'women-are-heroes': 'des yeux géants en noir et blanc collés sur les façades d’un quartier en pente',
  etnias: 'cinq visages peints sur des fonds géométriques très colorés',
  'jr-pyramide': 'un trompe-l’œil de carrière de pierre au pied d’une pyramide de verre',
  'fresque-huit-milliards': 'un visage formé de milliers de petits autoportraits colorés',
  'gardiens-verts': 'un visage de mousse végétale qui pousse sur un mur gris',
  genesis: 'des montagnes et une rivière en noir et blanc sous les nuages, un vol d’oiseaux',
  amazonia: 'une rivière qui serpente à travers une forêt dense, en noir et blanc',
  'lumiere-artemis': 'des crêtes lunaires éclairées en noir et blanc, la Terre en croissant dans le ciel',
  minecraft: 'un paysage en cubes où une petite maison se construit bloc par bloc',
  journey: 'une silhouette à longue écharpe rouge marche dans les dunes vers une montagne lumineuse',
  'breath-of-the-wild': 'un planeur au-dessus de collines vertes et d’herbes qui ondulent',
  'outer-wilds': 'un système solaire miniature et un compte à rebours avant que le soleil n’explose',
  'gaia-commune': 'des îles qui se couvrent d’arbres, avec le compteur des arbres plantés',
};
export const altScene = (oeuvre) =>
  `Évocation imaginée de « ${oeuvre.titre} » (${oeuvre.annee}) : ${ALTS[oeuvre.id] ?? 'composition abstraite aux couleurs de l’œuvre'}.`;

// Image fixe d'une scène (pour la fiche), en JPEG.
const images = new Map();
export function urlScene(oeuvre) {
  if (images.has(oeuvre.id)) return images.get(oeuvre.id);
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');
  const { dessiner } = sceneDe(oeuvre);
  dessiner(ctx, 640, 400, 4, oeuvre.id === 'love-is-in-the-bin' ? 0 : 1);
  const url = canvas.toDataURL('image/jpeg', 0.86);
  images.set(oeuvre.id, url);
  return url;
}
