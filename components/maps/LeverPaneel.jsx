'use client';

// Paneel Leverpunten: de lijst per leverancier, of één leverpunt met wat er geleverd wordt, wanneer, wie uitzet,
// een opmerking voor de chauffeur en een foto van de plek (opladen, plakken of uit Street View, met aanduidingen).
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { sb, BUCKET, publiekeUrl, foutTekst } from './db';
import { bevestig } from './dialoog';
import { useLeveranciers } from './leveranciers';
import { leverLijst, leverTitel, leverLabel, leverInhoud, leverExtra, inhoudTekst, perLeverancier, leverSamenvatting, wanneerTekst, ophaalTekst, wijzigLeverpunt, leveringenOp, nieuweLevering, plekVan, LEVER_KLEUR } from './leverpunten';
import { startStraat, maakStraatFoto, sluitStraat, straatSteun, straatOpen } from './straatfoto';

const G = '#5B6472'; const L = '#E4E7EC';
const kop = { padding: '8px 12px', background: '#F1F3F6', fontSize: 11.5, fontWeight: 600, color: G };
const veld = { height: 32, border: '1px solid #C4CAD4', padding: '0 8px', font: 'inherit', background: '#fff', width: '100%', boxSizing: 'border-box' };
const knop = { height: 32, padding: '0 12px', border: '1px solid #C4CAD4', background: '#fff', font: 'inherit', fontWeight: 600, cursor: 'pointer' };
const zwart = { ...knop, background: '#101828', color: '#fff', borderColor: '#101828' };
const lab = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: G, minWidth: 0 };
const vak = (lp, gekozen = false) => ({ width: 30, height: 30, flex: 'none', border: `2px solid ${LEVER_KLEUR}`, color: gekozen ? '#fff' : LEVER_KLEUR, background: gekozen ? '#101828' : '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12 });

// Een foto verkleinen tot hoogstens 2000 px en als JPEG in de bucket zetten. Geeft het pad terug.
export async function bewaarLeverFoto(planId, lpId, bron) {
  let beeld;
  try { beeld = await createImageBitmap(bron, { imageOrientation: 'from-image' }); } catch { beeld = await new Promise((ok, nok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => nok(new Error('geen leesbare foto')); i.src = URL.createObjectURL(bron); }); }
  const s = Math.min(1, 2000 / Math.max(beeld.width, beeld.height));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(beeld.width * s)); c.height = Math.max(1, Math.round(beeld.height * s));
  c.getContext('2d').drawImage(beeld, 0, 0, c.width, c.height); beeld.close?.();
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.86));
  if (!blob) throw new Error('de foto kon niet gemaakt worden');
  const pad = `${planId}/lever/${lpId}-${Date.now()}.jpg`;
  const { error } = await sb().storage.from(BUCKET).upload(pad, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw error;
  return { pad, blob };
}

function Veld({ titel, waarde, onZet, schrijven, type = 'text', lijst = null, breed = false }) {
  return (
    <label style={{ ...lab, gridColumn: breed ? '1 / -1' : undefined }}>{titel}
      <input style={veld} type={type} list={lijst || undefined} disabled={!schrijven} defaultValue={waarde || ''} key={`${titel}${waarde || ''}`}
        onBlur={(e) => { const v = e.target.value.trim(); if (v !== (waarde || '')) onZet(v); }} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }} />
    </label>
  );
}

