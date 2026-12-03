import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const dossier = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'models');
const TAILLE_MAX = 1.5 * 1024 * 1024;
const attendus = {
  vaisseau: ['Coque', 'Reacteurs'],
  planete: ['Surface'],
  anneau: ['Anneau'],
  sol: ['Sol'],
  mur: ['Mur'],
  pilier: ['Pilier'],
  socle: ['Socle'],
  cadre: ['Cadre', 'Toile'],
  porte: ['Arche', 'Portail'],
  banc: ['Banc'],
};

function lireJson(buf) {
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('en-tête glTF invalide');
  const longueur = buf.readUInt32LE(12);
  if (buf.readUInt32LE(16) !== 0x4e4f534a) throw new Error('le premier chunk n’est pas du JSON');
  return JSON.parse(buf.toString('utf8', 20, 20 + longueur));
}

const erreurs = [];
for (const [nom, noeuds] of Object.entries(attendus)) {
  const chemin = join(dossier, `${nom}.glb`);
  if (!existsSync(chemin)) {
    erreurs.push(`${nom}.glb : fichier absent`);
    continue;
  }
  const taille = statSync(chemin).size;
  if (taille >= TAILLE_MAX) erreurs.push(`${nom}.glb : ${taille} octets (max 1,5 Mo)`);
  try {
    const presents = new Set((lireJson(readFileSync(chemin)).nodes ?? []).map((n) => n.name));
    for (const n of noeuds) if (!presents.has(n)) erreurs.push(`${nom}.glb : nœud « ${n} » manquant`);
  } catch (e) {
    erreurs.push(`${nom}.glb : ${e.message}`);
  }
  console.log(`${nom}.glb  ${(taille / 1024).toFixed(1)} Ko`);
}
if (erreurs.length) {
  console.error('\n' + erreurs.join('\n'));
  process.exit(1);
}
console.log('Tous les modèles sont valides.');
