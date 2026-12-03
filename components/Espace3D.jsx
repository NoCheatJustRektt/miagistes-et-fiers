'use client';

// Bouchon : remplacé par le worker « espace ».
export default function Espace3D({ galaxie, plage, planeteCouranteId, cibleId, reduit, onSauter }) {
  return (
    <nav aria-label="Destinations">
      {galaxie.planetes.map((p) => (
        <button key={p.id} type="button" onClick={() => onSauter(p.id)}>
          {p.nom}
        </button>
      ))}
    </nav>
  );
}
