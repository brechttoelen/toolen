'use client';

// Projectfiche van één site (plan): kop met tabs, elke tab een onderdeel van de fiche.
import { useUrlStaat, zetUrl } from '../urlStaat';
import '../maps/maps.css';
import './fiche.css';
import { useFiche } from './data';
import { AppDialogen } from '../maps/dialoog';
import { datumTekst, wedstrijd } from './dagen';
import TabPlanning from './TabPlanning';
import TabCrew from './TabCrew';
import TabLeveranciers from './TabLeveranciers';
import TabMachines from './TabMachines';
import TabStroom from './TabStroom';
import { heeftModule } from '../maps/merk';
import TabLaadlijst from './TabLaadlijst';
import TabCatering from './TabCatering';
import TabBudget from './TabBudget';
import TabContacten from './TabContacten';
import { TabLocaties } from './TabLocaties';
import TabMobiliteit from './TabMobiliteit';
import TabBranding from './TabBranding';
import TabWater from './TabWater';
import TabIt from './TabIt';
import { TabOverzicht, TabNotitiesPagina, TabInfo, ALLE_TABS } from './TabOverig';
import { opId } from './data';
import { SkeletFiche } from '../Skelet';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Icoon } from '../maps/iconen';
import Delen from '../maps/Delen';
import ExportVoortgang from '../maps/ExportVoortgang';

const TAB_GELDIG = (t) => ALLE_TABS.some(([k]) => k === t);
// Tabs die samen onder één hoofdtab staan, met een tweede rij eronder. Met maar één lid blijft het een gewone tab.
const GROEPEN = [{ k: 'materialen', n: 'Materialen', leden: ['machines', 'stroom'] }];

