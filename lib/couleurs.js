import { scaleSequential } from 'd3-scale';
import { interpolateRdYlBu } from 'd3-scale-chromatic';
import { color } from 'd3-color';
import { ANNEE_MIN, ANNEE_MAX } from './annees.js';

// Bleu (2006) -> rouge (2046) : RdYlBu inversé.
const echelle = scaleSequential((t) => interpolateRdYlBu(1 - t)).domain([ANNEE_MIN, ANNEE_MAX]);

// Couleur d'une année, avec opacité optionnelle (0.1 pour les nœuds hors plage).
export function couleurAnnee(annee, opacite = 1) {
  const c = color(echelle(annee));
  c.opacity = opacite;
  return c.formatRgb();
}
