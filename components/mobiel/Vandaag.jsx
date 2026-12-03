'use client';

// Eventdag: wat er vandaag (of op een gekozen dag) op het terrein gebeurt, per plaats.
// Elke taak toont zoveel als er gekend is: items met aantallen en een zone op de kaart, anders de plaats,
// anders enkel titel, uur en wie. Geen waarschuwingen: een taak zonder koppeling is gewoon een taak.
import { useEffect, useMemo, useState } from 'react';
import { maps, foutTekst, publiekeUrl } from '../maps/db';
import { Icoon } from '../maps/iconen';
import { dagInhoud, maakDagNr, levensVan, dagOpties as maakDagOpties, standaardDag } from '../fiche/dagStand';
import { datumVan, isoDag, FASE_NAAM, label as dagLabel } from '../fiche/dagen';
import { SOORT_KLEUR } from '../fiche/itemPlanning';
import { useDagData, laadTodos, laadWeer, machinesVanTaak } from './dagData';
import { NieuweTodo, TodoRij, isVoorMij } from './Todo';
import EventKiezer from './EventKiezer';
import { useScrollGeheugen } from './geheugen';
import Dagstrook from './Dagstrook';
import dynamic from 'next/dynamic';

const Machines = dynamic(() => import('./Machines'), { ssr: false });
import './eventdag.css';

const DAG = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
const KORT = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
const MAAND = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const STATUS = [['open', 'Open'], ['bevestigd', 'Bezig'], ['klaar', 'Klaar']];

const weerIcoon = (c) => (c === 0 || c === 1 ? 'zon' : c >= 95 ? 'bliksem' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'sneeuw' : c >= 51 ? 'regen' : 'wolk');
const weerTekst = (c) => (c === 0 ? 'zonnig' : c <= 2 ? 'licht bewolkt' : c === 3 ? 'bewolkt' : c <= 48 ? 'mist' : c <= 57 ? 'motregen' : c <= 67 ? 'regen' : c <= 77 ? 'sneeuw' : c <= 82 ? 'buien' : c <= 86 ? 'sneeuwbuien' : 'onweer');
const windRichting = (g) => ['N', 'NO', 'O', 'ZO', 'Z', 'ZW', 'W', 'NW'][Math.round(((g % 360) + 360) % 360 / 45) % 8];
const bft = (kmh) => [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118].findIndex((x) => kmh < x);
const reeks = (uren) => (uren.length ? `${uren[0]} en ${uren[uren.length - 1] + 1} u` : '');

function Weer({ uren }) {
  if (!uren?.length) return null;
  const dag = uren.filter((u) => u.uur >= 7 && u.uur <= 19);
  const nu = new Date().getHours();
  const hoofd = dag.find((u) => u.uur === Math.min(19, Math.max(7, nu))) || dag[0];
  const max = Math.round(Math.max(...dag.map((u) => u.temp)));
  const min = Math.round(Math.min(...dag.map((u) => u.temp)));
  const stoot = Math.round(Math.max(...dag.map((u) => u.stoot || 0)));
  const nat = dag.filter((u) => (u.kans ?? 0) >= 60 || u.mm >= 0.5);
  const winderig = dag.filter((u) => (u.stoot || 0) >= 40);
  const toon = dag.filter((u) => u.uur % 2 === 0).slice(0, 7);
  const lets = [];
  if (winderig.length) lets.push(`Rukwind tot ${stoot} km/u tussen ${reeks(winderig.map((u) => u.uur))}: tenten, doeken en hekken nakijken.`);
  if (nat.length) lets.push(`Neerslag verwacht tussen ${reeks(nat.map((u) => u.uur))}.`);
  return (
    <section className="ed-kaart" aria-label="Weer">
      <div className="ed-weer">
        <Icoon naam={weerIcoon(hoofd.code)} maat={34} />
        <div className="t">
          <div className="groot">{max}°<small>{min}° · {weerTekst(hoofd.code)}</small></div>
          <div className="wind"><Icoon naam="wind" maat={15} />{bft(hoofd.wind)} Bft {windRichting(hoofd.richting)} · rukwind tot {stoot} km/u</div>
        </div>
      </div>
      <div className="ed-uren">{toon.map((u) => <span key={u.uur}><em>{u.uur}u</em><Icoon naam={weerIcoon(u.code)} maat={20} /><b>{Math.round(u.temp)}°</b></span>)}</div>
      {lets.map((t) => <div key={t} className="ed-weer-let">{t}</div>)}
    </section>
  );
}

