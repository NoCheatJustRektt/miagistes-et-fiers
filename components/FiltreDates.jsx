'use client';

import { useEffect, useRef } from 'react';
import 'nouislider/dist/nouislider.css';
import { ANNEE_MIN, ANNEE_MAX } from '@/lib/annees';

// Slider double poignée (noUiSlider) : clavier (flèches) et attributs ARIA gérés par la librairie.
export default function FiltreDates({ plage, onChange, nbVisibles }) {
  const sliderRef = useRef(null);
  const onChangeRef = useRef(onChange);
  const plageInitiale = useRef(plage);

  useEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    let slider;
    let annule = false;
    import('nouislider').then(({ default: noUiSlider }) => {
      if (annule) return;
      slider = noUiSlider.create(sliderRef.current, {
        start: plageInitiale.current,
        connect: true,
        step: 1,
        range: { min: ANNEE_MIN, max: ANNEE_MAX },
        format: { to: (v) => Math.round(v), from: Number },
        handleAttributes: [{ 'aria-label': 'Année de début' }, { 'aria-label': 'Année de fin' }],
      });
      slider.on('update', (valeurs) => onChangeRef.current(valeurs.map(Number)));
    });
    return () => {
      annule = true;
      slider?.destroy();
    };
  }, []);

  return (
    <div className="filtre" role="group" aria-labelledby="filtre-titre">
      <p id="filtre-titre" className="filtre-titre">
        Période
      </p>
      <div ref={sliderRef} className="filtre-slider" />
      <p className="filtre-valeur" aria-live="polite">
        {plage[0]} – {plage[1]} · {nbVisibles} œuvre{nbVisibles > 1 ? 's' : ''}
      </p>
    </div>
  );
}