export default function FicheScherm({ planId }) {
  const f = useFiche(planId);
  const [delen, setDelen] = useState(false);
  useEffect(() => { const o = () => setDelen(true); window.addEventListener('fiche-delen', o); return () => window.removeEventListener('fiche-delen', o); }, []);
  const elementenMap = useMemo(() => new Map((f.elementen || []).map((e) => [e.id, e])), [f.elementen]);
  // De tab en wat erin open staat, staan in de adresbalk: vorige, volgende en vernieuwen werken.
  const [tab] = useUrlStaat('tab', 'overzicht', { geldig: TAB_GELDIG });
  // De tweede rij begint recht onder haar hoofdtab, zodat je ziet waar ze bij hoort.
  const navRef = useRef(null); const [subLinks, setSubLinks] = useState(28);
  useLayoutEffect(() => {
    const meet = () => { const b = navRef.current?.querySelector('[data-groep="aan"]'); const k = navRef.current?.closest('.pf-kop'); if (b && k) setSubLinks(Math.max(28, Math.round(b.getBoundingClientRect().left - k.getBoundingClientRect().left) + 12)); };
    meet(); window.addEventListener('resize', meet); return () => window.removeEventListener('resize', meet);
  }, [tab, f.laden]);
  const naar = (t, extra = {}) => { zetUrl({ tab: t === 'overzicht' ? null : t, lev: null, weergave: null, zonder: null, punt: null, onderdeel: null, taak: null, export: null, ...extra }); window.scrollTo(0, 0); };

  if (f.laden) return <SkeletFiche />;
  if (!f.plan) return <div className="pf"><div className="pf-romp"><div className="t-melding fout">{f.fout || 'Dit plan bestaat niet.'}</div></div></div>;

  const { plan, event } = f;
  const verborgen = new Set(plan.instellingen?.fiche?.verborgen_tabs || []);
  const notOpen = (f.d.notities || []).filter((n) => !n.klaar).length;
  const tabs = ALLE_TABS.filter(([k]) => !verborgen.has(k) && !(f.tabsUit || []).includes(k) && (k !== 'budget' || f.financieel) && (k !== 'stroom' || heeftModule('stroom')) && (k !== 'branding' || heeftModule('branding')) && (k !== 'crew' || (heeftModule('crewdesk') && (f.items.some((i) => i.velden?.post) || !!plan.instellingen?.crew))));
  const w = wedstrijd(plan);
  const pers = opId(f.d.personen);
  const team = (f.d.site_rollen || []).filter((r) => r.rol).slice(0, 3).map((r) => `${r.rol.toLowerCase()} ${pers.get(r.persoon_id)?.naam || ''}`.trim());
  const meta = [w ? (w.lengte > 1 ? `${datumTekst(w.van)} tot ${datumTekst(w.tot, true)}` : datumTekst(w.van, true)) : 'Wedstrijddag nog niet ingesteld', plan.locatie, ...team].filter(Boolean).join(' · ');
  const actief = tabs.some(([k]) => k === tab) ? tab : 'overzicht';
  // Hoofdmenu: een groep neemt de plaats van haar eerste tab in.
  const menu = [];
  for (const [k, n] of tabs) {
    const g = GROEPEN.find((x) => x.leden.includes(k));
    const leden = g ? tabs.filter(([x]) => g.leden.includes(x)) : [];
    if (leden.length < 2) menu.push({ k, n, naar: k, aan: actief === k });
    else if (leden[0][0] === k) menu.push({ k: g.k, n: g.n, naar: leden[0][0], aan: leden.some(([x]) => x === actief), leden });
  }
  const sub = menu.find((m) => m.aan && m.leden)?.leden || null;

  return (
    <div className="pf">
      <AppDialogen />
      <ExportVoortgang />
      <div className={`pf-kop ${actief !== 'overzicht' ? 'compact' : ''}`}>
        <div className="pf-kruimel"><a href="/maps">Overzicht</a><span>/</span><span>{event?.naam || plan.editie_naam || 'Zonder event'}</span></div>
        <div className="pf-kopregel">
          <h1 className="t-titel">{plan.naam}</h1>
          <span className="pf-kopknoppen">
            <button className="t-knop pf-kopknop" title="Delen en exporteren" onClick={() => setDelen(true)}><Icoon naam="link" maat={16} />Delen</button>
            <a className="t-knop hoofd pf-kopknop" title="Open het plan op de kaart" href={`/maps/${plan.id}`}><Icoon naam="kaart" maat={16} />Plan</a>
          </span>
        </div>
        <div className="pf-meta">{meta}</div>
        <nav className="t-tabs" role="tablist" aria-label="Onderdelen van de fiche" ref={navRef}>
          {menu.map((m) => <button key={m.k} role="tab" aria-selected={m.aan} data-groep={m.leden && m.aan ? 'aan' : undefined} className={m.aan ? 'aan' : ''} onClick={() => { if (!m.aan || !m.leden) naar(m.naar); }}>{m.k === 'notities' && notOpen ? `${m.n} · ${notOpen}` : m.n}</button>)}
        </nav>
      </div>
      {sub && <nav className="pf-subkop" aria-label="Onderdelen van Materialen" style={{ paddingLeft: subLinks }}>{sub.map(([k, n]) => <button key={k} aria-current={actief === k ? 'page' : undefined} className={actief === k ? 'aan' : ''} onClick={() => naar(k)}>{n}</button>)}</nav>}
      {f.fout && <div className="pf-romp" style={{ paddingBottom: 0 }}><div className="t-melding fout">{f.fout}</div></div>}
      {actief === 'overzicht' && <TabOverzicht f={f} naar={naar} />}
      {actief === 'planning' && <TabPlanning f={f} planId={planId} naar={naar} />}
      {actief === 'leveranciers' && <TabLeveranciers f={f} />}
      {actief === 'machines' && <TabMachines f={f} naar={naar} />}
      {actief === 'stroom' && <TabStroom f={f} naar={naar} />}
      {actief === 'laadlijst' && <TabLaadlijst f={f} />}
      {actief === 'catering' && <TabCatering f={f} />}
      {actief === 'budget' && <TabBudget f={f} />}
      {actief === 'contacten' && <TabContacten f={f} naar={naar} />}
      {actief === 'locaties' && <TabLocaties f={f} />}
      {actief === 'mobiliteit' && <TabMobiliteit f={f} />}
      {actief === 'crew' && <TabCrew f={f} />}
      {actief === 'water' && <TabWater f={f} />}
      {actief === 'it' && <TabIt f={f} />}
      {actief === 'branding' && <TabBranding f={f} />}
      {actief === 'notities' && <TabNotitiesPagina f={f} naar={naar} />}
      {actief === 'info' && <TabInfo f={f} />}
      {f.melding && <div className="pf-toast" role="status">{f.melding}</div>}
      {delen && (
        <Delen plan={plan} lagen={f.lagen} fasen={[]} items={f.items.filter((i) => !i.vast)} elementenMap={elementenMap} schrijven={f.schrijven}
          eventNaam={event?.naam || plan.editie_naam || ''} eventKleur={event?.kleur || '#108AED'}
          leveranciers={[...new Set((f.d.site_leveranciers || []).map((x) => f.d.leveranciers?.find((l) => l.id === x.leverancier_id)?.naam).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'nl'))}
          onSluit={() => setDelen(false)} onFiche={(t, e) => { setDelen(false); naar(t, e ? { export: e } : {}); }} />
      )}
    </div>
  );
}
