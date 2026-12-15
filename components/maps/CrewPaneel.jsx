'use client';

// Werkplek Crew: links de zones met hun posten en bezetting, rechts het detail van één post (taak, tijdvakken, instructie).
// De planning zelf gebeurt in Crewdesk; hier staat waar elke post is en hoeveel stewards wanneer nodig zijn.
import { useMemo, useState, useSyncExternalStore } from 'react';
import { CREWDESK_URL, NAAM_STATUS, naamTekst, dagSoort, leesKlembord, plakBezetting, volgKlembord, zetKlembord, CREW_KLEUREN, crewInst, crewOverzicht, dagLabel, dagGeldig, nieuwSlotId, normTijd, overNacht, planDagen, slotLabel, slotStand, slotVast } from './crew';

const G = '#5B6472'; const L = '#E4E7EC'; const ROOD = '#B42318'; const ORANJE = '#B54708';
const kop = { padding: '8px 12px', background: '#F1F3F6', fontSize: 11.5, fontWeight: 600, color: G, display: 'flex', alignItems: 'center', gap: 8 };
const veld = { height: 32, border: '1px solid #C4CAD4', padding: '0 8px', font: 'inherit', background: '#fff', width: '100%', boxSizing: 'border-box' };
const knop = { height: 32, padding: '0 12px', border: '1px solid #C4CAD4', background: '#fff', font: 'inherit', fontWeight: 600, cursor: 'pointer' };
const label = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: G };

// Het klembord staat in localStorage (ook over plannen heen); als tekst gevolgd zodat de snapshot stabiel is.
const klembordTekst = () => { try { return localStorage.getItem('fm-crew-klembord') || ''; } catch { return ''; } };
function useKlembord() {
  const t = useSyncExternalStore((f) => volgKlembord(f), klembordTekst, () => '');
  return useMemo(() => (t ? leesKlembord() : null), [t]);
}
const kortKlembord = (k) => `${k.slots.length} ${k.slots.length === 1 ? 'tijdvak' : 'tijdvakken'} van ${k.van}`;

function Bezetting({ bezet, nodig }) {
  if (!nodig) return <span style={{ color: G }}>geen bezetting</span>;
  const kleur = bezet >= nodig ? '#067647' : bezet > 0 ? ORANJE : G;
  return <span style={{ color: kleur, fontWeight: 600, whiteSpace: 'nowrap' }}>{bezet}/{nodig}</span>;
}

function Balk({ bezet, nodig }) {
  const pct = nodig ? Math.min(100, Math.round((bezet / nodig) * 100)) : 0;
  const kleur = bezet >= nodig && nodig ? '#067647' : bezet > 0 ? ORANJE : '#C4CAD4';
  return <span style={{ display: 'block', height: 4, background: '#EEF0F3', marginTop: 6 }}><span style={{ display: 'block', height: 4, width: `${pct}%`, background: kleur }} /></span>;
}
const linkKnop = { border: 0, background: 'none', padding: 0, font: 'inherit', fontSize: 12, fontWeight: 600, color: '#0E7490', cursor: 'pointer' };

