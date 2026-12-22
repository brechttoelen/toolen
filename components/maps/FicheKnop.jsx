'use client';

// Knop "Opbouwfiche (PDF)" bij een structuur of lijn met doeken.
import { useState } from 'react';
import { fichesVan, brandingFichesPdf } from './brandingfiche';

const bestandsNaam = (t) => String(t || 'fiche').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim() || 'fiche';

export default function FicheKnop({ item, items, elementenMap, plan, klein = true }) {
  const [bezig, setBezig] = useState(false);
  const f = fichesVan([item], elementenMap);
  if (!f.length) return null;
  const maak = async () => {
    setBezig(true);
    try { await brandingFichesPdf({ fiches: f, items: items || [item], elementenMap, plan, bestand: `Opbouwfiche ${bestandsNaam(f[0].titel)}.pdf` }); } catch (e) { window.alert(e?.message || 'PDF maken mislukt.'); }
    setBezig(false);
  };
  return <button type="button" className={`fm-knop${klein ? ' klein' : ''}`} disabled={bezig} title="A4 voor de opbouwploeg: waar het staat en welk doek op welke plek en kant hangt" onClick={maak}>{bezig ? 'PDF maken…' : 'Opbouwfiche (PDF)'}</button>;
}
