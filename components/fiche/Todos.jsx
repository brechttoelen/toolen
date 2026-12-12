'use client';

// To-do's (meldingen van het terrein, ook gemaakt in de app) in de planning op de computer.
// Tabel maps.opmerkingen; afvinken via rpc todo_status (zelfde rechten als in de app).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { maps, foutTekst, publiekeUrl } from '../maps/db';
import { Icoon } from '../maps/iconen';
import { Keuze, Zoek, Seg, Paneel, Bewaarveld } from './gedeeld';
import { opId } from './data';
import { bevestig } from '../maps/dialoog';

const VELDEN = 'id, tekst, auteur_id, auteur_naam, status, punt, item_id, plan_id, taak_id, voor_persoon_id, foto_pad, foto_paden, dag, klaar_op, created_at';
const fotosVan = (o) => (o?.foto_paden?.length ? o.foto_paden : o?.foto_pad ? [o.foto_pad] : []);
const wanneer = (t) => new Date(t).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const dagKort = (d) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' }) : '');
const naamVan = (p) => p?.display_name || String(p?.email || '').replace(/@.*/, '') || 'Collega';

export function useTodos({ f, actief }) {
  const [lijst, setLijst] = useState(null);
  const [zoek, setZoek] = useState(''); const [wie, setWie] = useState(null); const [toon, setToon] = useState('open');
  const [open, setOpen] = useState(null); const [nieuw, setNieuw] = useState(false);
  const persMap = useMemo(() => opId(f.d.personen || []), [f.d.personen]);
  const ikIds = useMemo(() => new Set((f.d.personen || []).filter((p) => p.user_id && p.user_id === f.profiel?.id).map((p) => p.id)), [f.d.personen, f.profiel]);
  const laad = useCallback(async () => {
    const r = await maps().from('opmerkingen').select(VELDEN).eq('plan_id', f.plan.id).order('created_at', { ascending: false }).limit(500);
    if (r.error) { f.meld(foutTekst(r.error)); setLijst([]); return; }
    setLijst(r.data || []);
  }, [f.plan.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (actief) laad(); }, [actief, laad]);
  const zet = (o) => setLijst((l) => (l || []).some((x) => x.id === o.id) ? l.map((x) => (x.id === o.id ? o : x)) : [o, ...(l || [])]);
  const wijzig = async (o, patch) => {
    zet({ ...o, ...patch });
    const r = await maps().from('opmerkingen').update(patch).eq('id', o.id);
    if (r.error) { f.meld(foutTekst(r.error)); zet(o); }
  };
  const vink = async (o) => {
    const s = o.status === 'open' ? 'opgelost' : 'open';
    const r = await maps().rpc('todo_status', { p_id: o.id, p_status: s });
    if (r.error || r.data === false) { f.meld(r.error ? foutTekst(r.error) : 'Dit kan je niet afvinken.'); return; }
    zet({ ...o, status: s, klaar_op: s === 'opgelost' ? new Date().toISOString() : null });
  };
  const waarVan = (o) => { const it = o.item_id && (f.items || []).find((i) => i.id === o.item_id); return it ? it.naam || (f.elementen || []).find((e) => e.id === it.element_id)?.naam || 'Item op de kaart' : o.punt ? 'Plek op de kaart' : ''; };
  const taakVan = (o) => (f.d.taken || []).find((t) => t.id === o.taak_id)?.titel || '';

  const wieOpties = useMemo(() => {
    const team = new Set((f.d.site_rollen || []).map((r) => r.persoon_id)); for (const o of lijst || []) if (o.voor_persoon_id) team.add(o.voor_persoon_id);
    return [...(ikIds.size ? [{ id: 'ik', naam: 'Voor mij' }] : []), ...[...team].map((id) => persMap.get(id)).filter(Boolean).sort((a, b) => a.naam.localeCompare(b.naam, 'nl')).map((p) => ({ id: p.id, naam: p.naam, groep: 'Team' })), { id: 'team', naam: 'Voor het team (niemand apart)' }];
  }, [f.d.site_rollen, lijst, persMap, ikIds]);
  const q = zoek.trim().toLowerCase();
  const alle = lijst || [];
  const getoond = alle.filter((o) => (toon === 'open' ? o.status === 'open' : o.status !== 'open')
    && (!wie || (wie === 'ik' ? ikIds.has(o.voor_persoon_id) : wie === 'team' ? !o.voor_persoon_id : o.voor_persoon_id === wie))
    && (!q || `${o.tekst} ${o.auteur_naam || ''} ${persMap.get(o.voor_persoon_id)?.naam || ''} ${taakVan(o)} ${waarVan(o)}`.toLowerCase().includes(q)));
  const nOpen = alle.filter((o) => o.status === 'open').length;

  const knoppen = actief ? <>
    <Zoek waarde={zoek} onChange={setZoek} placeholder="Zoek to-do" />
    <Keuze waarde={wie} opties={wieOpties} label="Voor wie" leeg="Iedereen" placeholder="Iedereen" klasse="t-veld" style={{ width: 170 }} onChange={(v) => setWie(v || null)} />
    <Seg waarde={toon} onChange={setToon} label="Welke" opties={[['open', `Open · ${nOpen}`], ['klaar', 'Klaar']]} />
    <div className="pf-vul" />
    {f.schrijven && <button className="t-knop hoofd" onClick={() => setNieuw(true)}><Icoon naam="plus" maat={14} /> To-do</button>}
  </> : null;

  const oOpen = open && alle.find((o) => o.id === open);
  const inhoud = actief ? <>
    <div className="pf-tabvak pf-vbvak"><table className="pf-tabel pf-vbtabel">
      <colgroup><col style={{ width: 40 }} /><col /><col style={{ width: 130 }} /><col style={{ width: 160 }} /><col style={{ width: 190 }} /></colgroup>
      <tbody>
        {lijst === null && <tr><td colSpan={5} className="pf-leeg">Laden…</td></tr>}
        {lijst && !getoond.length && <tr><td colSpan={5} className="pf-leeg">{toon === 'open' ? 'Geen open to-do’s. Ze komen ook binnen via de app op het terrein (met foto).' : 'Nog niets afgevinkt.'}</td></tr>}
        {getoond.map((o) => {
          const klaar = o.status !== 'open'; const ft = fotosVan(o); const waar = waarVan(o); const taak = taakVan(o);
          return (
            <tr key={o.id} className={`pf-vbrij ${klaar ? 'klaar' : ''}`}>
              <td className="vink"><input type="checkbox" checked={klaar} onChange={() => vink(o)} aria-label="Afvinken" /></td>
              <td className="wat">
                <button className="pf-rijknop wat" onClick={() => setOpen(o.id)}>{o.tekst}</button>
                <span className="meta">
                  {ft.length > 0 && <span><Icoon naam="fotocamera" maat={12} />{ft.length}</span>}
                  {waar && <span><Icoon naam="locatie" maat={12} />{waar}</span>}
                  {taak && <span>bij {taak}</span>}
                </span>
              </td>
              <td className="dl">{o.dag ? <b>{dagKort(o.dag)}</b> : <span className="pf-stil">–</span>}</td>
              <td className="wie">{persMap.get(o.voor_persoon_id)?.naam || <span className="pf-stil">Team</span>}</td>
              <td className="thema">{o.auteur_naam || '?'}<small style={{ display: 'block', color: 'var(--t-tekst-3, #8A94A6)', fontSize: 12 }}>{wanneer(klaar && o.klaar_op ? o.klaar_op : o.created_at)}{klaar ? ' · klaar' : ''}</small></td>
            </tr>
          );
        })}
      </tbody>
    </table></div>
    {oOpen && <TodoPaneel f={f} o={oOpen} persMap={persMap} waar={waarVan(oOpen)} onSluit={() => setOpen(null)} onWijzig={wijzig} onVink={vink}
      onWis={async () => { if (!(await bevestig(`To-do "${oOpen.tekst}" verwijderen?`, { ok: 'Verwijderen', gevaar: true }))) return; const r = await maps().from('opmerkingen').delete().eq('id', oOpen.id); if (r.error) { f.meld(foutTekst(r.error)); return; } setLijst((l) => l.filter((x) => x.id !== oOpen.id)); setOpen(null); }}
      vorige={(() => { const i = getoond.findIndex((x) => x.id === oOpen.id); return i > 0 ? () => setOpen(getoond[i - 1].id) : null; })()}
      volgende={(() => { const i = getoond.findIndex((x) => x.id === oOpen.id); return i >= 0 && i < getoond.length - 1 ? () => setOpen(getoond[i + 1].id) : null; })()} />}
    {nieuw && <NieuwPaneel f={f} wieOpties={wieOpties.filter((x) => x.id !== 'ik' && x.id !== 'team')} vast={wie && wie !== 'ik' && wie !== 'team' ? wie : null} onSluit={() => setNieuw(false)} onKlaar={(o) => { zet(o); setNieuw(false); setOpen(o.id); }} />}
  </> : null;
  return { knoppen, inhoud, nOpen };
}

