'use client';

// Bouchon : remplacé par le worker « salle ».
export default function Salle3D({ planete, galaxie, plage, reduit, onOuvrirOeuvre, onSauter, onDecoller }) {
  return (
    <section aria-label={`Salle ${planete.nom}`}>
      <h2>{planete.nom}</h2>
      <ul>
        {planete.oeuvres.map((o) => (
          <li key={o.id}>
            <button type="button" onClick={() => onOuvrirOeuvre(o.id)}>
              {o.annee} · {o.titre}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onDecoller}>
        Retour au vaisseau
      </button>
    </section>
  );
}
