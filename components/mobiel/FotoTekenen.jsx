'use client';

// Tekenen op een foto, gemaakt voor een aanraakscherm.
//   Eén vinger:   tekenen (pen) of een vorm trekken (pijl, cirkel, vierkant) van begin- naar eindpunt.
//   Twee vingers: zoomen en schuiven, om precies te werken.
//   Tik op een vorm: kiezen. Dan verslepen, aan de bolletjes trekken (grootte, richting) of wissen;
//   kleur en dikte gelden dan voor die vorm.
// Bewaren tekent alles in een nieuwe foto (JPEG, max. 2000 px) en wacht tot die echt opgeladen is.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icoon } from '../maps/iconen';
import { useEigenScherm } from './scherm';

const KLEUREN = [['#E5484D', 'Rood'], ['#FFC400', 'Geel'], ['#FFFFFF', 'Wit'], ['#1d1d1b', 'Zwart']];
const MAX = 2000;
const GEREEDSCHAP = 'fm-mob-teken';
const lees = () => { try { return JSON.parse(localStorage.getItem(GEREEDSCHAP) || 'null') || {}; } catch { return {}; } };

const SVG = {
  pen: <path d="M4 20c3-1 4-4 7-7s5-5 8-8l2 2-8 8c-3 3-6 4-9 5z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />,
  pijl: <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20 19 5" /><path d="M10 5h9v9" /></g>,
  cirkel: <ellipse cx="12" cy="12" rx="8.5" ry="7" fill="none" stroke="currentColor" strokeWidth="2" />,
  vierkant: <rect x="4" y="5" width="16" height="14" rx="1" fill="none" stroke="currentColor" strokeWidth="2" />,
};
const NAAM = { pen: 'Pen', pijl: 'Pijl', cirkel: 'Cirkel', vierkant: 'Vierkant' };