const watTekst = (wat, max = 3) => {
  const deel = wat.slice(0, max);
  return <>{deel.map((w, i) => <span key={w.naam}>{i ? ' · ' : ''}<b>{w.n} ×</b> {w.naam}</span>)}{wat.length > max ? ` · +${wat.length - max}` : ''}</>;
};

function Rij({ r, kleur, onOpen }) {
  const sub = [r.label, r.uur_van ? `${r.uur_van}${r.uur_tot ? `–${r.uur_tot}` : ''}` : '', r.wie.join(', ') || (r.soort === 'taak' ? 'nog niemand' : ''), ...r.met].filter(Boolean).join(' · ');
  return (
    <button type="button" className={`ed-rij${r.status === 'klaar' ? ' klaar' : ''}`} onClick={() => onOpen(r)}>
      <span className="streep" style={{ background: kleur }} />
      <span className="t"><b>{r.titel}</b><small>{sub}</small>{r.wat.length > 0 && <span className="wat">{watTekst(r.wat)}</span>}</span>
      {r.status === 'klaar' ? <span className="vink" aria-label="Klaar"><Icoon naam="vink" maat={14} /></span> : <span className="p">›</span>}
    </button>
  );
}

export function Taak({ r, f, profiel, todos, plan, dagK, onTerug, onKaart, onStatus, onTodo, onTodoZet }) {
  const [nieuw, setNieuw] = useState(false);
  const rompRef = useScrollGeheugen(`taak|${r.id}`);
  const eigen = todos.filter((o) => o.taak_id && o.taak_id === r.taak?.id);
  const personen = f.d.personen;
  const tel = (() => {
    const p = personen.find((x) => x.id === (r.dagRij?.uitvoerder_persoon_id || r.taak?.wie_persoon_id));
    if (p?.telefoon) return { naam: p.naam, nr: p.telefoon, wat: 'verantwoordelijke' };
    const l = f.d.leveranciers.find((x) => x.id === r.taak?.wie_leverancier_id) || (r.levering && f.d.leveranciers.find((x) => x.id === f.d.site_leveranciers.find((s) => s.id === r.levering.site_leverancier_id)?.leverancier_id));
    if (l?.telefoon) return { naam: l.naam, nr: l.telefoon, wat: 'leverancier' };
    return null;
  })();
  const datum = datumVan(plan, r.dagRij?.anker ?? r.levering?.anker, r.dagRij?.dag ?? r.levering?.dag);
  const wanneer = [datum ? `${KORT[datum.getDay()]} ${datum.getDate()} ${MAAND[datum.getMonth()]}` : '', r.uur_van ? `${r.uur_van}${r.uur_tot ? ` – ${r.uur_tot}` : ''}` : ''].filter(Boolean).join(' · ');
  const navUrl = r.plaats && !r.ids.length ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${r.plaats} ${plan.locatie || ''}`.trim())}` : null;
  return (
    <div className="ed">
      <header className="ed-balk"><button type="button" className="ed-terug" onClick={onTerug}><Icoon naam="chevronlinks" maat={24} />Terug</button><span className="vul" /></header>
      <main className="ed-romp" ref={rompRef}>
        <div className="ed-datum">{[r.label, r.plaats].filter(Boolean).join(' · ')}</div>
        <h1 className="ed-h1 kl">{r.titel}</h1>
        {r.dagRij && (
          <div className="ed-segment" role="group" aria-label="Status">
            {STATUS.map(([k, n]) => <button key={k} type="button" className={r.status === k ? 'aan' : ''} aria-pressed={r.status === k} onClick={() => onStatus(r, k)}>{n}</button>)}
          </div>
        )}
        <section className="ed-kaart dun">
          <dl style={{ margin: 0 }}>
            <div className="ed-kv"><dt>Wanneer</dt><dd>{wanneer || '–'}</dd></div>
            <div className="ed-kv"><dt>Wie</dt><dd>{r.wie.join(', ') || 'Nog niemand'}</dd></div>
            <div className="ed-kv"><dt>Plaats</dt><dd>{r.plaats || 'Geen plaats'}{r.ids.length ? ` · ${r.ids.length} ${r.ids.length === 1 ? 'item' : 'items'}` : ''}</dd></div>
            {r.met.length > 0 && <div className="ed-kv"><dt>Met</dt><dd>{r.met.join(', ')}</dd></div>}
            {r.taak && machinesVanTaak(f.d.taak_machines, r.taak.id) && <div className="ed-kv"><dt>Machines</dt><dd>{machinesVanTaak(f.d.taak_machines, r.taak.id)}</dd></div>}
            {r.info && <div className="ed-kv"><dt>Info</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{r.info}</dd></div>}
          </dl>
        </section>
        {r.ids.length > 0 ? (
          <section className="ed-kaart">
            <div className="ed-kop"><h2>Wat · {r.ids.length} {r.ids.length === 1 ? 'stuk' : 'stuks'}</h2><button type="button" onClick={() => onKaart(dagK, { ids: r.ids })}>Op de kaart ›</button></div>
            {r.wat.map((w) => {
              const ids = r.ids.filter((id) => { const i = f.items.find((x) => x.id === id); return i && ((f.elementen.find((e) => e.id === i.element_id)?.naam) || i.naam || 'Item') === w.naam; });
              return <button key={w.naam} type="button" className="ed-wat" onClick={() => onKaart(dagK, { ids })}><span className="n">{w.n}</span><span className="x">{w.naam}</span><Icoon naam="locatie" maat={18} /></button>;
            })}
            <div style={{ marginTop: 10 }}><button type="button" className="ed-knop" onClick={() => onKaart(dagK, { ids: r.ids })}><Icoon naam="kaartblad" maat={20} />Open de inplantingskaart</button></div>
          </section>
        ) : (
          <section className="ed-kaart">
            <div className="ed-plek"><span className="b"><Icoon naam="locatie" maat={22} /></span><span className="t"><b>{r.plaats || 'Geen plaats'}</b><small>{r.plaats ? 'Plaats in tekst, niet als zone op de kaart' : 'Er hangt niets aan deze taak op de kaart'}</small></span></div>
            <div style={{ marginTop: 10 }}><button type="button" className="ed-knop" onClick={() => onKaart(dagK, null)}><Icoon naam="kaartblad" maat={20} />Open de inplantingskaart</button></div>
            {navUrl && <a className="ed-tekstknop" href={navUrl} target="_blank" rel="noreferrer"><Icoon naam="navigeer" maat={17} />Navigeer met Google Maps</a>}
          </section>
        )}
        {tel && (
          <section className="ed-kaart">
            <div className="ed-kop"><h2>Contact</h2></div>
            <div className="ed-plek"><span className="t"><b style={{ fontSize: 15.5 }}>{tel.naam}</b><small>{tel.wat}</small></span><a className="ed-ic" style={{ background: '#1d1d1b', color: '#fff', borderRadius: 22 }} href={`tel:${tel.nr.replace(/\s/g, '')}`} aria-label={`Bel ${tel.naam}`}><Icoon naam="telefoon" maat={19} /></a></div>
          </section>
        )}
        <section className="ed-kaart">
          <div className="ed-kop"><h2>To-do bij deze taak</h2><button type="button" onClick={() => setNieuw(true)}>+ Nieuw</button></div>
          {eigen.length ? eigen.map((o) => <TodoRij key={o.id} o={o} f={f} profiel={profiel} onZet={onTodoZet} />) : <p className="ed-stil" style={{ margin: '4px 0' }}>Nog niets. Zie je iets dat moet gebeuren? Maak er een to-do van, met een foto.</p>}
        </section>
      </main>
      {r.dagRij && (
        <div className="ed-onder">
          <button type="button" className="ed-knop licht vierkant" aria-label="To-do met foto" onClick={() => setNieuw('foto')}><Icoon naam="fotocamera" maat={22} /></button>
          {r.status === 'klaar'
            ? <button type="button" className="ed-knop groen" onClick={() => onStatus(r, 'open')}><Icoon naam="vink" maat={20} />Klaar · terug openzetten</button>
            : <button type="button" className="ed-knop oranje" onClick={() => onStatus(r, 'klaar')}><Icoon naam="vink" maat={20} />Klaar melden</button>}
        </div>
      )}
      {nieuw && <NieuweTodo planId={plan.id} f={f} profiel={profiel} taak={r.taak} items={r.ids} dag={datum ? isoDag(datum) : null} metFoto={nieuw === 'foto'} onSluit={() => setNieuw(false)} onKlaar={(o) => { setNieuw(false); onTodo(o); }} />}
    </div>
  );
}

