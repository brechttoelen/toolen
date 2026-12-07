'use client';

// Tabs van een deellink zonder kaart: Planning en Locaties. Alleen lezen, altijd de laatste stand.
// "Op de kaart" en "Locatie" springen naar de tab Plan of Locaties van dezelfde link.
import { useEffect, useMemo, useState } from 'react';
import { sb } from './db';
import { SkeletRijen } from '../Skelet';
import { dagNaam, canoniek, sleutel, volgorde, label, uurKort, datumVan, dagLijst } from '../fiche/dagen';
import { locaties, functieVan, plekIndex, plekVanTaak, urenTaak, urenOp, beschikbaarheidVan, samenOpen, groepeerUren, spanTekst } from '../fiche/locaties';

const T = {
  nl: { alles: 'Alles', soort: 'Soort', alleSoorten: 'Alle soorten', kaart: 'Op de kaart', locatie: 'Locatie', weg: 'Deze link bestaat niet of is ingetrokken.', leeg: 'Niets gepland.', gebouw: 'Gebouw', besch: 'Beschikbaar', open: 'Open', ruimtes: 'Ruimtes', geenUren: 'Geen openingsuren', binnen: 'Binnenplan', contact: 'Contactpersonen', planning: 'Planning', vanaf: 'Vanaf', tot: 'tot', bellen: 'Bellen', mailen: 'Mailen', uitbater: 'Uitbater' },
  fr: { alles: 'Tout', soort: 'Type', alleSoorten: 'Tous les types', kaart: 'Sur la carte', locatie: 'Lieu', weg: "Ce lien n'existe pas ou a été retiré.", leeg: 'Rien de prévu.', gebouw: 'Bâtiment', besch: 'Disponible', open: 'Ouvert', ruimtes: 'Salles', geenUren: "Pas d'horaires", binnen: 'Plan intérieur', contact: 'Contacts', planning: 'Planning', vanaf: 'À partir de', tot: "jusqu'à", bellen: 'Appeler', mailen: 'E-mail', uitbater: 'Exploitant' },
  en: { alles: 'All', soort: 'Type', alleSoorten: 'All types', kaart: 'On the map', locatie: 'Location', weg: 'This link does not exist or was withdrawn.', leeg: 'Nothing planned.', gebouw: 'Building', besch: 'Available', open: 'Open', ruimtes: 'Rooms', geenUren: 'No opening hours', binnen: 'Floor plan', contact: 'Contacts', planning: 'Planning', vanaf: 'From', tot: 'until', bellen: 'Call', mailen: 'Email', uitbater: 'Operator' },
};
const telLink = (t) => `tel:${String(t).replace(/[^+\d]/g, '')}`;