function persOpties(f) {
  const team = new Set((f.d.site_rollen || []).map((r) => r.persoon_id));
  return (f.d.personen || []).slice().sort((a, b) => (team.has(b.id) - team.has(a.id)) || a.naam.localeCompare(b.naam, 'nl')).map((p) => ({ id: p.id, naam: p.naam, groep: team.has(p.id) ? 'Team van deze site' : 'Andere' }));
}
const taakOpties = (f) => (f.d.taken || []).map((t) => ({ id: t.id, naam: t.titel, groep: t.voorbereiding ? 'Voorbereiding' : 'Planning' }));

function TodoPaneel({ f, o, persMap, waar, onSluit, onWijzig, onVink, onWis, vorige, volgende }) {
  const klaar = o.status !== 'open'; const ft = fotosVan(o); const s = f.schrijven;
  return (
    <Paneel naast titel={o.tekst} sub="To-do" onSluit={onSluit}
      knoppen={(vorige || volgende) && <><button className="pf-sluit" onClick={vorige || undefined} disabled={!vorige} aria-label="Vorige"><Icoon naam="chevronlinks" maat={14} /></button><button className="pf-sluit" onClick={volgende || undefined} disabled={!volgende} aria-label="Volgende"><Icoon naam="chevronrechts" maat={14} /></button></>}
      voet={<>{s && <button className="t-knop gevaar" onClick={onWis}>Verwijderen</button>}<span style={{ flex: 1 }} /><button className={`t-knop ${klaar ? '' : 'hoofd'}`} onClick={() => onVink(o)}>{klaar ? 'Terug openzetten' : 'Afvinken'}</button></>}>
      <div className="pf-blok">
        <label className="pf-veld"><span className="t-label">To-do</span><Bewaarveld klasse="t-veld" waarde={o.tekst} uit={!s} label="To-do" onBewaar={(v) => v.trim() && onWijzig(o, { tekst: v.trim() })} /></label>
        <div className="pf-velden">
          <label><span className="t-label">Voor wie</span><Keuze waarde={o.voor_persoon_id} opties={persOpties(f)} uit={!s} label="Voor wie" leeg="Het team" placeholder="Het team" onChange={(v) => onWijzig(o, { voor_persoon_id: v || null })} /></label>
          <label><span className="t-label">Dag</span><input className="t-veld" type="date" disabled={!s} value={o.dag || ''} onChange={(e) => onWijzig(o, { dag: e.target.value || null })} /></label>
        </div>
        <label className="pf-veld"><span className="t-label">Bij taak</span><Keuze waarde={o.taak_id} opties={taakOpties(f)} uit={!s} label="Bij taak" leeg="Geen taak" placeholder="Geen taak" onChange={(v) => onWijzig(o, { taak_id: v || null })} /></label>
      </div>
      {ft.length > 0 && <div className="pf-blok"><b>Foto's · {ft.length}</b>
        <div className="pf-todofotos">{ft.map((p) => <a key={p} href={publiekeUrl(p)} target="_blank" rel="noreferrer"><img src={publiekeUrl(p)} alt="" loading="lazy" /></a>)}</div>
        <span className="pf-stil pf-klein">Foto's tekenen of bijnemen kan in de app op de gsm.</span>
      </div>}
      <div className="pf-blok"><b>Gegevens</b>
        <dl className="pf-overz" style={{ margin: 0 }}>
          {waar && <div><dt>Waar</dt><dd>{waar}</dd></div>}
          <div><dt>Gemaakt</dt><dd>{[o.auteur_naam, wanneer(o.created_at)].filter(Boolean).join(' · ')}</dd></div>
          {klaar && o.klaar_op && <div><dt>Klaar</dt><dd>{wanneer(o.klaar_op)}</dd></div>}
          {o.voor_persoon_id && persMap.get(o.voor_persoon_id)?.telefoon && <div><dt>Bellen</dt><dd><a href={`tel:${persMap.get(o.voor_persoon_id).telefoon}`}>{persMap.get(o.voor_persoon_id).telefoon}</a></dd></div>}
        </dl>
      </div>
    </Paneel>
  );
}

