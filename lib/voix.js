// Lecture à voix haute (synthèse vocale du navigateur), pour les livres et les poèmes.
// Client uniquement ; sans synthèse vocale disponible, rien ne se passe (le texte reste affiché).
let enCours = null;

export const voixDisponible = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

function choisirVoix() {
  const voix = window.speechSynthesis.getVoices();
  return voix.find((v) => v.lang === 'fr-FR' && /natural|google|neural/i.test(v.name)) ?? voix.find((v) => v.lang?.startsWith('fr'));
}

// Renvoie une fonction qui donne la progression (0 à 1) de la lecture, approchée par les mots prononcés.
export function lireTexte(id, texte) {
  if (!voixDisponible()) return null;
  arreterLecture();
  const enonce = new SpeechSynthesisUtterance(texte);
  enonce.lang = 'fr-FR';
  enonce.rate = 0.95;
  const voix = choisirVoix();
  if (voix) enonce.voice = voix;
  const etat = { id, caractere: 0, fini: false };
  enonce.onboundary = (e) => {
    etat.caractere = e.charIndex;
  };
  enonce.onend = () => {
    etat.fini = true;
    if (enCours === etat) enCours = null;
  };
  enCours = etat;
  window.speechSynthesis.speak(enonce);
  return () => (etat.fini ? 1 : etat.caractere / texte.length);
}

export function lectureEnCours(id) {
  return enCours?.id === id;
}

export function arreterLecture() {
  if (!voixDisponible()) return;
  enCours = null;
  window.speechSynthesis.cancel();
}