// ---------- Planning ----------
export function DeelPlanning({ token, deel, taal = 'nl', onKaart = null, onLocatie = null }) {
  const t = T[taal] || T.nl;
  const [d, setD] = useState(undefined);
  const [dag, setDag] = useState('');
  const [soort, setSoort] = useState('');
  useEffect(() => { sb().schema('maps').rpc('deel_link_planning', { p_token: token, p_deel: deel }).then(({ data }) => setD(data || null), () => setD(null)); }, [token, deel]);
  const plan = d?.plan || {};
  const rijen = useMemo(() => (d?.momenten || []).map((m) => {
    const c = canoniek(plan, m.anker, m.dag);
    return { ...m, c, k: sleutel(c.anker, c.dag), lab: m.label || (m.soort === 'levering' ? 'Levering' : m.soort === 'ophaling' ? 'Ophaling' : 'Taak') };
  }), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  if (d === undefined) return <main className="dl-blad"><SkeletRijen rijen={8} kolommen={[110, '1fr', 140]} /></main>;
  if (!d) return <main className="dl-blad"><p>{t.weg}</p></main>;
  const dagen = [...new Map(rijen.map((r) => [r.k, r.c])).values()].sort((a, b) => volgorde(plan, a, b));
  const soorten = [...new Set(rijen.map((r) => r.lab))].sort((a, b) => a.localeCompare(b, 'nl'));
  const zicht = rijen.filter((r) => (!dag || r.k === dag) && (!soort || r.lab === soort));
  const perDag = dagen.map((c) => ({ c, k: sleutel(c.anker, c.dag), rijen: zicht.filter((r) => r.k === sleutel(c.anker, c.dag)).sort((a, b) => (uurKort(a.uur_van) || '99').localeCompare(uurKort(b.uur_van) || '99')) })).filter((g) => g.rijen.length);
  const kort = (c) => dagNaam(plan, c.anker, c.dag).split(' ').slice(0, 2).join(' ');
  return (
    <main className="dl-blad">
      <div className="dl-filters">
        <div className="dl-seg" role="group" aria-label="Dag">
          <button aria-pressed={!dag} className={!dag ? 'aan' : ''} onClick={() => setDag('')}>{t.alles}</button>
          {dagen.map((c) => { const k = sleutel(c.anker, c.dag); return <button key={k} aria-pressed={dag === k} className={dag === k ? 'aan' : ''} onClick={() => setDag(k)}>{kort(c)}</button>; })}
        </div>
        <span style={{ flex: 1 }} />
        {soorten.length > 1 && <label className="dl-soort"><span>{t.soort}</span><select value={soort} onChange={(e) => setSoort(e.target.value)}><option value="">{t.alleSoorten}</option>{soorten.map((s) => <option key={s}>{s}</option>)}</select></label>}
      </div>
      {!perDag.length && <p className="dl-leeg">{t.leeg}</p>}
      {perDag.map((g) => (
        <section key={g.k} className="dl-dag">
          <h2><b>{dagNaam(plan, g.c.anker, g.c.dag)}</b><span>{label(plan, g.c.anker, g.c.dag)}</span></h2>
          {g.rijen.map((r) => {
            const uur = [uurKort(r.uur_van), uurKort(r.uur_tot)].filter(Boolean).join('–');
            return (
              <div key={r.id} className="dl-prij">
                <b className="uur">{uur || '–'}</b>
                <span className="wat"><span>{r.titel || r.wat || r.lab}</span>{(r.waar || r.wie) && <small>{[r.waar, r.wie].filter(Boolean).join(' · ')}</small>}</span>
                <span className="lab">{r.lab}</span>
                <span className="naar">
                  {onLocatie && r.locatie && <button onClick={() => onLocatie(r.locatie)}>{t.locatie}</button>}
                  {onKaart && r.item_ids?.length > 0 && <button onClick={() => onKaart(r.item_ids)}>{t.kaart}</button>}
                </span>
              </div>
            );
          })}
        </section>
      ))}
    </main>
  );
}

// ---------- Locaties ----------
const kortDag = (plan, c) => dagNaam(plan, c.anker, c.dag).split(' ')[0];
const tijd = (plan, c) => { const dt = datumVan(plan, c.anker, c.dag); return dt ? dt.getTime() : (c.anker === 'einde' ? 1e6 : 0) + c.dag; };
const contactenVan = (l) => (Array.isArray(l?.contacten) ? l.contacten : Object.entries(l?.rollen || {}).map(([p, rol]) => ({ p, rol })));

export function DeelLocaties({ token, deel, taal = 'nl', open: startOpen = null, onKaart = null }) {
  const t = T[taal] || T.nl;
  const [d, setD] = useState(undefined);
  const [open, setOpen] = useState(startOpen);
  useEffect(() => { setOpen(startOpen); }, [startOpen]);
  useEffect(() => { sb().schema('maps').rpc('deel_link_locaties', { p_token: token, p_deel: deel }).then(({ data }) => setD(data || null), () => setD(null)); }, [token, deel]);
  const plan = useMemo(() => (d ? { ...d.plan, instellingen: { locaties: d.locaties || [] } } : null), [d]);
  const locs = useMemo(() => (plan ? locaties(plan, d.items || []) : []), [plan]); // eslint-disable-line react-hooks/exhaustive-deps
  const idx = useMemo(() => plekIndex(locs), [locs]);
  const taken = d?.taken || []; const tdagen = d?.dagen || []; const kop = d?.koppelingen || [];
  const perLoc = useMemo(() => {
    const m = new Map(locs.map((l) => [l.id, []])); const tm = new Map(taken.map((x) => [x.id, x]));
    for (const x of tdagen) {
      const tk = tm.get(x.taak_id); if (!tk || tk.openingsuren) continue;
      const p = plekVanTaak(tk, idx, kop); if (!p) continue;
      const c = canoniek(plan, x.anker, x.dag);
      m.get(p.loc.id)?.push({ t: tk, c, van: uurKort(x.uur_van), tot: uurKort(x.uur_tot), plek: p, ms: tijd(plan, c) });
    }
    for (const l of m.values()) l.sort((a, b) => a.ms - b.ms || (a.van || '99').localeCompare(b.van || '99'));
    return m;
  }, [locs, taken, tdagen, idx, kop, plan]);
  if (d === undefined) return <main className="dl-blad"><SkeletRijen rijen={4} kolommen={['1fr', 160, 160, '1fr']} /></main>;
  if (!d) return <main className="dl-blad"><p>{t.weg}</p></main>;
  const tonen = d.tonen || {};
  const uren = (key, c) => urenOp(plan, urenTaak(taken, key), tdagen, c.anker, c.dag);
  const keys = new Set(locs.flatMap((l) => [l.key, ...l.ruimtes.map((r) => r.key)]));
  const gebruikt = tdagen.filter((x) => { const tk = taken.find((y) => y.id === x.taak_id); return tk?.openingsuren && keys.has(tk.locatie); });
  const urenDagen = dagLijst(plan, gebruikt);
  const openOp = (l, c) => samenOpen([uren(l.key, c), ...l.ruimtes.map((r) => uren(r.key, c))]);
  const moment = (m) => (m ? `${dagNaam(plan, m.c.anker, m.c.dag)}${m.uur ? ` ${m.uur}` : ''}` : '');
  const pm = new Map((d.personen || []).map((p) => [p.id, p]));
  const fm = new Map((d.firmas || []).map((x) => [x.id, x.naam]));
  return (
    <main className="dl-blad">
      <div className="dl-lclijst">
        <div className="dl-lcrij kop"><span>{t.gebouw}</span>{tonen.beschikbaarheid !== false && <span>{t.besch}</span>}{tonen.uren !== false && <span>{t.open}</span>}{tonen.ruimtes !== false && <span>{t.ruimtes}</span>}</div>
        {locs.map((l) => {
          const it = perLoc.get(l.id) || [];
          const b = beschikbaarheidVan(l, it).find((g) => !g.wat);
          const ur = groepeerUren(urenDagen.map((c) => ({ kort: kortDag(plan, c), o: openOp(l, c) })));
          const rs = l.ruimtes.filter((r) => functieVan(r) || tonen.ruimtes !== false);
          const isOpen = open === l.id;
          const cs = contactenVan(l).map((c) => ({ ...c, p: pm.get(c.p) })).filter((c) => c.p);
          const planning = it.filter((x) => !/beschikbaar/i.test(`${x.t.soort || ''} ${x.t.titel || ''}`));
          return (
            <div key={l.id} className={`dl-lcblok${isOpen ? ' open' : ''}`}>
              <div className="dl-lcrij">
                <span className="gb">
                  <button className="naam" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : l.id)}><b>{l.naam}</b></button>
                  {l.soort && <small>{l.soort}</small>}
                  {onKaart && l.item_id && <span className="naar"><button onClick={() => onKaart([l.item_id])}>{t.kaart}</button>{l.bron === 'plan' && <button onClick={() => onKaart([l.item_id], l.item_id)}>{t.binnen}</button>}</span>}
                </span>
                {tonen.beschikbaarheid !== false && <span className="tx">{b ? (b.start && b.eind ? `${moment(b.start)}\n${t.tot} ${moment(b.eind)}` : b.start ? `${t.vanaf} ${moment(b.start)}` : `${t.tot} ${moment(b.eind)}`) : '–'}</span>}
                {tonen.uren !== false && <span className="tx">{ur.length ? ur.map((g) => <span key={g.dagen} className="ur"><span>{g.dagen}</span>{g.uren}</span>) : <i>{t.geenUren}</i>}</span>}
                {tonen.ruimtes !== false && <span className="rm">{rs.map((r) => <span key={r.key}><span>{r.naam}</span>{functieVan(r) && <b>{functieVan(r)}</b>}</span>)}</span>}
              </div>
              {isOpen && (
                <div className="dl-lcdetail">
                  {l.adres && <p>{l.adres}{l.firma_id && fm.get(l.firma_id) ? ` · ${t.uitbater} ${fm.get(l.firma_id)}` : ''}</p>}
                  {tonen.uren !== false && urenDagen.length > 0 && (
                    <table className="dl-uren">
                      <thead><tr><th />{urenDagen.map((c) => <th key={sleutel(c.anker, c.dag)}>{dagNaam(plan, c.anker, c.dag)}</th>)}</tr></thead>
                      <tbody>
                        {[{ key: l.key, naam: l.naam }, ...l.ruimtes].filter((r) => urenDagen.some((c) => uren(r.key, c))).map((r) => (
                          <tr key={r.key}><th>{r.naam}</th>{urenDagen.map((c) => <td key={sleutel(c.anker, c.dag)}>{spanTekst(uren(r.key, c)) || '–'}</td>)}</tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {cs.length > 0 && (
                    <div className="dl-lcsectie"><h3>{t.contact}</h3>
                      {cs.map((c) => (
                        <div key={c.p.id} className="dl-crij"><b>{c.p.naam}</b><span>{[c.rol, c.p.functie].filter(Boolean).join(' · ')}</span>
                          <span className="naar">{c.p.telefoon && <a href={telLink(c.p.telefoon)}>{t.bellen}</a>}{c.p.email && <a href={`mailto:${c.p.email}`}>{t.mailen}</a>}</span></div>
                      ))}
                    </div>
                  )}
                  {tonen.planning !== false && planning.length > 0 && (
                    <div className="dl-lcsectie"><h3>{t.planning}</h3>
                      {planning.map((x, i) => (
                        <div key={`${x.t.id}${i}`} className="dl-prij"><b className="uur">{[x.van, x.tot].filter(Boolean).join('–') || '–'}</b>
                          <span className="wat"><span>{x.t.titel}</span><small>{[dagNaam(plan, x.c.anker, x.c.dag), x.plek?.ruimte?.naam].filter(Boolean).join(' · ')}</small></span>
                          <span className="lab">{x.t.soort || ''}</span><span /></div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </main>
  );
}
