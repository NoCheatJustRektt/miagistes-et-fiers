// Le parcours du visiteur, vu comme une machine à états.
//
//   espace { planeteId: dernière planète visitée ou null }
//     --sauter--> saut { depuis, vers }
//     --arriver--> salle { planeteId }
//     --decoller--> espace { planeteId }
//   salle --sauter--> saut (les portes de la salle mènent aux planètes voisines)
//
// Toute action hors de sa phase est ignorée : pas de double saut, pas d'arrivée fantôme.
export const voyageInitial = { phase: 'espace', planeteId: null };

export function voyage(etat, action) {
  switch (action.type) {
    case 'sauter':
      if (etat.phase === 'saut' || (etat.phase === 'salle' && action.planeteId === etat.planeteId)) return etat;
      return { phase: 'saut', depuis: etat.planeteId, vers: action.planeteId };
    case 'arriver':
      return etat.phase === 'saut' ? { phase: 'salle', planeteId: etat.vers } : etat;
    case 'decoller':
      return etat.phase === 'salle' ? { phase: 'espace', planeteId: etat.planeteId } : etat;
    default:
      return etat;
  }
}
