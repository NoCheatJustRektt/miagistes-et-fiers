// Résolution adaptative : si les images tardent, on rend moins de pixels ; si tout est fluide, on remonte.
// La définition de l'écran (devicePixelRatio) reste le plafond. Client uniquement.

const FENETRE = 40; // images par mesure
const LENT_MS = 21; // moins de ~48 images/s : on baisse
const FLUIDE_MS = 17.5; // ~57 images/s ou plus : on peut remonter
const PAS = 0.25;

export function ratioMaximal(mobile) {
  return Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5);
}

export function creerRegulateur(renderer, { max, min = 0.6, surChangement } = {}) {
  let ratio = max;
  let cumul = 0;
  let n = 0;
  let fluidesDeSuite = 0;
  renderer.setPixelRatio(ratio);

  const appliquer = (nouveau) => {
    if (nouveau === ratio) return;
    ratio = nouveau;
    renderer.setPixelRatio(ratio);
    surChangement?.();
  };

  return {
    get ratio() {
      return ratio;
    },
    // dtMs : temps écoulé depuis l'image précédente.
    mesurer(dtMs) {
      if (dtMs > 120 || document.hidden) return; // onglet masqué ou pause : mesure sans valeur
      cumul += dtMs;
      n += 1;
      if (n < FENETRE) return;
      const moyenne = cumul / n;
      cumul = 0;
      n = 0;
      if (moyenne > LENT_MS) {
        fluidesDeSuite = 0;
        appliquer(Math.max(min, ratio - PAS));
      } else if (moyenne < FLUIDE_MS) {
        // On remonte prudemment (trois mesures fluides d'affilée) pour éviter le yo-yo.
        fluidesDeSuite += 1;
        if (fluidesDeSuite >= 3 && ratio < max) {
          fluidesDeSuite = 0;
          appliquer(Math.min(max, ratio + PAS));
        }
      } else fluidesDeSuite = 0;
    },
  };
}