export default function Vandaag({ planId, profiel, dag, onDag, onPlan, onKaart, onNaarTodo, sub = null, onSub, onTerug }) {
  const { f, fout, oud, zetDag } = useDagData(planId);
  const [todos, setTodos] = useState([]);
  // Scherm binnen Vandaag (in de geschiedenis, zodat terug werkt): 'taak:<regel>' of 'machines'.
  const open = sub?.startsWith('taak:') ? sub.slice(5) : null;
  const machines = sub === 'machines';
  const setOpen = (id) => onSub(id ? `taak:${id}` : null);
  const setMachines = (aan) => (aan ? onSub('machines') : onTerug());
  const [weer, setWeer] = useState(null);
  const [melding, setMelding] = useState('');

  useEffect(() => { if (planId) laadTodos(planId).then(setTodos, () => {}); }, [planId]);

  const plan = f?.plan || {};
  const dagNr = useMemo(() => maakDagNr(plan), [plan]);
  const planning = useMemo(() => (f ? { taken: f.d.taken, dagen: f.d.taak_dagen, koppelingen: f.d.taak_koppelingen, leveringen: f.d.leveringen, fout: false } : null), [f]);
  const levens = useMemo(() => (planning ? levensVan(planning, f.items, dagNr) : null), [planning, f, dagNr]);
  const opties = useMemo(() => maakDagOpties(planning, plan, levens, dagNr), [planning, plan, levens, dagNr]);
  const k = dag && opties.some((o) => o.k === dag) ? dag : standaardDag(opties);
  useEffect(() => { if (k && k !== dag) onDag(k); }, [k]); // eslint-disable-line react-hooks/exhaustive-deps
  const inhoud = useMemo(() => (f && k ? dagInhoud(f, k) : { regels: [], plaatsen: [] }), [f, k]);
  const optie = opties.find((o) => o.k === k);
  const datum = optie?.datum ? new Date(optie.datum) : null;
  const iso = datum ? isoDag(datum) : null;
  const vandaag = iso === isoDag(new Date());

  useEffect(() => {
    setWeer(null);
    if (!iso || !plan.centrum) return;
    const verschil = (new Date(`${iso}T12:00:00`) - new Date()) / 864e5;
    if (verschil > 15 || verschil < -60) return;
    laadWeer(plan.centrum, iso).then(setWeer, () => {});
  }, [iso, plan.centrum]);

  const mijnPersonen = useMemo(() => new Set((f?.d.personen || []).filter((p) => p.user_id && p.user_id === profiel?.id).map((p) => p.id)), [f, profiel]);
  const wachten = todos.filter((o) => o.status === 'open' && isVoorMij(o, mijnPersonen, profiel));

  const kleur = (r) => {
    const s = String(r.taak?.soort || '').trim().toLowerCase();
    return f?.event?.soortkleuren?.[s]?.kleur || (r.soort === 'taak' ? SOORT_KLEUR[r.relatie === 'afbraak' ? 'weghalen' : 'plaatsen'] : SOORT_KLEUR[r.soort]) || '#3B4252';
  };
  const zetStatus = async (r, status) => {
    if (!r.dagRij) return;
    const oudSt = r.dagRij.status;
    zetDag(r.dagRij.id, { status });
    const res = await maps().rpc('taakdag_status', { p_id: r.dagRij.id, p_status: status });
    if (res.error || res.data === false) { zetDag(r.dagRij.id, { status: oudSt }); setMelding(res.error ? foutTekst(res.error) : 'Dit kan je niet aanpassen.'); }
  };
  const zetTodo = (o) => setTodos((l) => (l.some((y) => y.id === o.id) ? l.map((y) => (y.id === o.id ? o : y)) : [o, ...l]));

  const rompRef = useScrollGeheugen(planId && !open && !machines && k ? `vandaag|${planId}|${k}` : null, !!f && !open && !machines);

  if (!planId) {
    return (
      <div className="ed">
        <header className="ed-balk"><span className="vul" /></header>
        <main className="ed-romp"><h1 className="ed-h1" style={{ marginTop: 0 }}>Vandaag</h1><EventKiezer planId={null} naam="" onKies={onPlan} /><p className="ed-stil">Kies een event om zijn dag te zien.</p></main>
      </div>
    );
  }

  const r = open ? inhoud.regels.find((x) => x.id === open) : null;
  if (machines && !r) {
    return <Machines planId={planId} opties={opties} k={k} onDag={onDag} onTerug={onTerug} onTaak={(id) => { const y = inhoud.regels.find((z) => z.taak?.id === id); if (y) setOpen(y.id); }} />;
  }
  if (r && f) return <Taak r={r} f={f} profiel={profiel} todos={todos} plan={plan} dagK={k} onTerug={onTerug} onKaart={onKaart} onStatus={zetStatus} onTodo={zetTodo} onTodoZet={zetTodo} />;

  const titel = datum ? `${DAG[datum.getDay()][0].toUpperCase()}${DAG[datum.getDay()].slice(1)} ${datum.getDate()} ${MAAND[datum.getMonth()]}` : optie?.naam || '';
  const naam = [f?.event?.naam || plan.naam, f?.event?.naam && plan.naam !== f.event.naam ? plan.naam : ''].filter(Boolean).join(' · ');

  const plaatsenTel = inhoud.plaatsen.filter((g) => g.naam !== 'Algemeen').length;
  return (
    <div className="ed">
      <header className="ed-balk">
        <span className="vul" />
        <button type="button" className="ed-ic" aria-label="Inplantingskaart" onClick={() => onKaart(k, null)}><Icoon naam="kaartblad" maat={23} /></button>
        <button type="button" className="ed-ic" aria-label={`To-do${wachten.length ? `, ${wachten.length} voor jou` : ''}`} onClick={onNaarTodo}><Icoon naam="bel" maat={23} />{wachten.length > 0 && <span className="tel">{wachten.length}</span>}</button>
      </header>
      <main className="ed-romp" ref={rompRef}>
        <h1 className="ed-h1" style={{ marginTop: 0 }}>{vandaag ? 'Vandaag' : 'Eventdag'}</h1>
        <EventKiezer planId={planId} naam={naam} kleur={f?.event?.kleur} onKies={onPlan} />
        {fout && <div className="ed-melding">{fout}</div>}
        {melding && <div className="ed-melding" role="status" onClick={() => setMelding('')}>{melding}</div>}
        {oud && <div className="ed-let klein">Geen verbinding: je ziet de stand van {new Date(oud).toLocaleString('nl-BE', { dateStyle: 'short', timeStyle: 'short' })}.</div>}
        {!f && !fout && <><div className="ed-skelet" style={{ height: 90 }} /><div className="ed-skelet" /><div className="ed-skelet" style={{ height: 220 }} /></>}
        {f && (
          <>
            {opties.length > 0 && <Dagstrook opties={opties} k={k} plan={plan} onDag={onDag} />}
            <div className="ed-dagkop">
              <div><b>{titel}</b><small>{inhoud.regels.length ? `${inhoud.regels.length} ${inhoud.regels.length === 1 ? 'taak' : 'taken'}${plaatsenTel ? ` op ${plaatsenTel} ${plaatsenTel === 1 ? 'plaats' : 'plaatsen'}` : ''}` : 'Niets gepland'}</small></div>
              {optie && <span className={`ed-badge ${optie.fase}`}>{optie.fase === 'wedstrijd' ? 'Eventdag' : FASE_NAAM[optie.fase]} · {dagLabel(plan, optie.anker, optie.dag)}</span>}
            </div>
            {wachten.length > 0 && <button type="button" className="ed-let" onClick={onNaarTodo}><span className="n">{wachten.length}</span><span className="t">{wachten.length === 1 ? 'to-do wacht' : "to-do's wachten"} op jou</span><span aria-hidden="true">›</span></button>}
            <button type="button" className="ed-kaartknop" onClick={() => onKaart(k, null)}>
              <span className="mini" aria-hidden="true">
                <i style={{ left: -6, top: 22, width: 80, height: 7, background: '#E8E2D4', transform: 'rotate(-14deg)' }} />
                <i style={{ left: 18, top: 12, width: 12, height: 8, background: '#3B6FB6', boxShadow: '0 0 0 2px #FFC400' }} />
                <i style={{ left: 40, top: 30, width: 8, height: 8, background: '#C0392B', boxShadow: '0 0 0 2px #FFC400' }} />
              </span>
              <span className="t"><b>Inplantingskaart</b><small>Het hele terrein · kies bovenaan een dag om de opbouw te zien</small></span>
              <span className="p" aria-hidden="true">›</span>
            </button>
            {(() => {
              const ids = new Set(inhoud.regels.map((y) => y.taak?.id).filter(Boolean));
              const n = (f.d.taak_machines || []).filter((m) => ids.has(m.taak_id)).length;
              return (
                <button type="button" className="ed-rijknop" onClick={() => setMachines(true)}>
                  <span className="b"><Icoon naam="vrachtwagen" maat={22} /></span>
                  <span className="t"><b>Machines</b><small>{n ? `${n} gereserveerd door taken van deze dag` : 'Wat er op de site staat en wat vrij is'}</small></span>
                  <span className="p">›</span>
                </button>
              );
            })()}
            <section className="ed-kaart" aria-label="Taken per plaats">
              {!opties.length && <p className="ed-stil">Er staat nog niets in de planning van dit event.</p>}
              {opties.length > 0 && !inhoud.regels.length && <p className="ed-stil">Niets gepland op deze dag.</p>}
              {inhoud.plaatsen.map((g) => (
                <div key={g.naam} className="ed-plaats">
                  <div className="ed-plaatskop"><b className="n">{g.naam}</b>{g.zone.length > 0 && <button type="button" onClick={() => onKaart(k, { ids: g.zone })}><Icoon naam="locatie" maat={15} />kaart</button>}<span className="tel">{g.regels.length}</span></div>
                  {g.regels.map((x) => <Rij key={x.id} r={x} kleur={kleur(x)} onOpen={(y) => setOpen(y.id)} />)}
                </div>
              ))}
            </section>
            {todos.some((o) => o.foto_pad && o.status === 'open' && (!iso || !o.dag || o.dag === iso)) && (
              <section className="ed-kaart">
                <div className="ed-kop"><h2>Foto's van het terrein</h2><button type="button" onClick={onNaarTodo}>Alle to-do's ›</button></div>
                <div style={{ display: 'flex', gap: 8, overflowX: 'auto' }}>{todos.filter((o) => o.foto_pad && o.status === 'open').slice(0, 8).map((o) => <a key={o.id} className="ed-foto" style={{ width: 72, height: 72 }} href={publiekeUrl(o.foto_pad)} target="_blank" rel="noreferrer"><img src={publiekeUrl(o.foto_pad)} alt={o.tekst} loading="lazy" /></a>)}</div>
              </section>
            )}
            <Weer uren={weer} />
          </>
        )}
      </main>
    </div>
  );
}
