// Lecture + validation de data/oeuvres.json (source de vérité du contenu).
// Utilisé par seed.js et build-graph-json.js : une erreur de contenu casse le build tôt.
import { readFile } from 'node:fs/promises';
import { ANNEE_MIN, ANNEE_MAX } from '../lib/annees.js';

const FICHIER = new URL('../data/oeuvres.json', import.meta.url);

export async function chargerDonnees() {
  const oeuvres = JSON.parse(await readFile(FICHIER, 'utf8'));
  const erreurs = [];
  const ids = new Set();

  for (const [i, o] of oeuvres.entries()) {
    const ou = `oeuvre #${i} (${o.id ?? 'sans id'})`;
    for (const champ of ['id', 'titre', 'description']) {
      if (typeof o[champ] !== 'string' || !o[champ].trim()) erreurs.push(`${ou} : "${champ}" manquant`);
    }
    if (!Number.isInteger(o.annee) || o.annee < ANNEE_MIN || o.annee > ANNEE_MAX) {
      erreurs.push(`${ou} : "annee" doit être un entier entre ${ANNEE_MIN} et ${ANNEE_MAX}`);
    }
    if (o.image && !o.alt?.trim()) erreurs.push(`${ou} : une image doit avoir un "alt"`);
    if (ids.has(o.id)) erreurs.push(`${ou} : id en double`);
    ids.add(o.id);
  }

  const liens = [];
  for (const o of oeuvres) {
    for (const l of o.liens ?? []) {
      if (!ids.has(l.vers)) erreurs.push(`${o.id} : lien vers un id inconnu "${l.vers}"`);
      else if (l.vers === o.id) erreurs.push(`${o.id} : lien vers lui-même`);
      else liens.push({ source: o.id, target: l.vers, raison: l.raison ?? '' });
    }
  }

  if (erreurs.length) {
    throw new Error(`data/oeuvres.json invalide :\n- ${erreurs.join('\n- ')}`);
  }

  const nodes = oeuvres.map(({ id, titre, annee, description, image, alt, auteur, themes }) => ({
    id,
    titre,
    annee,
    description,
    image: image ?? '',
    alt: alt ?? '',
    auteur: auteur ?? '',
    themes: themes ?? [],
  }));
  return { nodes, links: liens };
}