export function CrewOverzicht({ plan, items, lagen, actieveLaag, schrijven, onKiesLaag, onNieuweZone, onHernoemZone, onKiesItem, onWijzigItem }) {
  const klembord = useKlembord();
  const r = useMemo(() => crewOverzicht(items, lagen), [items, lagen]);
  const inst = crewInst(plan);
  // Standaard dicht, behalve de actieve zone; zelf open- of dichtklappen wordt onthouden zolang het paneel open is.
  const [open, setOpen] = useState({});
  const isOpen = (id, actief) => (id in open ? open[id] : actief);
  const nieuweZone = () => { const n = window.prompt('Naam van de nieuwe zone', `Zone ${r.zones.length + 1}`); if (n && n.trim()) onNieuweZone(n.trim(), CREW_KLEUREN[r.zones.length % CREW_KLEUREN.length]); };

  const post = (it) => {
    const slots = it.velden.post.slots || [];
    const bezet = slots.reduce((t, s) => t + (Number(slotStand(it, s.id)?.bezet) || 0), 0);
    const nodig = slots.reduce((t, s) => t + (Number(s.aantal) || 0), 0);
    const vlag = slots.some((s) => slotStand(it, s.id)?.gewijzigd_na_verzenden);
    const dagen = [...new Set(slots.map((s) => s.dag).filter(Boolean))].sort();
    return (
      <div key={it.id} role="button" tabIndex={0} onClick={() => onKiesItem(it.id)} onKeyDown={(e) => { if (e.key === 'Enter') onKiesItem(it.id); }}
        style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 8, padding: '7px 12px 7px 30px', borderTop: '1px solid #EEF0F3', cursor: 'pointer', background: '#fff', boxShadow: vlag ? `inset 3px 0 0 ${ORANJE}` : undefined }}>
        <span style={{ minWidth: 0 }}>
          <span style={{ display: 'block', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.naam || 'Post zonder naam'}</span>
          <span style={{ display: 'block', color: G, fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {it.velden.post.taak || 'Geen taak'} · {slots.length ? (dagen.length <= 3 ? dagen.map(dagLabel).join(', ') : `${dagen.length} dagen`) : 'geen tijdvak'}{vlag ? ' · gewijzigd na verzenden' : ''}
          </span>
        </span>
        <Bezetting bezet={bezet} nodig={nodig} />
      </div>
    );
  };

  const blok = (g) => {
    const z = g.zone; const id = z?.id || 'los'; const actief = !!z && z.id === actieveLaag; const uit = isOpen(id, actief);
    return (
      <div key={id} style={{ borderTop: `1px solid ${L}`, background: actief ? '#F0F9FF' : '#fff', boxShadow: actief ? 'inset 3px 0 0 #0E7490' : undefined }}>
        <div style={{ padding: '10px 12px' }}>
          <div role="button" tabIndex={0} onClick={() => setOpen((o) => ({ ...o, [id]: !uit }))} onKeyDown={(e) => { if (e.key === 'Enter') setOpen((o) => ({ ...o, [id]: !uit })); }}
            style={{ display: 'grid', gridTemplateColumns: '12px 12px minmax(0,1fr) auto', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <span style={{ color: G, fontSize: 10 }}>{uit ? '▼' : '▶'}</span>
            <span style={{ width: 12, height: 12, background: z?.kleur || '#C4CAD4' }} />
            <b style={{ fontSize: 14, lineHeight: 1.3, wordBreak: 'break-word' }}>{z ? z.naam : 'Buiten een zone'}</b>
            <Bezetting bezet={g.bezet} nodig={g.nodig} />
          </div>
          <div style={{ paddingLeft: 40 }}>
            <Balk bezet={g.bezet} nodig={g.nodig} />
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', marginTop: 6, fontSize: 12, color: G }}>
              <span>{g.posten.length} {g.posten.length === 1 ? 'post' : 'posten'}</span>
              {actief && <span style={{ color: '#0E7490', fontWeight: 600 }}>Nieuwe posten komen hier</span>}
              {z && schrijven && !actief && <button type="button" style={linkKnop} onClick={() => onKiesLaag(z.id)}>Hier posten zetten</button>}
              {z && schrijven && klembord?.slots?.length > 0 && g.posten.length > 0 && <button type="button" style={linkKnop} title={`${kortKlembord(klembord)} toevoegen aan alle posten van deze zone`} onClick={() => { if (!window.confirm(`${kortKlembord(klembord)} toevoegen aan alle ${g.posten.length} posten van ${z.naam}?`)) return; for (const it of g.posten) onWijzigItem(it.id, { velden: { ...(it.velden || {}), post: plakBezetting(it, klembord, false) } }); }}>Bezetting plakken</button>}
              {z && schrijven && <button type="button" style={linkKnop} onClick={() => { const n = window.prompt('Naam van de zone', z.naam); if (n && n.trim() && n.trim() !== z.naam) onHernoemZone(z.id, n.trim()); }}>Hernoemen</button>}
            </div>
          </div>
        </div>
        {uit && g.posten.map(post)}
        {uit && !g.posten.length && <div style={{ padding: '7px 12px 9px 40px', color: G, borderTop: '1px solid #EEF0F3', background: '#fff' }}>Nog geen posten.</div>}
      </div>
    );
  };

  const tijd = inst.gesynct_op ? new Date(inst.gesynct_op).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', color: '#101828', fontSize: 13 }}>
      <div style={{ padding: '12px 12px 10px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <b style={{ fontSize: 16 }}>Crew</b>
          <span style={{ flex: 1 }} />
          <span style={{ color: G }}>{r.posten} posten · <Bezetting bezet={r.bezet} nodig={r.nodig} /> stewards</span>
        </div>
        <Balk bezet={r.bezet} nodig={r.nodig} />
        <div style={{ marginTop: 8, fontSize: 12, color: G, display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 8, height: 8, borderRadius: 4, background: inst.event_naam ? '#067647' : '#C4CAD4', flex: 'none' }} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={inst.event_naam || ''}>
            {inst.event_naam ? `Crewdesk: ${inst.event_naam}` : 'Nog niet gekoppeld aan Crewdesk (koppel via de kaartpagina van het event)'}
          </span>
          {tijd && <span style={{ flex: 'none' }}>· {tijd}</span>}
        </div>
      </div>
      {r.gewijzigd > 0 && <div style={{ margin: '0 12px 10px', padding: '8px 10px', background: '#FFFAEB', borderLeft: `3px solid ${ORANJE}`, fontSize: 12 }}>{r.gewijzigd} {r.gewijzigd === 1 ? 'tijdvak werd' : 'tijdvakken werden'} gewijzigd na verzenden. De vrijwilligers moeten opnieuw bevestigen.</div>}
      <div style={{ ...kop, borderTop: `1px solid ${L}` }}>
        <span style={{ flex: 1 }}>Zones</span>
        {schrijven && <button type="button" style={{ ...linkKnop, fontSize: 12 }} onClick={nieuweZone}>+ Nieuwe zone</button>}
      </div>
      {r.zones.map(blok)}
      {r.los.posten.length > 0 && blok(r.los)}
      {!r.zones.length && <div style={{ padding: 12, color: G, borderTop: `1px solid ${L}` }}>Nog geen zones. Maak een zone en zet met Post een punt op de kaart. Elke zone wordt een locatie in Crewdesk, elk tijdvak een shift.</div>}
    </div>
  );
}

// Detail van één post (rechts).
export function CrewDetail({ plan, item, schrijven, onWijzigItem }) {
  const klembord = useKlembord();
  const post = item.velden?.post || {};
  const slots = post.slots || [];
  const taken = crewInst(plan).taken || [];
  const dagen = planDagen(plan);
  const [vrij, setVrij] = useState({});
  const zet = (patch) => onWijzigItem(item.id, { velden: { ...(item.velden || {}), post: { ...post, ...patch } } });
  const zetSlot = (id, patch) => zet({ slots: slots.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const nieuw = () => {
    const vorige = slots[slots.length - 1];
    zet({ slots: [...slots, { id: nieuwSlotId(), dag: vorige?.dag || dagen[0] || '', van: vorige?.van || '08:00', tot: vorige?.tot || '17:00', aantal: vorige?.aantal || 1 }] });
  };
  const weg = (s) => {
    const st = slotStand(item, s.id);
    if (slotVast(item, s)) return;
    if (st?.bezet && !window.confirm(`Op dit tijdvak staan ${st.bezet} ${st.bezet === 1 ? 'vrijwilliger' : 'vrijwilligers'} ingepland. Toch verwijderen? Crewdesk behoudt de shift en zet er een vlag op.`)) return;
    zet({ slots: slots.filter((x) => x.id !== s.id) });
  };
  const toch = (s) => {
    if (!window.confirm('Dit tijdvak is al verzonden naar de vrijwilligers. Wijzig je dag, uren of aantal, dan moeten ze opnieuw bevestigen en krijgt de shift in Crewdesk een vlag. Toch wijzigen?')) return;
    zetSlot(s.id, { toch_wijzigen: true });
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', color: '#101828', fontSize: 13 }}>
      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label style={label}>Naam van de post
          <input style={veld} disabled={!schrijven} defaultValue={item.naam || ''} key={`n${item.id}${item.naam}`} onBlur={(e) => { const v = e.target.value.trim(); if ((item.naam || '') !== v) onWijzigItem(item.id, { naam: v || null }); }} /></label>
        <label style={label}>Taak in Crewdesk{!taken.length && ' (de lijst verschijnt zodra het plan in Crewdesk gekoppeld is)'}
          {taken.length
            ? <select style={veld} disabled={!schrijven} value={post.taak_id || ''} onChange={(e) => { const t = taken.find((x) => x.id === e.target.value); zet({ taak_id: t?.id || null, taak: t?.naam || null }); }}>
                <option value="">Kies een taak</option>
                {taken.map((t) => <option key={t.id} value={t.id}>{t.ouder ? `\u00A0\u00A0\u00A0${t.naam}` : t.naam}</option>)}
              </select>
            : <input style={veld} disabled={!schrijven} placeholder="Steward" defaultValue={post.taak || ''} key={`t${item.id}${post.taak}`} onBlur={(e) => { const v = e.target.value.trim(); if ((post.taak || '') !== v) zet({ taak: v || null }); }} />}
        </label>
        <label style={label}>Instructie voor de steward
          <textarea style={{ ...veld, height: 64, padding: 8, resize: 'vertical' }} disabled={!schrijven} defaultValue={post.instructie || ''} key={`i${item.id}${post.instructie}`} onBlur={(e) => { const v = e.target.value.trim(); if ((post.instructie || '') !== v) zet({ instructie: v || null }); }} /></label>
      </div>
      <div style={kop}><span style={{ flex: 1 }}>Bezetting</span><span>{slots.length} {slots.length === 1 ? 'tijdvak' : 'tijdvakken'}</span></div>
      {slots.map((s) => {
        const st = slotStand(item, s.id); const vast = slotVast(item, s) || !schrijven;
        return (
          <div key={s.id} style={{ padding: '10px 12px', borderTop: '1px solid #EEF0F3', borderLeft: st?.gewijzigd_na_verzenden ? `3px solid ${ORANJE}` : undefined, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr 0.8fr', gap: 6 }}>
              <label style={label}>Dag
                {dagen.length && (!s.dag || dagen.includes(s.dag)) && !vrij[s.id]
                  ? <select style={veld} disabled={vast} value={s.dag || ''} onChange={(e) => { if (e.target.value === '__ander') { setVrij((v) => ({ ...v, [s.id]: true })); return; } zetSlot(s.id, { dag: e.target.value }); }}>
                      <option value="">Kies</option>
                      {['opbouw', 'wedstrijd', '', 'afbouw'].map((soort) => {
                        const lijst = dagen.filter((d) => dagSoort(plan, d) === soort);
                        if (!lijst.length) return null;
                        const opties = lijst.map((d) => <option key={d} value={d}>{dagLabel(d)}</option>);
                        return soort ? <optgroup key={soort} label={soort[0].toUpperCase() + soort.slice(1)}>{opties}</optgroup> : opties;
                      })}
                      <option value="__ander">Andere dag…</option>
                    </select>
                  : <input style={veld} type="date" disabled={vast} defaultValue={s.dag || ''} key={`d${s.id}${s.dag}`} onBlur={(e) => { if (dagGeldig(e.target.value) && e.target.value !== s.dag) zetSlot(s.id, { dag: e.target.value }); }} />}
              </label>
              <label style={label}>Van
                <input style={veld} disabled={vast} defaultValue={s.van || ''} key={`v${s.id}${s.van}`} placeholder="08:00" onBlur={(e) => { const v = normTijd(e.target.value); if (v && v !== s.van) zetSlot(s.id, { van: v }); else e.target.value = s.van || ''; }} /></label>
              <label style={label}>Tot
                <input style={veld} disabled={vast} defaultValue={s.tot || ''} key={`t${s.id}${s.tot}`} placeholder="17:00" onBlur={(e) => { const v = normTijd(e.target.value); if (v && v !== s.tot) zetSlot(s.id, { tot: v }); else e.target.value = s.tot || ''; }} /></label>
              <label style={label}>Aantal
                <input style={veld} inputMode="numeric" disabled={vast} defaultValue={s.aantal || ''} key={`a${s.id}${s.aantal}`} onBlur={(e) => { const v = Math.max(1, Math.min(500, parseInt(e.target.value, 10) || 0)); if (v && v !== s.aantal) zetSlot(s.id, { aantal: v }); else e.target.value = s.aantal || ''; }} /></label>
            </div>
            {st?.namen?.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 6px' }}>
                {st.namen.map((x, k) => { const ns = NAAM_STATUS[x.s] || NAAM_STATUS.ingepland; return (
                  <span key={k} title={`${ns.naam}${x.g ? ` · ${x.g}` : ''}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '2px 7px', background: '#F1F3F6', fontSize: 12, textDecoration: x.s === 'geweigerd' ? 'line-through' : undefined }}>
                    <span style={{ width: 7, height: 7, borderRadius: 4, background: ns.kleur, flex: 'none' }} />{naamTekst(x)}
                  </span>
                ); })}
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12, color: G }}>
              {st ? <span><Bezetting bezet={Number(st.bezet) || 0} nodig={Number(s.aantal) || 0} /> ingepland in Crewdesk</span> : <span>Nog niet in Crewdesk</span>}
              {overNacht(s) && <span>· loopt door tot de volgende dag</span>}
              {st?.verzonden && !s.toch_wijzigen && <span style={{ color: ROOD, fontWeight: 600 }}>· verzonden, vast</span>}
              {s.toch_wijzigen && <span style={{ color: ORANJE, fontWeight: 600 }}>· wordt gewijzigd na verzenden</span>}
              {st?.gewijzigd_na_verzenden && <span style={{ color: ORANJE, fontWeight: 600 }}>· gewijzigd na verzenden, wacht op nieuwe bevestiging</span>}
              <span style={{ flex: 1 }} />
              {st?.shift_id && crewInst(plan).event_id && <a href={`${CREWDESK_URL}/admin/events/${crewInst(plan).event_id}/shifts/${st.shift_id}`} target="_blank" rel="noreferrer" style={{ fontSize: 12, fontWeight: 600, color: '#0E7490' }}>Openen in Crewdesk</a>}
              {schrijven && slotVast(item, s) && <button type="button" style={{ ...knop, height: 26, fontSize: 12 }} onClick={() => toch(s)}>Toch wijzigen</button>}
              {schrijven && !slotVast(item, s) && <button type="button" style={{ ...knop, height: 26, fontSize: 12, color: ROOD }} onClick={() => weg(s)}>Verwijderen</button>}
            </div>
          </div>
        );
      })}
      {!slots.length && <div style={{ padding: '8px 12px', color: G, borderTop: '1px solid #EEF0F3' }}>Nog geen tijdvak. Voeg er een toe: per tijdvak maakt Crewdesk een shift.</div>}
      {schrijven && <div style={{ padding: 12, borderTop: `1px solid ${L}`, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" style={knop} onClick={nieuw}>Tijdvak toevoegen</button>
        <button type="button" style={knop} disabled={!slots.length} title="Tijdvakken en taak kopiëren om ze op een andere post te plakken" onClick={() => zetKlembord(item)}>Kopieer bezetting</button>
      </div>}
      {schrijven && klembord?.slots?.length > 0 && klembord.van !== undefined && <div style={{ padding: '0 12px 12px', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ color: G, fontSize: 12, flexBasis: '100%' }}>Gekopieerd: {kortKlembord(klembord)}{klembord.taak ? ` (${klembord.taak})` : ''}</span>
        <button type="button" style={knop} onClick={() => zet(plakBezetting(item, klembord, false))}>Plakken erbij</button>
        <button type="button" style={knop} onClick={() => { const vast = slots.filter((x) => slotVast(item, x)).length; if (slots.length && !window.confirm(`De ${slots.length - vast} tijdvakken van deze post vervangen${vast ? ` (${vast} verzonden blijven staan)` : ''}?`)) return; zet(plakBezetting(item, klembord, true)); }}>Plakken in plaats van</button>
      </div>}
      {slots.length > 0 && <div style={{ padding: '0 12px 12px', color: G, fontSize: 12 }}>{slots.map(slotLabel).join(' · ')}</div>}
    </div>
  );
}
