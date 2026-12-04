// Le parcours du visiteur, vu comme une machine à états.
//
//   espace { planeteId: dernière planète visitée ou null }
//     --atterrir--> surface { planeteId }   (le vaisseau s'est posé sur la planète)
//   surface --decoller--> espace { planeteId }
//
// Pour changer de planète, il faut redécoller : aucun raccourci entre surfaces.
// Toute action hors de sa phase est ignorée.
export const voyageInitial = { phase: 'espace', planeteId: null };

export function voyage(etat, action) {
  switch (action.type) {
    case 'atterrir':
      return etat.phase === 'espace' ? { phase: 'surface', planeteId: action.planeteId } : etat;
    case 'decoller':
      return etat.phase === 'surface' ? { phase: 'espace', planeteId: etat.planeteId } : etat;
    default:
      return etat;
  }
}