function NieuwPaneel({ f, vast, onSluit, onKlaar }) {
  const [tekst, setTekst] = useState(''); const [voor, setVoor] = useState(vast); const [dag, setDag] = useState(''); const [taak, setTaak] = useState(null); const [bezig, setBezig] = useState(false);
  const maak = async () => {
    if (!tekst.trim()) return; setBezig(true);
    const rij = { plan_id: f.plan.id, tekst: tekst.trim(), auteur_id: f.profiel?.id || null, auteur_naam: naamVan(f.profiel), voor_persoon_id: voor || null, dag: dag || null, taak_id: taak || null, foto_paden: [] };
    const r = await maps().from('opmerkingen').insert(rij).select(VELDEN).single();
    setBezig(false);
    if (r.error) { f.meld(foutTekst(r.error)); return; }
    onKlaar(r.data);
  };
  return (
    <Paneel naast titel="Nieuwe to-do" sub="Planning" onSluit={onSluit} voet={<><span style={{ flex: 1 }} /><button className="t-knop" onClick={onSluit}>Annuleren</button><button className="t-knop hoofd" disabled={!tekst.trim() || bezig} onClick={maak}>Maken</button></>}>
      <div className="pf-blok">
        <label className="pf-veld"><span className="t-label">To-do</span><input className="t-veld" autoFocus value={tekst} onChange={(e) => setTekst(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && maak()} placeholder="bv. Nadar aan ingang B rechtzetten" /></label>
        <div className="pf-velden">
          <label><span className="t-label">Voor wie</span><Keuze waarde={voor} opties={persOpties(f)} label="Voor wie" leeg="Het team" placeholder="Het team" onChange={(v) => setVoor(v || null)} /></label>
          <label><span className="t-label">Dag</span><input className="t-veld" type="date" value={dag} onChange={(e) => setDag(e.target.value)} /></label>
        </div>
        <label className="pf-veld"><span className="t-label">Bij taak</span><Keuze waarde={taak} opties={taakOpties(f)} label="Bij taak" leeg="Geen taak" placeholder="Geen taak" onChange={(v) => setTaak(v || null)} /></label>
      </div>
    </Paneel>
  );
}
