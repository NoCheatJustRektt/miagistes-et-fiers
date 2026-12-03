'use client';

import { useEffect } from 'react';

// Bouchon : remplacé par le worker « hyperespace ».
export default function Hyperespace({ vers, reduit, onFin }) {
  useEffect(() => {
    const t = setTimeout(onFin, reduit ? 0 : 800);
    return () => clearTimeout(t);
  }, [onFin, reduit]);
  return <p role="status">Saut vers {vers?.nom}…</p>;
}
