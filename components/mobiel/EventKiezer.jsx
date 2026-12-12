'use client';

// Eventkiezer als uitklapmenu (zoals in Plandesk): grijs veld met het event, eronder de lijst.
// Eerst de events die nog komen of bezig zijn, daarna de voorbije. Zoeken vanaf een handvol plannen.
import { useEffect, useMemo, useRef, useState } from 'react';
import { maps } from '../maps/db';
import { Icoon } from '../maps/iconen';

const BEWAAR = 'fm-mob-start';
const lees = () => { try { return JSON.parse(localStorage.getItem(BEWAAR) || 'null'); } catch { return null; } };
const datum = (d) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' }) : '');

export default function EventKiezer({ planId, naam, kleur, onKies }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(() => lees());
  const [zoek, setZoek] = useState('');
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    Promise.all([
      maps().from('events').select('id, naam, datum, einddatum, plek, kleur').order('datum', { ascending: true }),
      maps().from('plannen').select('id, naam, editie_naam, event_id, locatie, updated_at').is('verwijderd_op', null).order('updated_at', { ascending: false }),
    ]).then(([e, p]) => { if (!e.error && !p.error) { const d = { e: e.data, p: p.data }; setData(d); try { localStorage.setItem(BEWAAR, JSON.stringify(d)); } catch { /* */ } } }, () => {});
    const buiten = (ev) => { if (ref.current && !ref.current.contains(ev.target)) setOpen(false); };
    const esc = (ev) => { if (ev.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', buiten); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', buiten); document.removeEventListener('keydown', esc); };
  }, [open]);

  const groepen = useMemo(() => {
    const ev = new Map((data?.e || []).map((e) => [e.id, e]));
    const vandaag = new Date().toISOString().slice(0, 10);
    const z = zoek.trim().toLowerCase();
    const per = new Map();
    for (const p of data?.p || []) {
      const e = ev.get(p.event_id) || null;
      if (z && !`${p.naam} ${p.editie_naam || ''} ${p.locatie || ''} ${e?.naam || ''}`.toLowerCase().includes(z)) continue;
      const k = e?.id || '';
      if (!per.has(k)) per.set(k, { e, plannen: [] });
      per.get(k).plannen.push(p);
    }
    const lijst = [...per.values()];
    const eind = (g) => g.e?.einddatum || g.e?.datum || '';
    const komend = lijst.filter((g) => g.e && eind(g) >= vandaag).sort((a, b) => (a.e.datum || '').localeCompare(b.e.datum || ''));
    const voorbij = lijst.filter((g) => g.e && eind(g) < vandaag).sort((a, b) => eind(b).localeCompare(eind(a)));
    const zonder = lijst.filter((g) => !g.e);
    return { komend, voorbij, zonder, aantal: (data?.p || []).length };
  }, [data, zoek]);

  const Groep = ({ g }) => (
    <div className="ed-kies-groep">
      {g.e && <div className="ed-kies-ev"><span className="stip" style={{ background: g.e.kleur || '#d94b06' }} />{g.e.naam}<small>{datum(g.e.datum)}</small></div>}
      {g.plannen.map((p) => (
        <button key={p.id} type="button" role="option" aria-selected={p.id === planId} className={p.id === planId ? 'aan' : ''} onClick={() => { setOpen(false); setZoek(''); onKies(p.id); }}>
          <span className="t"><b>{p.naam}</b>{(p.editie_naam || p.locatie) && <small>{[p.editie_naam, p.locatie].filter(Boolean).join(' · ')}</small>}</span>
          {p.id === planId && <Icoon naam="vink" maat={18} />}
        </button>
      ))}
    </div>
  );

  return (
    <div className="ed-kiezer" ref={ref}>
      <button type="button" className="ed-kies-veld" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="stip" style={{ background: kleur || '#d94b06' }} />
        <span className="naam">{naam || 'Kies een event'}</span>
        <span className={`pijl${open ? ' op' : ''}`} aria-hidden="true"><Icoon naam="chevronomlaag" maat={14} /></span>
      </button>
      {open && (
        <div className="ed-kies-lijst" role="listbox" aria-label="Events">
          {groepen.aantal > 5 && <label className="ed-kies-zoek"><Icoon naam="zoek" maat={18} /><input type="search" autoFocus placeholder="Zoek een event of plan" value={zoek} onChange={(e) => setZoek(e.target.value)} aria-label="Zoeken" /></label>}
          {groepen.komend.length > 0 && <div className="ed-kies-kop">Komend en bezig</div>}
          {groepen.komend.map((g) => <Groep key={g.e.id} g={g} />)}
          {groepen.voorbij.length > 0 && <div className="ed-kies-kop">Voorbij</div>}
          {groepen.voorbij.map((g) => <Groep key={g.e.id} g={g} />)}
          {groepen.zonder.length > 0 && <><div className="ed-kies-kop">Zonder event</div><Groep g={groepen.zonder[0]} /></>}
          {!groepen.komend.length && !groepen.voorbij.length && !groepen.zonder.length && <p className="ed-stil" style={{ padding: '12px 14px', margin: 0 }}>{data ? 'Niets gevonden.' : 'Laden…'}</p>}
        </div>
      )}
    </div>
  );
}
