// Pochettes génératives : une composition abstraite par album, dans les couleurs et l'esprit de l'œuvre.
// Ce ne sont pas les pochettes originales (protégées) : ce sont des évocations dessinées au canvas.
// Client uniquement (document) ; rien ne s'exécute à l'import.
import { hacherTexte, musiqueDe } from './evocations';

function aleaGraine(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MOTIFS = {
  ondes(ctx, T, [fond, a, b, clair], r) {
    ctx.fillStyle = fond;
    ctx.fillRect(0, 0, T, T);
    for (let k = 0; k < 26; k++) {
      const y0 = T * 0.12 + k * T * 0.028;
      ctx.strokeStyle = k % 3 === 0 ? b : a;
      ctx.globalAlpha = 0.35 + 0.6 * Math.sin((k / 26) * Math.PI);
      ctx.lineWidth = 2 + (k % 4 === 0 ? 2 : 0);
      ctx.beginPath();
      for (let x = 0; x <= T; x += 4) {
        const env = Math.sin((x / T) * Math.PI);
        const y = y0 + Math.sin(x * 0.045 + k * 0.6 + r() * 0.2) * 18 * env * Math.sin(k * 0.4 + 1) + Math.sin(x * 0.17 + k) * 4 * env;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = clair;
    for (let i = 0; i < 40; i++) ctx.fillRect(r() * T, r() * T * 0.9, 2, 2);
  },
  cristal(ctx, T, [fond, a, b, clair], r) {
    const g = ctx.createRadialGradient(T / 2, T * 0.45, 10, T / 2, T / 2, T * 0.7);
    g.addColorStop(0, '#2a1760');
    g.addColorStop(1, fond);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, T, T);
    const cx = T / 2;
    const cy = T * 0.45;
    for (let i = 0; i < 34; i++) {
      const ang = r() * Math.PI * 2;
      const lg = T * (0.12 + r() * 0.3);
      const larg = 0.05 + r() * 0.12;
      ctx.fillStyle = [a, b, clair][i % 3];
      ctx.globalAlpha = 0.25 + r() * 0.55;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang - larg) * lg * 0.6, cy + Math.sin(ang - larg) * lg * 0.6);
      ctx.lineTo(cx + Math.cos(ang) * lg, cy + Math.sin(ang) * lg);
      ctx.lineTo(cx + Math.cos(ang + larg) * lg * 0.6, cy + Math.sin(ang + larg) * lg * 0.6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = clair;
    ctx.beginPath();
    ctx.arc(cx, cy, T * 0.035, 0, Math.PI * 2);
    ctx.fill();
  },
  dunes(ctx, T, [fond, a, b, clair], r) {
    const g = ctx.createLinearGradient(0, 0, 0, T);
    g.addColorStop(0, fond);
    g.addColorStop(0.55, a);
    g.addColorStop(1, b);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, T, T);
    ctx.fillStyle = clair;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(T * 0.62, T * 0.38, T * 0.1, 0, Math.PI * 2);
    ctx.fill();
    for (let k = 0; k < 6; k++) {
      const y0 = T * (0.5 + k * 0.09);
      ctx.globalAlpha = 1;
      ctx.fillStyle = k % 2 ? a : b;
      ctx.beginPath();
      ctx.moveTo(0, T);
      for (let x = 0; x <= T; x += 6) ctx.lineTo(x, y0 + Math.sin(x * 0.012 + k * 1.7 + r()) * T * 0.03 - Math.sin(x * 0.004 + k) * T * 0.05);
      ctx.lineTo(T, T);
      ctx.fill();
    }
    // Silhouette minuscule d'un voyageur en écharpe.
    ctx.fillStyle = '#3a1410';
    ctx.fillRect(T * 0.3, T * 0.55, 5, 16);
    ctx.fillStyle = '#c8302a';
    ctx.fillRect(T * 0.3 + 4, T * 0.555, 14, 3);
  },
  chrome(ctx, T, [fond, a, b, clair]) {
    ctx.fillStyle = fond;
    ctx.fillRect(0, 0, T, T);
    for (let k = 18; k > 0; k--) {
      const g = ctx.createLinearGradient(T * 0.2, T * 0.2, T * 0.8, T * 0.8);
      g.addColorStop(0, k % 2 ? a : b);
      g.addColorStop(0.5, clair);
      g.addColorStop(1, k % 2 ? b : a);
      ctx.strokeStyle = g;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(T / 2, T * 0.46, k * T * 0.018, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = a;
    ctx.fillRect(T * 0.2, T * 0.83, T * 0.6, 2);
  },
  etoile(ctx, T, [fond, a, b, accent], r) {
    ctx.fillStyle = b;
    ctx.fillRect(0, 0, T, T);
    // Grain de parchemin.
    for (let i = 0; i < 2500; i++) {
      ctx.fillStyle = `rgba(80, 50, 10, ${r() * 0.08})`;
      ctx.fillRect(r() * T, r() * T, 2, 2);
    }
    ctx.save();
    ctx.translate(T / 2, T * 0.44);
    ctx.strokeStyle = a;
    for (let i = 0; i < 48; i++) {
      ctx.rotate((Math.PI * 2) / 48);
      ctx.lineWidth = i % 2 ? 1 : 2;
      ctx.beginPath();
      ctx.moveTo(0, T * 0.2);
      ctx.lineTo(0, T * 0.32);
      ctx.stroke();
    }
    ctx.fillStyle = fond;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? T * 0.075 : T * 0.18;
      const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
      ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = accent;
    ctx.fillRect(0, T * 0.8, T, 6);
  },
  agrume(ctx, T, [fond, a, b, encre], r) {
    ctx.fillStyle = b;
    ctx.fillRect(0, 0, T, T);
    for (let i = 0; i < 9; i++) {
      const x = T * (0.12 + (i % 3) * 0.38) + (r() - 0.5) * 30;
      const y = T * (0.12 + Math.floor(i / 3) * 0.3) + (r() - 0.5) * 30;
      const rr = T * (0.09 + r() * 0.05);
      ctx.fillStyle = a;
      ctx.beginPath();
      ctx.arc(x, y, rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fffbe0';
      ctx.lineWidth = 3;
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(ang) * rr * 0.92, y + Math.sin(ang) * rr * 0.92);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(x, y, rr * 0.92, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = encre;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(0, T * 0.78, T, T * 0.22);
    ctx.globalAlpha = 1;
    void fond;
  },
  typo(ctx, T, [fond, rouge, encre]) {
    ctx.fillStyle = fond;
    ctx.fillRect(0, 0, T, T);
    ctx.fillStyle = encre;
    ctx.globalAlpha = 0.08;
    for (let y = 0; y < T; y += 6) ctx.fillRect(0, y, T, 2);
    ctx.globalAlpha = 1;
    ctx.fillStyle = rouge;
    ctx.fillRect(T * 0.06, T * 0.08, T * 0.88, T * 0.06);
    ctx.fillRect(T * 0.06, T * 0.62, T * 0.5, T * 0.025);
    ctx.fillStyle = encre;
    ctx.fillRect(T * 0.06, T * 0.2, T * 0.04, T * 0.36);
  },
  vague(ctx, T, [fond, a, b, brique], r) {
    ctx.fillStyle = fond;
    ctx.fillRect(0, 0, T, T);
    // Socle de briques, puis façade de verre ondulée.
    ctx.fillStyle = brique;
    ctx.fillRect(T * 0.1, T * 0.58, T * 0.8, T * 0.2);
    ctx.strokeStyle = '#7a3526';
    for (let y = T * 0.58; y < T * 0.78; y += 8) {
      ctx.beginPath();
      ctx.moveTo(T * 0.1, y);
      ctx.lineTo(T * 0.9, y);
      ctx.stroke();
    }
    const toit = (x) => T * 0.22 + Math.sin(x * 0.02) * T * 0.06 + Math.sin(x * 0.006) * T * 0.04;
    for (let x = T * 0.1; x < T * 0.9; x += 12)
      for (let y = toit(x); y < T * 0.58; y += 12) {
        ctx.fillStyle = r() < 0.15 ? b : a;
        ctx.globalAlpha = 0.5 + r() * 0.5;
        ctx.fillRect(x + 1, y + 1, 10, 10);
      }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = b;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = T * 0.1; x <= T * 0.9; x += 4) ctx.lineTo(x, toit(x));
    ctx.stroke();
  },
  paillettes(ctx, T, [fond, a, b, c], r) {
    const g = ctx.createRadialGradient(T / 2, T * 0.42, 5, T / 2, T * 0.42, T * 0.7);
    g.addColorStop(0, a);
    g.addColorStop(1, fond);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, T, T);
    // Boule à facettes.
    const cx = T / 2;
    const cy = T * 0.42;
    const R = T * 0.22;
    for (let lat = -8; lat < 8; lat++)
      for (let lon = -10; lon < 10; lon++) {
        const y = cy + (lat / 8) * R;
        const w = Math.sqrt(1 - (lat / 8) ** 2) * R;
        const x = cx + (lon / 10) * w;
        ctx.fillStyle = [b, c, '#ffffff', a][Math.floor(r() * 4)];
        ctx.globalAlpha = 0.4 + r() * 0.6;
        ctx.fillRect(x, y, Math.max(2, w / 10 - 1), R / 8 - 1);
      }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 60; i++) {
      const x = r() * T;
      const y = r() * T;
      const s = 2 + r() * 6;
      ctx.fillStyle = r() < 0.5 ? c : '#fff';
      ctx.fillRect(x - s, y - 0.5, s * 2, 1.5);
      ctx.fillRect(x - 0.5, y - s, 1.5, s * 2);
    }
  },
  sonar(ctx, T, [fond, a, b, clair], r) {
    ctx.fillStyle = fond;
    ctx.fillRect(0, 0, T, T);
    const cx = T / 2;
    const cy = T * 0.45;
    for (let k = 1; k < 9; k++) {
      ctx.strokeStyle = k % 2 ? a : b;
      ctx.globalAlpha = 1 - k / 10;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, k * T * 0.045, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const g = ctx.createLinearGradient(cx, cy, cx + T * 0.4, cy - T * 0.2);
    g.addColorStop(0, b);
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, T * 0.4, -0.9, -0.3);
    ctx.fill();
    // Codas : les clics notés comme des traits.
    ctx.fillStyle = clair;
    for (let i = 0; i < 5; i++) {
      const groupe = 2 + Math.floor(r() * 4);
      for (let k = 0; k < groupe; k++) ctx.fillRect(T * 0.1 + i * T * 0.17 + k * 7, T * 0.82, 3, 14);
    }
  },
  globe(ctx, T, [fond, a, b, c], r) {
    ctx.fillStyle = fond;
    ctx.fillRect(0, 0, T, T);
    const cx = T / 2;
    const cy = T * 0.44;
    const R = T * 0.3;
    ctx.strokeStyle = b;
    ctx.lineWidth = 1.5;
    for (let k = -3; k <= 3; k++) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.abs(Math.cos((k / 7) * Math.PI)) * R, R, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy + (k / 4) * R, Math.sqrt(1 - (k / 4) ** 2) * R, R * 0.1, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    const villes = Array.from({ length: 24 }, () => {
      const ang = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * R * 0.95;
      return [cx + Math.cos(ang) * d, cy + Math.sin(ang) * d];
    });
    ctx.strokeStyle = a;
    ctx.lineWidth = 1.2;
    ctx.globalAlpha = 0.7;
    for (let i = 0; i < villes.length; i++) {
      const [x1, y1] = villes[i];
      const [x2, y2] = villes[(i * 7 + 3) % villes.length];
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 - 40, x2, y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = c;
    for (const [x, y] of villes) {
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  },
};

// Titre et auteur en bas de la pochette, avec la mention « évocation ».
function signer(ctx, T, oeuvre, couleurs) {
  const clair = luminance(couleurs[0]) > 0.5;
  ctx.fillStyle = clair ? 'rgba(255,255,255,0.0)' : 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, T * 0.86, T, T * 0.14);
  ctx.fillStyle = clair ? '#111' : '#f4f4f4';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 ${Math.round(T * 0.055)}px system-ui, sans-serif`;
  let titre = oeuvre.titre.toUpperCase();
  while (ctx.measureText(titre).width > T * 0.88 && titre.length > 4) titre = `${titre.slice(0, -2)}…`;
  ctx.fillText(titre, T * 0.06, T * 0.925);
  ctx.font = `500 ${Math.round(T * 0.032)}px system-ui, sans-serif`;
  ctx.globalAlpha = 0.85;
  ctx.fillText(`${oeuvre.auteur ?? ''} · ${oeuvre.annee}`, T * 0.06, T * 0.97);
  ctx.globalAlpha = 1;
}

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

export function dessinerPochette(ctx, oeuvre, T = 512) {
  const { pochette } = musiqueDe(oeuvre);
  const r = aleaGraine(hacherTexte(oeuvre.id) ^ 0x5bd1e995);
  ctx.save();
  (MOTIFS[pochette.motif] ?? MOTIFS.ondes)(ctx, T, pochette.couleurs, r);
  ctx.restore();
  signer(ctx, T, oeuvre, pochette.couleurs);
}

export function canvasPochette(oeuvre, T = 512) {
  const c = document.createElement('canvas');
  c.width = T;
  c.height = T;
  dessinerPochette(c.getContext('2d'), oeuvre, T);
  return c;
}

const cacheURL = new Map();
export function urlPochette(oeuvre) {
  if (!cacheURL.has(oeuvre.id)) cacheURL.set(oeuvre.id, canvasPochette(oeuvre, 512).toDataURL('image/jpeg', 0.88));
  return cacheURL.get(oeuvre.id);
}

export const altPochette = (oeuvre) =>
  `Pochette imaginée pour « ${oeuvre.titre} » (${oeuvre.annee}) : composition abstraite aux couleurs de l'album, ce n'est pas la pochette originale.`;