export default function LeverPaneel({ plan, items, elementenMap, lagenMap, schrijven, onPlan, gekozen, onKies, onToon, onItems, onVerplaats, onKiesItem, onPdf, bezigPdf = '' }) {
  const lijst = useMemo(() => leverLijst(plan), [plan?.instellingen?.leverpunten]); // eslint-disable-line react-hooks/exhaustive-deps
  const itemsMap = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const levs = useLeveranciers();
  const lp = lijst.find((l) => l.id === gekozen) || null;
  const [bezig, setBezig] = useState(''); const [fout, setFout] = useState('');
  const [teken, setTeken] = useState(null); // { bron, Scherm } voor het tekenscherm
  const [straat, setStraat] = useState(null); // 'balk' | 'venster' voor dit leverpunt
  const bestand = useRef(null);
  const lpRef = useRef(lp); lpRef.current = lp;
  const zetLijst = (n) => onPlan?.({ instellingen: { ...(plan.instellingen || {}), leverpunten: n } });
  const zet = (patch) => lp && zetLijst(wijzigLeverpunt(leverLijst(plan), lp.id, patch));
  // Een foto pas uit de opslag halen als geen ander leverpunt (zelfde plek, ander moment) ze nog gebruikt.
  const ruimFoto = (pad) => { if (pad && !leverLijst(plan).some((l) => plekVan(l) !== plekVan(lpRef.current) && l.foto === pad)) sb().storage.from(BUCKET).remove([pad]).then(() => {}, () => {}); };
  useEffect(() => { setFout(''); setStraat(null); }, [gekozen]);
  useEffect(() => () => sluitStraat(), []);

  const openTeken = async (bron) => {
    try { await import('../mobiel/eventdag.css'); const m = await import('../mobiel/FotoTekenen'); setTeken({ bron, Scherm: m.default }); } catch (e) { setFout(foutTekst(e)); }
  };
  // Een nieuwe foto: bewaren, bij het punt zetten en het tekenscherm openen om aan te duiden.
  const neemFoto = async (bron, { aanduiden = true } = {}) => {
    const doel = lpRef.current; if (!doel || !bron) return;
    setBezig('Foto bewaren…'); setFout('');
    try {
      const { pad, blob } = await bewaarLeverFoto(plan.id, doel.id, bron);
      const oud = doel.foto;
      zetLijst(wijzigLeverpunt(leverLijst(plan), doel.id, { foto: pad }));
      if (oud && oud !== pad) ruimFoto(oud);
      if (aanduiden) await openTeken(URL.createObjectURL(blob));
    } catch (e) { setFout(`Niet bewaard: ${foutTekst(e)}`); }
    setBezig('');
  };
  const plak = async () => {
    setFout('');
    try {
      const stukken = await navigator.clipboard.read();
      for (const s of stukken) { const t = s.types.find((x) => x.startsWith('image/')); if (t) { await neemFoto(await s.getType(t)); return; } }
      setFout('Er staat geen afbeelding op het klembord. Maak eerst een schermafbeelding.');
    } catch { setFout('De browser gaf geen toegang tot het klembord. Gebruik Foto opladen.'); }
  };
  const openStraat = async () => {
    setFout('');
    const hoe = await startStraat(lp, { onFoto: (blob) => { setStraat(null); neemFoto(blob); }, onFout: setFout, onDicht: () => setStraat(null) });
    if (hoe === 'geblokkeerd') { setFout('De browser hield het venster tegen. Klik nog eens op Street View, of sta pop-ups toe voor Toolen.'); setStraat(null); } else setStraat(hoe);
  };
  const fotoUitVenster = async () => {
    setBezig('Foto maken…'); setFout('');
    try { const blob = await maakStraatFoto(); sluitStraat(); setBezig(''); setStraat(null); await neemFoto(blob); }
    catch (e) { setBezig(''); if (e?.name !== 'NotAllowedError') setFout(`Geen foto: ${e?.message || e}`); }
  };

  if (!lp) {
    const groepen = perLeverancier(lijst);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', color: '#101828', fontSize: 13 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 12, flexWrap: 'wrap' }}>
          <b style={{ fontSize: 15 }}>Leverpunten</b><span style={{ color: G }}>{lijst.length ? leverSamenvatting(lijst) : ''}</span><span style={{ flex: 1 }} />
          <button type="button" style={knop} disabled={!lijst.length || !!bezigPdf} onClick={() => onPdf?.(null)}>{bezigPdf && !bezigPdf.startsWith('@') ? bezigPdf : 'PDF Leverplan'}</button>
        </div>
        {!lijst.length && <div style={{ padding: '0 12px 12px', color: G }}>Nog geen leverpunten. Selecteer de elementen die samen geleverd worden, kies Leverpunt en klik op de kaart waar ze gelost worden.</div>}
        {groepen.map((g) => (
          <div key={g.naam} style={{ borderTop: `1px solid ${L}` }}>
            <div style={{ ...kop, display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ flex: 1 }}>{g.naam}</span>{groepen.length > 1 && <button type="button" style={{ ...knop, height: 26, fontSize: 11.5 }} disabled={!!bezigPdf} onClick={() => onPdf?.(g.naam)}>PDF</button>}</div>
            {g.punten.map((p) => { const inh = leverInhoud(p, itemsMap, elementenMap, lagenMap); return (
              <button type="button" key={p.id} onClick={() => { onKies(p.id); onToon?.(p); }} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', background: '#fff', borderWidth: '1px 0 0', borderStyle: 'solid', borderColor: '#EEF0F3', width: '100%', textAlign: 'left', font: 'inherit', cursor: 'pointer' }}>
                <span style={vak(p)}>{leverLabel(p)}</span>
                <span style={{ minWidth: 0, flex: 1 }}><b style={{ display: 'block' }}>{p.naam || leverTitel(p)}</b><span style={{ color: G, fontSize: 12 }}>{[wanneerTekst(p), ophaalTekst(p) ? `ophalen ${ophaalTekst(p)}` : '', inh.length ? inhoudTekst(inh) : 'Nog niets gekoppeld'].filter(Boolean).join(' · ')}</span></span>
              </button>); })}
          </div>
        ))}
      </div>
    );
  }

  const steun = straatSteun();
  const opPlek = leveringenOp(lijst, lp).sort((a, b) => String(a.dag || '9999').localeCompare(String(b.dag || '9999')) || String(a.uur || '').localeCompare(String(b.uur || '')));
  const nieuw = () => { const r = nieuweLevering(leverLijst(plan), lp, [], { leverancier: lp.leverancier || '' }); zetLijst(r.lijst); onKies(r.lp.id); };
  const zetOp = (id, patch) => zetLijst(wijzigLeverpunt(leverLijst(plan), id, patch));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', color: '#101828', fontSize: 13 }}>
      <div style={{ padding: 12, borderBottom: `1px solid ${L}`, display: 'flex', gap: 10, alignItems: 'center' }}>
        <span style={vak(lp, true)}>{leverLabel(lp)}</span>
        <div style={{ flex: 1, minWidth: 0 }}><b style={{ fontSize: 15, display: 'block' }}>{lp.naam || leverTitel(lp)}</b><span style={{ color: G }}>{opPlek.length} {opPlek.length === 1 ? 'levering' : 'leveringen'} op deze plek</span></div>
        <button type="button" style={knop} onClick={() => onKies(null)}>Alle punten</button>
      </div>
      <datalist id="fm-lever-levs">{levs.map((l) => <option key={l.id} value={l.naam} />)}</datalist>
      <div style={kop}>De plek</div>
      <div style={{ padding: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <Veld titel="Waar lossen" breed waarde={lp.naam} schrijven={schrijven} onZet={(v) => zet({ naam: v })} />
        <Veld titel="Contact ter plaatse" waarde={lp.contact} schrijven={schrijven} onZet={(v) => zet({ contact: v })} />
        <Veld titel="Telefoon" type="tel" waarde={lp.tel} schrijven={schrijven} onZet={(v) => zet({ tel: v })} />
        <Veld titel="Uitzetten door" breed waarde={lp.uitzetten} schrijven={schrijven} onZet={(v) => zet({ uitzetten: v })} />
      </div>
      <div style={{ padding: '0 12px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {lp.foto
          ? <img src={publiekeUrl(lp.foto)} alt={`Foto van ${leverTitel(lp)}`} style={{ width: '100%', maxHeight: 220, objectFit: 'contain', background: '#F1F3F6', border: `1px solid ${L}`, display: 'block' }} />
          : <div style={{ height: 64, background: '#F1F3F6', border: `1px solid ${L}`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: G }}>Nog geen foto van de plek</div>}
        {schrijven && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" style={zwart} disabled={!!bezig} onClick={openStraat}>Street View</button>
            <button type="button" style={knop} disabled={!!bezig} onClick={() => bestand.current?.click()}>Foto opladen</button>
            <button type="button" style={knop} disabled={!!bezig} onClick={plak}>Plakken</button>
            {lp.foto && <button type="button" style={knop} disabled={!!bezig} onClick={() => openTeken(publiekeUrl(lp.foto))}>Aanduiden</button>}
            {lp.foto && <button type="button" style={knop} disabled={!!bezig} onClick={async () => { if (await bevestig('De foto van dit leverpunt weghalen?', { ok: 'Weghalen', gevaar: true })) { const oud = lp.foto; zet({ foto: '' }); ruimFoto(oud); } }}>Weghalen</button>}
            <input ref={bestand} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) neemFoto(f); }} />
          </div>
        )}
        {straat === 'balk' && <div style={{ color: G }}>Het balkje van Toolen zweeft bovenop. Open daar Street View, zet het beeld goed en kies Maak foto. Kies in de vraag van de browser het venster van Street View. Sluit dat venster daarna zelf.</div>}
        {straat === 'venster' && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ color: G, flex: '1 1 180px' }}>{steun.vast ? 'Street View staat open in een eigen venster. Zet het beeld goed en kom terug naar Toolen.' : 'Street View staat open in een eigen venster. Maak daar een schermafbeelding en kies hier Plakken.'}</span>
            {steun.vast && <button type="button" style={zwart} disabled={!!bezig || !straatOpen()} onClick={fotoUitVenster}>Maak foto</button>}
          </div>
        )}
        {bezig && <div style={{ color: G }}>{bezig}</div>}
        {fout && <div role="alert" style={{ padding: '8px 10px', borderLeft: '3px solid #B42318', background: '#FEF3F2' }}>{fout}</div>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" style={knop} onClick={() => onToon?.(lp)}>Toon op kaart</button>
          {schrijven && <button type="button" style={knop} onClick={() => onVerplaats?.(lp.id)}>Verplaatsen</button>}
        </div>
      </div>
      <div style={{ ...kop, display: 'flex' }}><span style={{ flex: 1 }}>Leveringen op deze plek</span><span>{opPlek.length}</span></div>
      {opPlek.map((x, n) => {
        const aan = x.id === lp.id; const inh = leverInhoud(x, itemsMap, elementenMap, lagenMap);
        return (
          <div key={x.id} style={{ borderTop: `1px solid ${L}` }}>
            <button type="button" aria-expanded={aan} onClick={() => onKies(x.id)} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', background: aan ? '#F7F8FA' : '#fff', border: 0, width: '100%', textAlign: 'left', font: 'inherit', cursor: 'pointer', color: '#101828' }}>
              <span style={{ width: 22, height: 22, flex: 'none', background: aan ? '#101828' : '#fff', color: aan ? '#fff' : '#101828', border: '2px solid #101828', boxSizing: 'border-box', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 11 }}>{n + 1}</span>
              <span style={{ flex: 1, minWidth: 0 }}><b style={{ display: 'block' }}>{wanneerTekst(x) ? `Leveren ${wanneerTekst(x)}` : 'Nog geen leverdag'}</b><span style={{ color: G, fontSize: 12 }}>{[ophaalTekst(x) ? `Ophalen ${ophaalTekst(x)}` : '', x.leverancier, inh.length ? inhoudTekst(inh) : 'nog niets gekoppeld'].filter(Boolean).join(' · ')}</span></span>
            </button>
            {aan && (
              <div style={{ background: '#F7F8FA' }}>
                <div style={{ padding: '4px 12px 12px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <Veld titel="Leverancier" waarde={x.leverancier} lijst="fm-lever-levs" schrijven={schrijven} onZet={(v) => zetOp(x.id, { leverancier: v })} />
                  <Veld titel="Komt te staan" waarde={x.bestemming} schrijven={schrijven} onZet={(v) => zetOp(x.id, { bestemming: v })} />
                  <Veld titel="Leveren op" type="date" waarde={x.dag} schrijven={schrijven} onZet={(v) => zetOp(x.id, { dag: v })} />
                  <Veld titel="Kan tot en met" type="date" waarde={x.dag_tot} schrijven={schrijven} onZet={(v) => zetOp(x.id, { dag_tot: v })} />
                  <Veld titel="Leveren van" type="time" waarde={x.uur} schrijven={schrijven} onZet={(v) => zetOp(x.id, { uur: v })} />
                  <Veld titel="Tot" type="time" waarde={x.uur_tot} schrijven={schrijven} onZet={(v) => zetOp(x.id, { uur_tot: v })} />
                  <Veld titel="Ophalen op" type="date" waarde={x.ophaal_dag} schrijven={schrijven} onZet={(v) => zetOp(x.id, { ophaal_dag: v })} />
                  <Veld titel="Kan tot en met " type="date" waarde={x.ophaal_dag_tot} schrijven={schrijven} onZet={(v) => zetOp(x.id, { ophaal_dag_tot: v })} />
                  <Veld titel="Ophalen van" type="time" waarde={x.ophaal_uur} schrijven={schrijven} onZet={(v) => zetOp(x.id, { ophaal_uur: v })} />
                  <Veld titel="Tot " type="time" waarde={x.ophaal_uur_tot} schrijven={schrijven} onZet={(v) => zetOp(x.id, { ophaal_uur_tot: v })} />
                  <label style={{ ...lab, gridColumn: '1 / -1' }}>Opmerking bij deze levering
                    <textarea aria-label="Opmerking bij deze levering" style={{ ...veld, height: 64, padding: 8, resize: 'vertical' }} disabled={!schrijven} defaultValue={x.opmerking || ''} key={`${x.id}${x.opmerking || ''}`} onBlur={(e) => { const v = e.target.value.trim(); if (v !== (x.opmerking || '')) zetOp(x.id, { opmerking: v }); }} />
                  </label>
                </div>
                {(x.plan_stand || x.levering_id || x.ophaling_id) && <div style={{ padding: '0 12px 10px', color: x.plan_stand ? '#B54708' : G, fontSize: 12 }}>{x.plan_stand || `In de planning: ${[x.levering_id ? 'levering' : '', x.ophaling_id ? 'ophaling' : ''].filter(Boolean).join(' en ')}.`}</div>}
                {inh.map((r) => <div key={r.sleutel} role="button" tabIndex={0} onClick={() => onKiesItem?.(r.ids)} onKeyDown={(e) => { if (e.key === 'Enter') onKiesItem?.(r.ids); }} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 70px', gap: 8, padding: '8px 12px', borderTop: '1px solid #EEF0F3', cursor: 'pointer', background: '#fff' }}><span>{r.naam}{r.extra ? <span style={{ color: G }}> · {r.extra}</span> : null}</span><b style={{ textAlign: 'right' }}>{r.aantal || `${Math.round(r.meter)} m`}{r.los && schrijven ? <button type="button" aria-label={`${r.naam} weghalen`} title="Weghalen" onClick={(e) => { e.stopPropagation(); zetOp(x.id, { extra: leverExtra(x).filter((q) => q.id !== r.los) }); }} style={{ marginLeft: 8, border: 0, background: 'none', cursor: 'pointer', font: 'inherit', color: G, padding: 0 }}>×</button> : null}</b></div>)}
                {schrijven && (
                  <form key={`x${x.id}${leverExtra(x).length}`} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const naam = String(f.get('naam') || '').trim(); if (!naam) return; zetOp(x.id, { extra: [...leverExtra(x), { id: Math.random().toString(36).slice(2, 10), naam, aantal: Math.max(1, Math.round(Number(f.get('aantal')) || 1)) }] }); }} style={{ display: 'grid', gridTemplateColumns: '56px minmax(0, 1fr) auto', gap: 8, padding: '8px 12px', borderTop: '1px solid #EEF0F3', alignItems: 'end', background: '#fff' }}>
                    <label style={lab}>Aantal<input name="aantal" style={veld} inputMode="numeric" defaultValue="1" /></label>
                    <label style={lab}>Niet op de kaart<input name="naam" style={veld} placeholder="bv. klapstoelen" /></label>
                    <button type="submit" style={knop}>Toevoegen</button>
                  </form>
                )}
                <div style={{ padding: 12, display: 'flex', gap: 8, flexWrap: 'wrap', borderTop: '1px solid #EEF0F3' }}>
                  {schrijven && <button type="button" style={zwart} onClick={() => onItems?.(x.id)}>Items toevoegen</button>}
                  <button type="button" style={knop} disabled={!!bezigPdf} onClick={() => onPdf?.(x.leverancier || '', x.id)}>{bezigPdf && !bezigPdf.startsWith('@') ? bezigPdf : 'PDF'}</button>
                  {schrijven && <button type="button" style={{ ...knop, color: '#B42318' }} onClick={async () => { if (await bevestig(opPlek.length > 1 ? 'Deze levering verwijderen? De plek en de andere leveringen blijven staan, net als de elementen zelf.' : `${leverTitel(lp)} verwijderen? De elementen zelf blijven staan.`, { ok: 'Verwijderen', gevaar: true })) { const oud = opPlek.length > 1 ? '' : lp.foto; const rest = opPlek.find((q) => q.id !== x.id); zetLijst(leverLijst(plan).filter((l) => l.id !== x.id)); if (oud) ruimFoto(oud); onKies(rest ? rest.id : null); } }}>Verwijderen</button>}
                </div>
              </div>
            )}
          </div>
        );
      })}
      {schrijven && <div style={{ padding: 12, borderTop: `1px solid ${L}` }}><button type="button" style={zwart} onClick={nieuw}>Levering toevoegen</button></div>}
      {teken && createPortal(<teken.Scherm bron={teken.bron} onSluit={() => setTeken(null)} onKlaar={async (blob) => { const doel = lpRef.current; if (!doel) return; const { pad } = await bewaarLeverFoto(plan.id, doel.id, blob); const oud = doel.foto; zetLijst(wijzigLeverpunt(leverLijst(plan), doel.id, { foto: pad })); if (oud && oud !== pad) ruimFoto(oud); setTeken(null); }} />, document.body)}
    </div>
  );
}
