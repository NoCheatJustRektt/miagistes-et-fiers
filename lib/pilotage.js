// Modèle de vol du vaisseau : manette des gaz, tangage / lacet / roulis, postcombustion,
// freinage, et pilote automatique. Physique « arcade » : la vitesse se réaligne sur le nez
// pour que le vaisseau reste maniable. Indépendant du rendu (seulement les maths de Three.js).
import { Euler, Quaternion, Vector3 } from 'three';

export const REGLAGES = {
  vitesseMax: 80, // unités/s, gaz à 100 %
  vitesseMaxBoost: 260, // postcombustion
  vitesseRecul: 18,
  acceleration: 45,
  accelerationBoost: 150,
  deceleration: 70,
  freinage: 170,
  adherence: 2.4, // vitesse de réalignement de la trajectoire sur le nez
  variationGaz: 0.75, // part de gaz gagnée par seconde, touche maintenue
  gazMin: -0.25, // gaz négatif = marche arrière
  rotationMax: { tangage: 1.5, lacet: 1.25, roulis: 2.4 }, // rad/s
  reactivite: 5, // lissage des commandes de rotation
  rappelRoulis: 1.6, // remet doucement les ailes à plat par rapport au disque galactique
};

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

const avant = new Vector3();
const droite = new Vector3();
const lateral = new Vector3();
const tmp = new Vector3();
const dq = new Quaternion();
const qInverse = new Quaternion();
const euler = new Euler();

export const directionAvant = (quaternion, cible = new Vector3()) => cible.set(0, 0, -1).applyQuaternion(quaternion);

export function creerEtatVol(position, quaternion) {
  return {
    position: position.clone(),
    quaternion: quaternion.clone(),
    vitesse: new Vector3(),
    rotation: new Vector3(), // vitesses angulaires locales : x tangage, y lacet, z roulis
    gaz: 0,
    boost: false,
  };
}

// tangage > 0 : nez vers le haut ; lacet > 0 : vers la droite ; roulis > 0 : vers la droite.
// gaz : variation de la manette (-1..1, touche maintenue) ; gazCible : valeur absolue (pilote automatique).
export const commandesNeutres = () => ({ tangage: 0, lacet: 0, roulis: 0, gaz: 0, gazCible: null, boost: false, frein: false });

export function avancerVol(etat, cmd, dt, r = REGLAGES) {
  // Manette des gaz.
  if (cmd.gazCible != null) etat.gaz = clamp(cmd.gazCible, r.gazMin, 1);
  else etat.gaz = clamp(etat.gaz + cmd.gaz * r.variationGaz * dt, r.gazMin, 1);
  if (cmd.frein) etat.gaz = Math.sign(etat.gaz) * Math.max(0, Math.abs(etat.gaz) - 2 * dt);
  etat.boost = Boolean(cmd.boost) && etat.gaz > 0 && !cmd.frein;

  // Rotation : vitesses angulaires lissées, appliquées dans le repère du vaisseau.
  directionAvant(etat.quaternion, avant);
  droite.set(1, 0, 0).applyQuaternion(etat.quaternion);
  let roulis = cmd.roulis;
  if (!roulis && Math.abs(avant.y) < 0.85) roulis = clamp(droite.y * r.rappelRoulis, -0.6, 0.6);

  const k = 1 - Math.exp(-r.reactivite * dt);
  etat.rotation.x += (cmd.tangage * r.rotationMax.tangage - etat.rotation.x) * k;
  etat.rotation.y += (-cmd.lacet * r.rotationMax.lacet - etat.rotation.y) * k;
  etat.rotation.z += (-roulis * r.rotationMax.roulis - etat.rotation.z) * k;
  dq.setFromEuler(euler.set(etat.rotation.x * dt, etat.rotation.y * dt, etat.rotation.z * dt));
  etat.quaternion.multiply(dq).normalize();

  // Translation : vitesse le long du nez pilotée par les gaz, dérive latérale amortie.
  directionAvant(etat.quaternion, avant);
  const vmax = etat.boost ? r.vitesseMaxBoost : r.vitesseMax;
  const cible = etat.gaz >= 0 ? etat.gaz * vmax : (etat.gaz / -r.gazMin) * r.vitesseRecul;
  let s = etat.vitesse.dot(avant);
  lateral.copy(etat.vitesse).addScaledVector(avant, -s);
  const acc = cmd.frein
    ? r.freinage
    : cible > s
      ? etat.boost
        ? r.accelerationBoost
        : r.acceleration
      : r.deceleration;
  s += clamp(cible - s, -acc * dt, acc * dt);
  lateral.multiplyScalar(Math.exp(-(cmd.frein ? r.adherence * 3 : r.adherence) * dt));
  etat.vitesse.copy(avant).multiplyScalar(s).add(lateral);
  etat.position.addScaledVector(etat.vitesse, dt);
}

// Le vaisseau glisse sur une sphère de sécurité autour d'une planète au lieu de la traverser.
export function repousser(etat, centre, rayonSecurite) {
  tmp.subVectors(etat.position, centre);
  const d = tmp.length();
  if (d >= rayonSecurite || d === 0) return false;
  tmp.divideScalar(d);
  etat.position.copy(centre).addScaledVector(tmp, rayonSecurite);
  const radiale = etat.vitesse.dot(tmp);
  if (radiale < 0) etat.vitesse.addScaledVector(tmp, -radiale);
  return true;
}

// Au-delà de `limite` (distance au centre), une poussée croissante ramène vers la galaxie.
export function ramenerDansLimite(etat, limite, dt) {
  const d = etat.position.length();
  if (d <= limite) return false;
  tmp.copy(etat.position).divideScalar(-d);
  etat.vitesse.addScaledVector(tmp, (d - limite) * 0.8 * dt);
  return true;
}

// Pilote automatique : vise `cible` et ralentit pour s'arrêter à `distanceArret` de son centre.
export function commandesAutopilote(etat, cible, distanceArret, r = REGLAGES) {
  tmp.subVectors(cible, etat.position);
  const distance = tmp.length();
  const local = tmp.normalize().applyQuaternion(qInverse.copy(etat.quaternion).invert());
  const devant = -local.z;

  let lacet = clamp(local.x * 3, -1, 1);
  const tangage = clamp(local.y * 3, -1, 1);
  // Cible derrière : demi-tour franc plutôt qu'une hésitation.
  if (devant < 0 && Math.abs(lacet) < 0.5) lacet = local.x >= 0 ? 1 : -1;

  const restant = distance - distanceArret;
  // Profil de freinage v = √(2·a·d), avec une décélération inférieure à celle du vaisseau.
  const vDesiree = Math.sqrt(2 * r.deceleration * 0.85 * Math.max(0, restant)) + 6;
  const boost = vDesiree > r.vitesseMax * 1.15 && devant > 0.96;
  const vmax = boost ? r.vitesseMaxBoost : r.vitesseMax;
  const gazCible = clamp(vDesiree / vmax, 0, 1) * (devant > 0.7 ? 1 : 0.2);

  return {
    tangage,
    lacet,
    roulis: 0,
    gaz: 0,
    gazCible,
    boost,
    frein: restant < 0,
    arrive: restant <= 4,
    distance,
  };
}
