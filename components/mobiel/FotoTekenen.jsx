'use client';

// Tekenen op een foto: met de vinger lijnen trekken in een paar duidelijke kleuren, ongedaan maken,
// en bewaren als nieuwe foto (JPEG, max. 2000 px). De lijnen worden in de foto zelf getekend.
import { useEffect, useRef, useState } from 'react';
import { Icoon } from '../maps/iconen';
import { useEigenScherm } from './scherm';

const KLEUREN = [['#E5484D', 'Rood'], ['#FFC400', 'Geel'], ['#FFFFFF', 'Wit'], ['#1d1d1b', 'Zwart']];
const MAX = 2000;

export default function FotoTekenen({ bron, onKlaar, onSluit }) {
  const { sluit, weg } = useEigenScherm(onSluit);
  const canvas = useRef(null);
  const beeld = useRef(null);
  const [lijnen, setLijnen] = useState([]); // [{ kleur, dikte, punten: [[x, y]] }] in pixels van de foto
  const huidig = useRef(null);
  const [kleur, setKleur] = useState(KLEUREN[0][0]);
  const [dik, setDik] = useState(false);
  const [fout, setFout] = useState('');
  const [bezig, setBezig] = useState(false);

  // Foto laden en het canvas op zijn maat zetten.
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const s = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
      const c = canvas.current; if (!c) return;
      c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      beeld.current = img; teken([]);
    };
    img.onerror = () => setFout('De foto kon niet geladen worden.');
    img.src = bron;
  }, [bron]); // eslint-disable-line react-hooks/exhaustive-deps

  const lijn = (ctx, l) => {
    if (!l.punten.length) return;
    ctx.strokeStyle = l.kleur; ctx.lineWidth = l.dikte; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(l.punten[0][0], l.punten[0][1]);
    if (l.punten.length === 1) ctx.lineTo(l.punten[0][0] + 0.1, l.punten[0][1] + 0.1);
    for (let i = 1; i < l.punten.length; i += 1) ctx.lineTo(l.punten[i][0], l.punten[i][1]);
    ctx.stroke();
  };
  const teken = (alle) => {
    const c = canvas.current; const img = beeld.current; if (!c || !img) return;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, c.width, c.height);
    for (const l of alle) lijn(ctx, l);
  };
  const punt = (e) => { const c = canvas.current; const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * (c.width / r.width), (e.clientY - r.top) * (c.height / r.height)]; };

  const neer = (e) => {
    if (!beeld.current) return;
    e.preventDefault(); canvas.current.setPointerCapture?.(e.pointerId);
    const c = canvas.current;
    huidig.current = { kleur, dikte: Math.max(4, Math.round(Math.max(c.width, c.height) * (dik ? 0.02 : 0.009))), punten: [punt(e)] };
    teken([...lijnen, huidig.current]);
  };
  const beweeg = (e) => { if (!huidig.current) return; e.preventDefault(); huidig.current.punten.push(punt(e)); const ctx = canvas.current.getContext('2d'); const l = huidig.current; const n = l.punten.length; lijn(ctx, { ...l, punten: l.punten.slice(Math.max(0, n - 2)) }); };
  const op = () => { if (!huidig.current) return; const l = huidig.current; huidig.current = null; setLijnen((x) => [...x, l]); };
  const terug = () => { const x = lijnen.slice(0, -1); setLijnen(x); teken(x); };

  const bewaar = async () => {
    if (!lijnen.length) { sluit(); return; }
    setBezig(true);
    try {
      const blob = await new Promise((ok, nee) => canvas.current.toBlob((b) => (b ? ok(b) : nee(new Error('Bewaren lukte niet.'))), 'image/jpeg', 0.86));
      weg(); onKlaar(blob);
    } catch (err) { setFout(String(err?.message || err)); setBezig(false); }
  };

  return (
    <div className="ed ed-scherm ed-teken" role="dialog" aria-modal="true" aria-label="Tekenen op de foto">
      <header className="ed-balk donker">
        <button type="button" className="ed-terug" onClick={sluit}><Icoon naam="chevronlinks" maat={24} />Annuleren</button>
        <span className="vul" />
        <button type="button" className="ed-ic" aria-label="Laatste lijn ongedaan maken" disabled={!lijnen.length} onClick={terug}><Icoon naam="ongedaan" maat={22} /></button>
        <button type="button" className="ed-bewaarknop" disabled={bezig} onClick={bewaar}>{bezig ? 'Bewaren…' : 'Klaar'}</button>
      </header>
      {fout && <div className="ed-melding" style={{ margin: 12 }}>{fout}</div>}
      <div className="ed-tekenvlak">
        <canvas ref={canvas} onPointerDown={neer} onPointerMove={beweeg} onPointerUp={op} onPointerCancel={op} onPointerLeave={op} aria-label="Teken met je vinger op de foto" />
      </div>
      <div className="ed-tekenbalk" role="group" aria-label="Pen">
        {KLEUREN.map(([k, n]) => <button key={k} type="button" className={`kleur${kleur === k ? ' aan' : ''}`} style={{ background: k }} aria-label={n} aria-pressed={kleur === k} onClick={() => setKleur(k)} />)}
        <span className="vul" />
        <button type="button" className={`dikte${!dik ? ' aan' : ''}`} aria-pressed={!dik} aria-label="Dunne lijn" onClick={() => setDik(false)}><i style={{ width: 6, height: 6 }} /></button>
        <button type="button" className={`dikte${dik ? ' aan' : ''}`} aria-pressed={dik} aria-label="Dikke lijn" onClick={() => setDik(true)}><i style={{ width: 14, height: 14 }} /></button>
      </div>
    </div>
  );
}