const afstand = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function totLijn(p, a, b) {
  const dx = b[0] - a[0]; const dy = b[1] - a[1]; const l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return afstand(p, [a[0] + t * dx, a[1] + t * dy]);
}
const kader = (v) => { const xs = v.punten.map((p) => p[0]); const ys = v.punten.map((p) => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
// Raakt punt p de vorm v (tolerantie t in pixels van de foto)? Cirkel en vierkant: ook binnenin, makkelijker om te tikken.
export function raakt(v, p, t) {
  if (v.soort === 'pen') { for (let i = 1; i < v.punten.length; i += 1) if (totLijn(p, v.punten[i - 1], v.punten[i]) <= t + v.dikte / 2) return true; return v.punten.length === 1 && afstand(p, v.punten[0]) <= t; }
  if (v.soort === 'pijl') return totLijn(p, v.punten[0], v.punten[1]) <= t + v.dikte / 2;
  const [x0, y0, x1, y1] = kader(v);
  return p[0] >= x0 - t && p[0] <= x1 + t && p[1] >= y0 - t && p[1] <= y1 + t;
}
// Bolletjes om aan te trekken: de twee punten van een pijl, cirkel of vierkant.
const grepen = (v) => (v.soort === 'pen' ? [] : v.punten);

function tekenVorm(ctx, v) {
  ctx.strokeStyle = v.kleur; ctx.fillStyle = v.kleur; ctx.lineWidth = v.dikte; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // Een zachte schaduw maakt wit en geel leesbaar op een lichte foto.
  ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = v.dikte * 0.6;
  const [a, b] = v.punten;
  ctx.beginPath();
  if (v.soort === 'pen') {
    ctx.moveTo(a[0], a[1]);
    if (v.punten.length === 1) ctx.lineTo(a[0] + 0.1, a[1] + 0.1);
    for (let i = 1; i < v.punten.length; i += 1) ctx.lineTo(v.punten[i][0], v.punten[i][1]);
    ctx.stroke();
  } else if (v.soort === 'pijl') {
    const hoek = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const kop = Math.max(v.dikte * 4, 18);
    ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0] - Math.cos(hoek) * kop * 0.6, b[1] - Math.sin(hoek) * kop * 0.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(b[0], b[1]);
    ctx.lineTo(b[0] - Math.cos(hoek - 0.45) * kop, b[1] - Math.sin(hoek - 0.45) * kop);
    ctx.lineTo(b[0] - Math.cos(hoek + 0.45) * kop, b[1] - Math.sin(hoek + 0.45) * kop);
    ctx.closePath(); ctx.fill();
  } else if (v.soort === 'cirkel') {
    ctx.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.max(1, Math.abs(b[0] - a[0]) / 2), Math.max(1, Math.abs(b[1] - a[1]) / 2), 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.rect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
    ctx.stroke();
  }
  ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
}

export default function FotoTekenen({ bron, onKlaar, onSluit }) {
  const { sluit, weg } = useEigenScherm(onSluit);
  const vlak = useRef(null); const canvas = useRef(null);
  const beeld = useRef(null);
  const vormen = useRef([]);
  const [geschiedenis, setGeschiedenis] = useState({ terug: [], vooruit: [] });
  const [gekozen, setGekozen] = useState(null); // id
  const gekozenRef = useRef(null); gekozenRef.current = gekozen;
  const [gereedschap, setGereedschapSt] = useState(() => lees().g || 'pijl');
  const [kleur, setKleurSt] = useState(() => lees().k || KLEUREN[0][0]);
  const [dik, setDikSt] = useState(() => !!lees().d);
  const [zicht, setZicht] = useState({ s: 1, x: 0, y: 0 });
  const zichtRef = useRef(zicht); zichtRef.current = zicht;
  const [maat, setMaat] = useState(null); // weergavegrootte van het canvas in px
  const [fout, setFout] = useState('');
  const [bezig, setBezig] = useState(false);
  const [hint, setHint] = useState(true);
  const [, tik] = useState(0); // knoppen bijwerken als de vormen wijzigen
  const vingers = useRef(new Map());
  const gebaar = useRef(null);
  const instRef = useRef({}); instRef.current = { gereedschap, kleur, dik };
  const bewaarInst = (x) => { try { localStorage.setItem(GEREEDSCHAP, JSON.stringify({ g: gereedschap, k: kleur, d: dik, ...x })); } catch { /* */ } };

  // ---------- Tekenen ----------
  const teken = useCallback((metKeuze = true) => {
    const c = canvas.current; const img = beeld.current; if (!c || !img) return;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, c.width, c.height);
    for (const v of vormen.current) tekenVorm(ctx, v);
    const g = metKeuze && vormen.current.find((v) => v.id === gekozenRef.current);
    if (g) {
      // Gekozen vorm: stippellijn rond en bolletjes om aan te trekken (niet in de bewaarde foto).
      const k = c.width / (c.getBoundingClientRect().width || c.width);
      const [x0, y0, x1, y1] = kader(g); const m = 10 * k;
      ctx.save(); ctx.setLineDash([8 * k, 6 * k]); ctx.lineWidth = 2 * k; ctx.strokeStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 3 * k;
      ctx.strokeRect(x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m); ctx.restore();
      for (const p of grepen(g)) { ctx.beginPath(); ctx.arc(p[0], p[1], 11 * k, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 3 * k; ctx.strokeStyle = '#d94b06'; ctx.stroke(); }
    }
  }, []);
  const frame = useRef(0);
  const herteken = useCallback(() => { cancelAnimationFrame(frame.current); frame.current = requestAnimationFrame(() => teken()); }, [teken]);
  useEffect(() => { herteken(); }, [gekozen, herteken]);

  // ---------- Foto laden (via fetch, zonder gedoe met caches of herkomst) en passen in het vlak ----------
  const pas = useCallback(() => {
    const c = canvas.current; const v = vlak.current; if (!c || !v || !c.width || !beeld.current) return;
    const w = v.clientWidth - 16; const h = v.clientHeight - 16;
    const s = Math.min(w / c.width, h / c.height);
    const mw = Math.max(1, Math.round(c.width * s)); const mh = Math.max(1, Math.round(c.height * s));
    setMaat({ w: mw, h: mh, ox: Math.round((v.clientWidth - mw) / 2), oy: Math.round((v.clientHeight - mh) / 2) });
  }, []);
  useEffect(() => {
    let gestopt = false; let url = null;
    (async () => {
      try {
        const r = await fetch(bron, { credentials: 'same-origin' });
        if (!r.ok) throw new Error(`De foto kon niet geladen worden (${r.status}).`);
        url = URL.createObjectURL(await r.blob());
        const img = new Image();
        await new Promise((ok, nee) => { img.onload = ok; img.onerror = () => nee(new Error('De foto kon niet geladen worden.')); img.src = url; });
        if (gestopt) return;
        const s = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
        const c = canvas.current; c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
        beeld.current = img; pas(); teken();
      } catch (e) { if (!gestopt) setFout(String(e?.message || e)); }
    })();
    window.addEventListener('resize', pas);
    return () => { gestopt = true; window.removeEventListener('resize', pas); if (url) URL.revokeObjectURL(url); };
  }, [bron, pas, teken]);
  useEffect(() => { herteken(); }, [maat, zicht, herteken]);

  // ---------- Geschiedenis ----------
  const vastleggen = (vorige) => { setGeschiedenis((g) => ({ terug: [...g.terug, vorige], vooruit: [] })); tik((n) => n + 1); };
  const ongedaan = () => {
    const g = geschiedenis; if (!g.terug.length) return;
    const nu = vormen.current; vormen.current = g.terug[g.terug.length - 1];
    setGeschiedenis({ terug: g.terug.slice(0, -1), vooruit: [...g.vooruit, nu] }); setGekozen(null); herteken();
  };
  const opnieuw = () => {
    const g = geschiedenis; if (!g.vooruit.length) return;
    const nu = vormen.current; vormen.current = g.vooruit[g.vooruit.length - 1];
    setGeschiedenis({ terug: [...g.terug, nu], vooruit: g.vooruit.slice(0, -1) }); setGekozen(null); herteken();
  };
  const wijzigGekozen = (patch) => {
    const id = gekozenRef.current; if (!id) return;
    const vorige = vormen.current; vormen.current = vorige.map((v) => (v.id === id ? { ...v, ...patch } : v)); vastleggen(vorige); herteken();
  };
  const wis = () => { const id = gekozenRef.current; if (!id) return; const vorige = vormen.current; vormen.current = vorige.filter((v) => v.id !== id); vastleggen(vorige); setGekozen(null); };

  // ---------- Aanraken ----------
  const dikte = (d) => { const c = canvas.current; return Math.max(4, Math.round(Math.max(c.width, c.height) * (d ? 0.02 : 0.009))); };
  const naarBeeld = (x, y) => { const c = canvas.current; const r = c.getBoundingClientRect(); return [(x - r.left) * (c.width / r.width), (y - r.top) * (c.height / r.height)]; };
  const perPixel = () => { const c = canvas.current; return c.width / c.getBoundingClientRect().width; };
  const vlakPunt = (x, y) => { const r = vlak.current.getBoundingClientRect(); return [x - r.left, y - r.top]; };

  const neer = (e) => {
    if (!beeld.current || e.target.closest?.('button')) return;
    e.preventDefault();
    vlak.current.setPointerCapture?.(e.pointerId);
    vingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (vingers.current.size === 2) {
      // Tweede vinger: zoomen. Wat de eerste vinger begon, valt weg.
      if (gebaar.current?.vorige) { vormen.current = gebaar.current.vorige; herteken(); }
      const [p, q] = [...vingers.current.values()];
      gebaar.current = { soort: 'zoom', d0: afstand(p, q), m0: vlakPunt((p[0] + q[0]) / 2, (p[1] + q[1]) / 2), z0: { ...zichtRef.current } };
      return;
    }
    if (vingers.current.size > 2) return;
    setHint(false);
    const pt = naarBeeld(e.clientX, e.clientY); const t = 18 * perPixel();
    const g = vormen.current.find((v) => v.id === gekozenRef.current);
    if (g) {
      const h = grepen(g).findIndex((p) => afstand(p, pt) <= t * 1.4);
      if (h >= 0) { gebaar.current = { soort: 'greep', h, id: g.id, vorige: vormen.current }; return; }
      if (raakt(g, pt, t)) { gebaar.current = { soort: 'verplaats', id: g.id, start: pt, orig: g, vorige: vormen.current, bewogen: false }; return; }
    }
    gebaar.current = { soort: 'nieuw', start: pt, scherm: [e.clientX, e.clientY], id: null, vorige: null };
  };
  const beweeg = (e) => {
    if (!vingers.current.has(e.pointerId)) return;
    e.preventDefault();
    vingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    const gb = gebaar.current; if (!gb) return;
    if (gb.soort === 'zoom') {
      if (vingers.current.size < 2) return;
      const [p, q] = [...vingers.current.values()];
      const s = Math.max(1, Math.min(6, gb.z0.s * (afstand(p, q) / (gb.d0 || 1))));
      const m = vlakPunt((p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
      // Het punt onder het midden van de vingers blijft onder de vingers.
      const o = [maat?.ox || 0, maat?.oy || 0];
      const bx = (gb.m0[0] - o[0] - gb.z0.x) / gb.z0.s; const by = (gb.m0[1] - o[1] - gb.z0.y) / gb.z0.s;
      setZicht(s <= 1.01 ? { s: 1, x: 0, y: 0 } : { s, x: m[0] - o[0] - bx * s, y: m[1] - o[1] - by * s });
      return;
    }
    const pt = naarBeeld(e.clientX, e.clientY);
    const { gereedschap: gr, kleur: kl, dik: dk } = instRef.current;
    if (gb.soort === 'nieuw') {
      if (!gb.id) {
        if (afstand([e.clientX, e.clientY], gb.scherm) < 6) return;
        gb.id = `v${Date.now()}${Math.random().toString(36).slice(2, 5)}`; gb.vorige = vormen.current;
        vormen.current = [...vormen.current, { id: gb.id, soort: gr, kleur: kl, dikte: dikte(dk), punten: [gb.start, pt] }];
        if (gekozenRef.current) setGekozen(null);
      } else {
        vormen.current = vormen.current.map((v) => (v.id === gb.id ? { ...v, punten: v.soort === 'pen' ? [...v.punten, pt] : [v.punten[0], pt] } : v));
      }
      herteken(); return;
    }
    if (gb.soort === 'verplaats') {
      const dx = pt[0] - gb.start[0]; const dy = pt[1] - gb.start[1];
      if (Math.abs(dx) + Math.abs(dy) > 2) gb.bewogen = true;
      vormen.current = vormen.current.map((v) => (v.id === gb.id ? { ...v, punten: gb.orig.punten.map((p) => [p[0] + dx, p[1] + dy]) } : v));
      herteken(); return;
    }
    if (gb.soort === 'greep') {
      vormen.current = vormen.current.map((v) => (v.id === gb.id ? { ...v, punten: v.punten.map((p, i) => (i === gb.h ? pt : p)) } : v));
      herteken();
    }
  };
  const op = (e) => {
    if (!vingers.current.has(e.pointerId)) return;
    vingers.current.delete(e.pointerId);
    const gb = gebaar.current; if (!gb) return;
    if (gb.soort === 'zoom') { if (vingers.current.size === 0) gebaar.current = null; return; }
    gebaar.current = null;
    if (gb.soort === 'nieuw') {
      if (gb.id) {
        vastleggen(gb.vorige);
        const v = vormen.current.find((x) => x.id === gb.id);
        // Een vorm meteen kiezen, zodat je hem kan bijstellen. Een penlijn niet: dan teken je gewoon verder.
        if (v && v.soort !== 'pen') setGekozen(v.id); else herteken();
      } else {
        // Tik: de bovenste vorm onder de vinger kiezen, of niets.
        const t = 18 * perPixel();
        const raak = [...vormen.current].reverse().find((v) => raakt(v, gb.start, t));
        setGekozen(raak ? raak.id : null);
      }
      return;
    }
    if (gb.soort === 'verplaats' && !gb.bewogen) { herteken(); return; }
    vastleggen(gb.vorige); herteken();
  };

  const kiesGereedschap = (x) => { setGereedschapSt(x); setGekozen(null); bewaarInst({ g: x }); };
  const kiesKleur = (x) => { setKleurSt(x); bewaarInst({ k: x }); if (gekozenRef.current) wijzigGekozen({ kleur: x }); };
  const kiesDik = (x) => { setDikSt(x); bewaarInst({ d: x }); if (gekozenRef.current) wijzigGekozen({ dikte: dikte(x) }); };

  const bewaar = async () => {
    if (!vormen.current.length) { sluit(); return; }
    setBezig(true); setFout('');
    try {
      teken(false); // zonder stippellijn en bolletjes
      const blob = await new Promise((ok, nee) => canvas.current.toBlob((b) => (b ? ok(b) : nee(new Error('de foto kon niet gemaakt worden'))), 'image/jpeg', 0.86));
      await onKlaar(blob);
      weg();
    } catch (err) {
      setFout(`Niet bewaard: ${String(err?.message || err)}. Je tekening staat er nog; probeer opnieuw.`);
      herteken();
    } finally { setBezig(false); }
  };

  const g = vormen.current.find((v) => v.id === gekozen);
  return (
    <div className="ed ed-scherm ed-teken" role="dialog" aria-modal="true" aria-label="Tekenen op de foto">
      <header className="ed-balk donker">
        <button type="button" className="ed-terug" onClick={sluit}><Icoon naam="chevronlinks" maat={24} />Annuleren</button>
        <span className="vul" />
        <button type="button" className="ed-ic" aria-label="Ongedaan maken" disabled={!geschiedenis.terug.length} onClick={ongedaan}><Icoon naam="ongedaan" maat={22} /></button>
        <button type="button" className="ed-ic" aria-label="Opnieuw" disabled={!geschiedenis.vooruit.length} onClick={opnieuw}><Icoon naam="opnieuw" maat={22} /></button>
        <button type="button" className="ed-bewaarknop" disabled={bezig || !maat} onClick={bewaar}>{bezig ? 'Bewaren…' : 'Klaar'}</button>
      </header>
      <div className="ed-tekenvlak" ref={vlak} onPointerDown={neer} onPointerMove={beweeg} onPointerUp={op} onPointerCancel={op}>
        <div className="laag" style={{ left: maat?.ox || 0, top: maat?.oy || 0, transform: `translate(${zicht.x}px, ${zicht.y}px) scale(${zicht.s})` }}>
          <canvas ref={canvas} style={maat ? { width: maat.w, height: maat.h } : { visibility: 'hidden', width: 1, height: 1 }} aria-label="Foto om op te tekenen" />
        </div>
        {fout && <div className="ed-tekenfout" role="alert">{fout}</div>}
        {!fout && !maat && <div className="ed-tekenhint">Foto laden…</div>}
        {!fout && maat && hint && <div className="ed-tekenhint">Eén vinger tekent · twee vingers zoomen · tik op een vorm om hem te verschuiven</div>}
        {zicht.s > 1 && <button type="button" className="ed-zoomterug" onClick={() => setZicht({ s: 1, x: 0, y: 0 })}>Hele foto</button>}
      </div>
      <div className="ed-tekenpaneel">
        {g ? (
          <div className="rij gekozen">
            <span>{NAAM[g.soort]} gekozen · versleep of trek aan de bolletjes</span><span className="vul" />
            <button type="button" className="ed-pilknop rood" onClick={wis}><Icoon naam="prullenbak" maat={18} />Wissen</button>
            <button type="button" className="ed-pilknop" onClick={() => setGekozen(null)}>OK</button>
          </div>
        ) : (
          <div className="rij" role="group" aria-label="Gereedschap">
            {Object.keys(SVG).map((k) => <button key={k} type="button" className={`gereedschap${gereedschap === k ? ' aan' : ''}`} aria-pressed={gereedschap === k} onClick={() => kiesGereedschap(k)}><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">{SVG[k]}</svg><span>{NAAM[k]}</span></button>)}
          </div>
        )}
        <div className="rij" role="group" aria-label="Kleur en dikte">
          {KLEUREN.map(([k, n]) => <button key={k} type="button" className={`kleur${(g ? g.kleur : kleur) === k ? ' aan' : ''}`} style={{ background: k }} aria-label={n} aria-pressed={(g ? g.kleur : kleur) === k} onClick={() => kiesKleur(k)} />)}
          <span className="vul" />
          <button type="button" className={`dikte${!dik ? ' aan' : ''}`} aria-pressed={!dik} aria-label="Dunne lijn" onClick={() => kiesDik(false)}><i style={{ width: 6, height: 6 }} /></button>
          <button type="button" className={`dikte${dik ? ' aan' : ''}`} aria-pressed={dik} aria-label="Dikke lijn" onClick={() => kiesDik(true)}><i style={{ width: 14, height: 14 }} /></button>
        </div>
      </div>
    </div>
  );
}
