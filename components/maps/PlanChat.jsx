'use client';

// Chat per plan, opgebouwd zoals een berichtenapp: een lijst met gesprekken (de groep "Iedereen in het plan" en
// privégesprekken per collega) en per gesprek de berichten als ballonnen. Live via Realtime (maps.plan_chat),
// bewaard zodat wie later binnenkomt alles terugziet. Een bericht kan naar een item verwijzen (klik: de kaart
// zoomt ernaartoe) en kan een antwoord zijn op een ander bericht. Wie typt, zie je onderaan het gesprek.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { maps } from './db';
import { Icoon } from './iconen';
import { kleurVoor } from './Aanwezigheid';

const VELDEN = 'id, plan_id, user_id, naam, tekst, item_id, aan, aan_naam, antwoord_op, created_at';
const ALLE = 'alle';
const gelezenSleutel = (planId) => `fm-chat-gelezen-${planId}`;
const uur = (t) => new Date(t).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' });
const dagKey = (t) => new Date(t).toDateString();
function dagNaam(t) {
  const d = new Date(t); const nu = new Date(); const gis = new Date(); gis.setDate(nu.getDate() - 1);
  if (d.toDateString() === nu.toDateString()) return 'Vandaag';
  if (d.toDateString() === gis.toDateString()) return 'Gisteren';
  const dagen = (nu - d) / 86400000;
  return d.toLocaleDateString('nl-BE', dagen < 6 ? { weekday: 'long' } : { weekday: 'short', day: 'numeric', month: 'short', ...(d.getFullYear() !== nu.getFullYear() ? { year: 'numeric' } : {}) });
}
// In de gesprekkenlijst: vandaag het uur, deze week de dag, anders de datum.
function kortTijd(t) {
  const d = new Date(t); const nu = new Date();
  if (d.toDateString() === nu.toDateString()) return uur(t);
  if ((nu - d) / 86400000 < 6) return d.toLocaleDateString('nl-BE', { weekday: 'short' });
  return d.toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' });
}
const initialen = (n) => (n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || '?';
function leesGelezen(planId) {
  try {
    const v = localStorage.getItem(gelezenSleutel(planId)); if (!v) return {};
    const n = Number(v); if (Number.isFinite(n)) return { [ALLE]: n }; // oude vorm: één tijdstip voor alles
    return JSON.parse(v) || {};
  } catch { return {}; }
}

function Avatar({ id, naam, groep = false, online = false, klein = false }) {
  return (
    <span className={`fm-chat-av${klein ? ' klein' : ''}`} style={{ background: groep ? '#1d1d1b' : kleurVoor(id) }} aria-hidden="true">
      {groep ? <Icoon naam="collegas" maat={klein ? 14 : 20} /> : initialen(naam)}
      {online && <span className="fm-chat-av-online" />}
    </span>
  );
}

// chatRef.current = (b) => …: Editor geeft uit Realtime nieuwe berichten, weggehaalde ({ _weg }) en typen ({ _typt }) door.
export default function PlanChat({ planId, mijnId, mijnNaam, anderen = [], chatRef, gekozen = null, naamVan, onToon, zendTypt }) {
  const [uit, setUit] = useState(false); const [open, setOpen] = useState(false); const [lijst, setLijst] = useState([]); const [leden, setLeden] = useState([]);
  const [gesprek, setGesprek] = useState(null); // null = gesprekkenlijst, ALLE of het id van een collega
  const [tekst, setTekst] = useState(''); const [metItem, setMetItem] = useState(false); const [antwoord, setAntwoord] = useState(null);
  const [fout, setFout] = useState(''); const [bezig, setBezig] = useState(false); const [zoek, setZoek] = useState('');
  const [typen, setTypen] = useState({}); // uid → { naam, aan, tot }
  const [gelezen, setGelezen] = useState(() => leesGelezen(planId));
  const lijstRef = useRef(null); const invoerRef = useRef(null); const laatstGetypt = useRef(0);

  const laad = useCallback(async () => {
    const { data, error } = await maps().from('plan_chat').select(VELDEN).eq('plan_id', planId).order('created_at', { ascending: false }).limit(300);
    if (error) { setFout('Chat niet beschikbaar.'); return; }
    setLijst((data || []).reverse());
  }, [planId]);
  useEffect(() => { laad(); }, [laad]);
  useEffect(() => { maps().rpc('plan_leden', { p_plan: planId }).then(({ data }) => setLeden((data || []).filter((l) => l.user_id !== mijnId))); }, [planId, mijnId]);
  useEffect(() => {
    if (!chatRef) return undefined;
    chatRef.current = (b) => {
      if (b?._weg) { setLijst((l) => l.filter((x) => x.id !== b._weg)); return; }
      if (b?._typt) { const t = b._typt; if (!t.uid || t.uid === mijnId) return; setTypen((m) => ({ ...m, [t.uid]: { naam: t.naam, aan: t.aan || null, tot: Date.now() + 4000 } })); return; }
      setLijst((l) => (l.some((x) => x.id === b.id) ? l : [...l, b].slice(-500)));
      // Wie een bericht stuurt, typt niet meer.
      setTypen((m) => { if (!m[b.user_id]) return m; const n = { ...m }; delete n[b.user_id]; return n; });
    };
    return () => { chatRef.current = null; };
  }, [chatRef, mijnId]);
  // Typen verloopt vanzelf.
  useEffect(() => {
    const ids = Object.keys(typen); if (!ids.length) return undefined;
    const t = setTimeout(() => setTypen((m) => Object.fromEntries(Object.entries(m).filter(([, v]) => v.tot > Date.now()))), 1000);
    return () => clearTimeout(t);
  }, [typen]);

  const sleutelVan = useCallback((b) => (!b.aan ? ALLE : b.user_id === mijnId ? b.aan : b.user_id), [mijnId]);
  const online = useMemo(() => new Set(anderen.map((p) => p.uid)), [anderen]);
  const naamVanUid = useCallback((uid) => leden.find((l) => l.user_id === uid)?.naam || anderen.find((p) => p.uid === uid)?.naam
    || [...lijst].reverse().find((b) => b.user_id === uid)?.naam || [...lijst].reverse().find((b) => b.aan === uid)?.aan_naam || 'Collega', [leden, anderen, lijst]);

  // Gesprekken: de groep altijd bovenaan, dan de privégesprekken met het laatste bericht eerst.
  const gesprekken = useMemo(() => {
    const m = new Map([[ALLE, { key: ALLE, berichten: [] }]]);
    for (const b of lijst) { const k = sleutelVan(b); if (!m.has(k)) m.set(k, { key: k, berichten: [] }); m.get(k).berichten.push(b); }
    const g = [...m.values()].map((x) => {
      const laatste = x.berichten[x.berichten.length - 1] || null; const sinds = gelezen[x.key] || 0;
      return { ...x, laatste, ongelezen: x.berichten.filter((b) => b.user_id !== mijnId && new Date(b.created_at).getTime() > sinds).length };
    });
    return [g.find((x) => x.key === ALLE), ...g.filter((x) => x.key !== ALLE).sort((a, b) => new Date(b.laatste?.created_at || 0) - new Date(a.laatste?.created_at || 0))];
  }, [lijst, gelezen, sleutelVan, mijnId]);
  const totaalOngelezen = gesprekken.reduce((t, g) => t + g.ongelezen, 0);
  const huidig = gesprek ? gesprekken.find((g) => g.key === gesprek) || { key: gesprek, berichten: [], ongelezen: 0 } : null;
  // Collega's zonder gesprek (om er een te starten), online eerst.
  const nieuweMensen = useMemo(() => {
    const met = new Set(gesprekken.map((g) => g.key)); const uit = new Map();
    for (const p of anderen) if (p.uid && p.uid !== mijnId && !met.has(p.uid)) uit.set(p.uid, { uid: p.uid, naam: p.naam || naamVanUid(p.uid) });
    for (const l of leden) if (!met.has(l.user_id) && !uit.has(l.user_id)) uit.set(l.user_id, { uid: l.user_id, naam: l.naam });
    const z = zoek.trim().toLowerCase();
    return [...uit.values()].filter((p) => !z || p.naam.toLowerCase().includes(z)).sort((a, b) => (online.has(b.uid) - online.has(a.uid)) || a.naam.localeCompare(b.naam, 'nl'));
  }, [gesprekken, anderen, leden, zoek, online, mijnId, naamVanUid]);

  // Gelezen: zodra een gesprek open staat, tot het laatste bericht erin.
  const laatsteInGesprek = huidig?.laatste ? new Date(huidig.laatste.created_at).getTime() : 0;
  useEffect(() => {
    if (!open || !gesprek) return;
    setGelezen((g) => { const t = Math.max(laatsteInGesprek, Date.now()); const n = { ...g, [gesprek]: t }; try { localStorage.setItem(gelezenSleutel(planId), JSON.stringify(n)); } catch { /* geen opslag */ } return n; });
  }, [open, gesprek, laatsteInGesprek, planId]);
  // Onderaan beginnen, en meeschuiven bij een nieuw bericht als je al onderaan stond.
  const n = huidig?.berichten.length || 0;
  useEffect(() => { const el = lijstRef.current; if (el) el.scrollTop = el.scrollHeight; }, [gesprek, open]);
  useEffect(() => { const el = lijstRef.current; if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 160) el.scrollTop = el.scrollHeight; }, [n]);
  useEffect(() => {
    if (!open) return undefined;
    const t = (e) => { if (e.key !== 'Escape') return; if (gesprek) setGesprek(null); else setOpen(false); };
    window.addEventListener('keydown', t); return () => window.removeEventListener('keydown', t);
  }, [open, gesprek]);
  useEffect(() => { if (gesprek) setTimeout(() => invoerRef.current?.focus(), 30); setAntwoord(null); setMetItem(false); setFout(''); }, [gesprek]);
  // Invoerveld groeit mee met de tekst (tot 6 regels).
  useEffect(() => { const t = invoerRef.current; if (!t) return; t.style.height = 'auto'; t.style.height = `${Math.min(t.scrollHeight, 132)}px`; }, [tekst, gesprek]);

  const typ = (v) => {
    setTekst(v);
    if (v && Date.now() - laatstGetypt.current > 2500) { laatstGetypt.current = Date.now(); zendTypt?.({ uid: mijnId, naam: mijnNaam, aan: gesprek === ALLE ? null : gesprek }); }
  };
  const stuur = async () => {
    const t = tekst.trim(); if (!t || bezig || !gesprek) return;
    setBezig(true); setFout('');
    const prive = gesprek !== ALLE;
    const rij = { plan_id: planId, user_id: mijnId, naam: (mijnNaam || '').slice(0, 120), tekst: t.slice(0, 2000), item_id: metItem && gekozen ? gekozen.id : null, aan: prive ? gesprek : null, aan_naam: prive ? naamVanUid(gesprek).slice(0, 120) : null, antwoord_op: antwoord?.id || null };
    const { data, error } = await maps().from('plan_chat').insert(rij).select(VELDEN).single();
    setBezig(false);
    if (error) { setFout('Bericht niet verstuurd. Probeer opnieuw.'); return; }
    setTekst(''); setMetItem(false); setAntwoord(null); laatstGetypt.current = 0;
    setLijst((l) => (l.some((x) => x.id === data.id) ? l : [...l, data]));
    requestAnimationFrame(() => { const el = lijstRef.current; if (el) el.scrollTop = el.scrollHeight; invoerRef.current?.focus(); });
  };
  const weg = async (b) => { const { error } = await maps().from('plan_chat').delete().eq('id', b.id); if (!error) setLijst((l) => l.filter((x) => x.id !== b.id)); };
  const opBericht = (id) => { const el = lijstRef.current?.querySelector(`[data-bericht="${id}"]`); if (!el) return; el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('flits'); setTimeout(() => el.classList.remove('flits'), 1200); };

  const titelVan = (key) => (key === ALLE ? 'Iedereen in het plan' : naamVanUid(key));
  const voorbeeld = (g) => {
    const b = g.laatste; if (!b) return g.key === ALLE ? 'Bericht aan iedereen met toegang tot dit plan' : 'Nog geen berichten';
    const wie = b.user_id === mijnId ? 'Jij: ' : g.key === ALLE ? `${(b.naam || 'Collega').split(' ')[0]}: ` : '';
    return `${wie}${b.tekst.replace(/\s+/g, ' ')}`;
  };
  const typtIn = (key) => Object.entries(typen).filter(([uid, v]) => v.tot > Date.now() && (key === ALLE ? !v.aan : v.aan === mijnId && uid === key)).map(([uid, v]) => (v.naam || naamVanUid(uid)).split(' ')[0]);
  const inGroep = anderen.length;

  const gesprekkenLijst = (
    <>
      <div className="fm-chat-kop">
        <b>Chat</b>
        <span className="fm-sub">{inGroep ? `${inGroep} ${inGroep === 1 ? 'collega' : "collega's"} nu in het plan` : 'Niemand anders nu in het plan'}</span>
        <button type="button" className="fm-x" aria-label="Sluiten" onClick={() => setOpen(false)}><Icoon naam="sluit" maat={14} /></button>
      </div>
      <div className="fm-chat-gesprekken">
        {gesprekken.map((g) => {
          const t = typtIn(g.key);
          return (
            <button key={g.key} type="button" className={`fm-chat-gesprek${g.ongelezen ? ' nieuw' : ''}`} onClick={() => setGesprek(g.key)}>
              <Avatar id={g.key} naam={titelVan(g.key)} groep={g.key === ALLE} online={g.key !== ALLE && online.has(g.key)} />
              <span className="midden">
                <span className="rij1"><b>{titelVan(g.key)}</b>{g.laatste && <span className="tijd">{kortTijd(g.laatste.created_at)}</span>}</span>
                <span className="rij2"><span className={`voorbeeld${t.length ? ' typt' : ''}`}>{t.length ? `${t.join(', ')} ${t.length > 1 ? 'typen' : 'typt'}…` : voorbeeld(g)}</span>{g.ongelezen > 0 && <span className="teller">{g.ongelezen > 99 ? '99+' : g.ongelezen}</span>}</span>
              </span>
            </button>
          );
        })}
        {(nieuweMensen.length > 0 || zoek) && (
          <>
            <div className="fm-chat-sectie">Nieuw privégesprek</div>
            {leden.length > 8 && <div className="fm-chat-zoek"><input value={zoek} placeholder="Zoek een collega" onChange={(e) => setZoek(e.target.value)} onKeyDown={(e) => e.stopPropagation()} /></div>}
            {nieuweMensen.map((p) => (
              <button key={p.uid} type="button" className="fm-chat-gesprek" onClick={() => { setGesprek(p.uid); setZoek(''); }}>
                <Avatar id={p.uid} naam={p.naam} online={online.has(p.uid)} />
                <span className="midden"><span className="rij1"><b>{p.naam}</b></span><span className="rij2"><span className="voorbeeld">{online.has(p.uid) ? 'Nu in het plan' : 'Collega'}</span></span></span>
              </button>
            ))}
            {!nieuweMensen.length && <div className="fm-sub" style={{ padding: '4px 14px 10px' }}>Niemand gevonden.</div>}
          </>
        )}
        {fout && !lijst.length && <div className="fm-sub" style={{ padding: 14 }}>{fout}</div>}
      </div>
    </>
  );

  const groep = gesprek === ALLE;
  const berichten = huidig?.berichten || [];
  const byId = new Map(lijst.map((b) => [b.id, b]));
  const t = gesprek ? typtIn(gesprek) : [];
  const gesprekScherm = gesprek && (
    <>
      <div className="fm-chat-kop gesprek">
        <button type="button" className="fm-chat-terug" aria-label="Terug naar de gesprekken" onClick={() => setGesprek(null)}>
          <Icoon naam="terug" maat={16} />{totaalOngelezen - (huidig?.ongelezen || 0) > 0 && <span className="fm-chat-badge klein">{totaalOngelezen - (huidig?.ongelezen || 0)}</span>}
        </button>
        <Avatar id={gesprek} naam={titelVan(gesprek)} groep={groep} online={!groep && online.has(gesprek)} klein />
        <span className="titel"><b>{titelVan(gesprek)}</b><span className="fm-sub">{t.length ? `${t.join(', ')} ${t.length > 1 ? 'typen' : 'typt'}…` : groep ? `Iedereen met toegang · ${inGroep} nu in het plan` : online.has(gesprek) ? 'Nu in het plan' : 'Privégesprek'}</span></span>
        <button type="button" className="fm-x" aria-label="Sluiten" onClick={() => setOpen(false)}><Icoon naam="sluit" maat={14} /></button>
      </div>
      <div className="fm-chat-lijst" ref={lijstRef}>
        {!berichten.length && <div className="fm-chat-leeg">{groep ? 'Nog geen berichten. Wat je hier schrijft, ziet iedereen met toegang tot dit plan.' : `Start een privégesprek met ${titelVan(gesprek)}. Enkel jullie twee zien deze berichten.`}</div>}
        {berichten.map((b, i) => {
          const vorig = berichten[i - 1]; const volgend = berichten[i + 1];
          const nieuweDag = !vorig || dagKey(vorig.created_at) !== dagKey(b.created_at);
          const zelfdeAls = (x) => x && x.user_id === b.user_id && dagKey(x.created_at) === dagKey(b.created_at) && Math.abs(new Date(x.created_at) - new Date(b.created_at)) < 5 * 60000;
          const eerste = nieuweDag || !zelfdeAls(vorig); const laatste = !zelfdeAls(volgend);
          const ik = b.user_id === mijnId; const it = b.item_id ? naamVan?.(b.item_id) : null; const op = b.antwoord_op ? byId.get(b.antwoord_op) : null;
          return (
            <div key={b.id}>
              {nieuweDag && <div className="fm-chat-dag"><span>{dagNaam(b.created_at)}</span></div>}
              <div className={`fm-chat-regel${ik ? ' ik' : ''}${eerste ? ' eerste' : ''}${laatste ? ' laatste' : ''}`}>
                {!ik && groep && (laatste ? <Avatar id={b.user_id} naam={b.naam} klein /> : <span className="fm-chat-av-plek" />)}
                <div className="fm-chat-ballon" data-bericht={b.id}>
                  {!ik && groep && eerste && <div className="wie" style={{ color: kleurVoor(b.user_id) }}>{b.naam || 'Collega'}</div>}
                  {b.antwoord_op && (
                    <button type="button" className="fm-chat-citaat" onClick={() => op && opBericht(op.id)} disabled={!op}>
                      <b style={{ color: op ? kleurVoor(op.user_id) : undefined }}>{op ? (op.user_id === mijnId ? 'Jij' : op.naam || 'Collega') : 'Bericht'}</b>
                      <span>{op ? op.tekst : 'Weggehaald bericht'}</span>
                    </button>
                  )}
                  {it && <button type="button" className="fm-chat-item" onClick={() => onToon?.(b.item_id)}><Icoon naam="locatie" maat={12} />{it}</button>}
                  <span className="tekst">{b.tekst}</span>
                  <span className="tijd">{uur(b.created_at)}</span>
                  <span className="acties">
                    <button type="button" title="Antwoorden" aria-label="Antwoorden" onClick={() => { setAntwoord(b); invoerRef.current?.focus(); }}><Icoon naam="terug" maat={13} /></button>
                    {ik && <button type="button" title="Weghalen" aria-label="Weghalen" onClick={() => weg(b)}><Icoon naam="prullenbak" maat={13} /></button>}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
        {t.length > 0 && <div className="fm-chat-regel"><div className="fm-chat-ballon typt" aria-label={`${t.join(', ')} typt`}><span /><span /><span /></div></div>}
      </div>
      {fout && <div className="fm-melding fout" style={{ margin: '0 8px 6px' }}>{fout}</div>}
      <div className="fm-chat-invoer">
        {antwoord && (
          <div className="fm-chat-bijlage">
            <span className="streep" style={{ background: kleurVoor(antwoord.user_id) }} />
            <span className="inhoud"><b>Antwoord aan {antwoord.user_id === mijnId ? 'jezelf' : antwoord.naam || 'collega'}</b><span>{antwoord.tekst}</span></span>
            <button type="button" className="fm-x" aria-label="Niet antwoorden" onClick={() => setAntwoord(null)}><Icoon naam="sluit" maat={14} /></button>
          </div>
        )}
        {metItem && gekozen && (
          <div className="fm-chat-bijlage">
            <Icoon naam="locatie" maat={14} />
            <span className="inhoud"><b>Over</b><span>{naamVan?.(gekozen.id) || 'het gekozen item'}</span></span>
            <button type="button" className="fm-x" aria-label="Item niet meesturen" onClick={() => setMetItem(false)}><Icoon naam="sluit" maat={14} /></button>
          </div>
        )}
        <div className="fm-chat-rij">
          {gekozen && <button type="button" className={`fm-chat-rond${metItem ? ' aan' : ''}`} title={`${naamVan?.(gekozen.id) || 'Het gekozen item'} meesturen: wie klikt, ziet het op de kaart`} aria-label="Gekozen item meesturen" onClick={() => setMetItem((x) => !x)}><Icoon naam="locatie" maat={16} /></button>}
          <textarea ref={invoerRef} rows={1} value={tekst} placeholder={groep ? 'Bericht aan iedereen' : `Bericht aan ${titelVan(gesprek).split(' ')[0]}`} maxLength={2000}
            onChange={(e) => typ(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); stuur(); } if (e.key === 'Escape') { e.preventDefault(); if (antwoord) setAntwoord(null); else setGesprek(null); } }} />
          <button type="button" className="fm-chat-rond stuur" aria-label="Versturen" disabled={!tekst.trim() || bezig} onClick={stuur}><Icoon naam="verder" maat={16} /></button>
        </div>
      </div>
    </>
  );

  // Bolletjes rechtsonder op de kaart (zoals Messenger): de groep, de recentste privégesprekken en een knop voor een
  // nieuw gesprek. Een klik opent het gesprek in een venster ernaast; de kaart blijft bruikbaar.
  const bollen = [gesprekken[0], ...gesprekken.slice(1).filter((g) => g.laatste).slice(0, 3)];
  const openGesprek = (key) => { if (open && gesprek === key) { setOpen(false); return; } setGesprek(key); setOpen(true); };
  return (
    <div className="fm-chat">
      <div className="fm-chatbollen">
        {uit && bollen.map((g) => (
          <button key={g.key} type="button" className={`fm-chatbol${open && gesprek === g.key ? ' aan' : ''}`} aria-label={`Chat: ${titelVan(g.key)}`} onClick={() => openGesprek(g.key)}>
            <Avatar id={g.key} naam={titelVan(g.key)} groep={g.key === ALLE} online={g.key !== ALLE && online.has(g.key)} />
            {g.ongelezen > 0 && <span className="fm-chat-badge">{g.ongelezen > 9 ? '9+' : g.ongelezen}</span>}
            <span className="fm-chatbol-naam">{titelVan(g.key)}{typtIn(g.key).length ? ' · typt…' : ''}</span>
          </button>
        ))}
        {uit && (
          <button type="button" className={`fm-chatbol nieuw${open && !gesprek ? ' aan' : ''}`} aria-label="Alle gesprekken en nieuw bericht" onClick={() => { if (open && !gesprek) { setOpen(false); return; } setGesprek(null); setOpen(true); }}>
            <Icoon naam="plus" maat={20} />
            <span className="fm-chatbol-naam">Nieuw bericht</span>
          </button>
        )}
        {/* Eén chatknop: klik en de gesprekken klappen open als bolletjes erboven; nog eens klikken klapt alles dicht. */}
        <button type="button" className={`fm-chatbol hoofd${uit ? ' aan' : ''}`} aria-expanded={uit} aria-label="Chat" onClick={() => { if (uit) { setUit(false); setOpen(false); } else setUit(true); }}>
          <Icoon naam="chat" maat={22} />
          {!uit && totaalOngelezen > 0 && <span className="fm-chat-badge">{totaalOngelezen > 99 ? '99+' : totaalOngelezen}</span>}
          {!uit && <span className="fm-chatbol-naam">Chat{totaalOngelezen ? ` · ${totaalOngelezen} nieuw` : ''}</span>}
        </button>
      </div>
      {open && <div className="fm-chat-paneel" role="dialog" aria-label="Chat">{gesprek ? gesprekScherm : gesprekkenLijst}</div>}
    </div>
  );
}
