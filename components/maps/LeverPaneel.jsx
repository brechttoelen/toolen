'use client';

import { Icoon } from './iconen';
// Paneel Leverpunten: de lijst per leverancier, of één leverpunt met wat er geleverd wordt, wanneer, wie uitzet,
// een opmerking voor de chauffeur en een foto van de plek (opladen, plakken of uit Street View, met aanduidingen).
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { sb, BUCKET, publiekeUrl, foutTekst } from './db';
import { bevestig } from './dialoog';
import { useLeveranciers } from './leveranciers';
import { leverLijst, leverTitel, leverLabel, leverInhoud, leverExtra, inhoudTekst, perLeverancier, leverSamenvatting, wanneerTekst, ophaalTekst, wijzigLeverpunt, leveringenOp, nieuweLevering, plekVan, LEVER_KLEUR } from './leverpunten';
import { startStraat, maakStraatFoto, sluitStraat, straatSteun, straatOpen } from './straatfoto';
import Blok from './blok';
import { vanTot, minVoor } from './vanTot';
import Info from './info';
import { Rij, Knoppen, Gevaar, Samenvatting } from './paneelstijl';

// Opmaak: centrale paneelstijl (paneelstijl.jsx, maps.css). Enkel het nummervakje volgt de kleur van de kaart.
const vak = (gekozen = false) => ({ borderColor: LEVER_KLEUR, color: gekozen ? '#fff' : LEVER_KLEUR, background: gekozen ? 'var(--fm-zwart)' : '#fff' });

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

function Veld({ titel, waarde, onZet, schrijven, type = 'text', lijst = null, breed = false, min }) {
  return (
    <label className="fm-veld" style={breed ? { gridColumn: '1 / -1' } : undefined}>{titel}
      <input type={type} list={lijst || undefined} min={min} disabled={!schrijven} defaultValue={waarde || ''} key={`${titel}${waarde || ''}`}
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
      <div className="fm-lijf fm-lever">
        <Samenvatting groot={`${lijst.length} ${lijst.length === 1 ? 'leverpunt' : 'leverpunten'}`} klein={lijst.length ? leverSamenvatting(lijst) : null}>
          <button type="button" className="fm-knop zwart" disabled={!lijst.length || !!bezigPdf} onClick={() => onPdf?.(null)}>{bezigPdf && !bezigPdf.startsWith('@') ? bezigPdf : 'PDF Leverplan'}</button>
        </Samenvatting>
        {!lijst.length && <Blok titel="Nog geen leverpunten" vast info="Selecteer de elementen die samen geleverd worden, kies Leverpunt en klik op de kaart waar ze gelost worden." />}
        {groepen.map((g) => (
          <Blok key={g.naam} titel={g.naam} teller={g.punten.length} vast rechts={groepen.length > 1 ? <button type="button" className="fm-knop klein" disabled={!!bezigPdf} onClick={() => onPdf?.(g.naam)}>PDF</button> : null}>
            {g.punten.map((p) => { const inh = leverInhoud(p, itemsMap, elementenMap, lagenMap); return (
              <button type="button" key={p.id} className="fm-lprij" onClick={() => { onKies(p.id); onToon?.(p); }}>
                <span className="fm-lpnr" style={vak()}>{leverLabel(p)}</span>
                <span className="tekst"><b>{p.naam || leverTitel(p)}</b><small>{[wanneerTekst(p), ophaalTekst(p) ? `ophalen ${ophaalTekst(p)}` : '', inh.length ? inhoudTekst(inh) : 'Nog niets gekoppeld'].filter(Boolean).join(' · ')}</small></span>
              </button>); })}
          </Blok>
        ))}
      </div>
    );
  }

  const steun = straatSteun();
  const opPlek = leveringenOp(lijst, lp).sort((a, b) => String(a.dag || '9999').localeCompare(String(b.dag || '9999')) || String(a.uur || '').localeCompare(String(b.uur || '')));
  const nieuw = () => { const r = nieuweLevering(leverLijst(plan), lp, [], { leverancier: lp.leverancier || '' }); zetLijst(r.lijst); onKies(r.lp.id); };
  const zetOp = (id, patch) => zetLijst(wijzigLeverpunt(leverLijst(plan), id, patch));
  // Datums per paar: van komt nooit na tot (en omgekeerd), de andere kant schuift mee.
  const zetDag = (x, veld, waarde) => {
    const paar = veld.startsWith('ophaal') ? ['ophaal_dag', 'ophaal_dag_tot'] : ['dag', 'dag_tot'];
    const r = vanTot(x[paar[0]], x[paar[1]], veld === paar[0] ? 'van' : 'tot', waarde);
    zetOp(x.id, { [paar[0]]: r.van || '', [paar[1]]: r.tot || '' });
  };
  return (
    <div className="fm-lijf fm-lever">
      <div className="fm-lpkop">
        <span className="fm-lpnr groot" style={vak(true)}>{leverLabel(lp)}</span>
        <div className="tekst"><b>{lp.naam || leverTitel(lp)}</b><small>{opPlek.length} {opPlek.length === 1 ? 'levering' : 'leveringen'} op deze plek</small></div>
        <button type="button" className="fm-knop klein" onClick={() => onKies(null)}>Alle punten</button>
      </div>
      <datalist id="fm-lever-levs">{levs.map((l) => <option key={l.id} value={l.naam} />)}</datalist>
      <Blok titel="De plek" vast>
        <div className="fm-raster2">
          <Veld titel="Waar lossen" breed waarde={lp.naam} schrijven={schrijven} onZet={(v) => zet({ naam: v })} />
          <Veld titel="Contact ter plaatse" waarde={lp.contact} schrijven={schrijven} onZet={(v) => zet({ contact: v })} />
          <Veld titel="Telefoon" type="tel" waarde={lp.tel} schrijven={schrijven} onZet={(v) => zet({ tel: v })} />
          <Veld titel="Uitzetten door" breed waarde={lp.uitzetten} schrijven={schrijven} onZet={(v) => zet({ uitzetten: v })} />
        </div>
        {lp.foto
          ? <img className="fm-lpfoto" src={publiekeUrl(lp.foto)} alt={`Foto van ${leverTitel(lp)}`} />
          : <div className="fm-lpfoto leeg">Nog geen foto van de plek</div>}
        {schrijven && (
          <>
            <button type="button" className="fm-knop zwart" disabled={!!bezig} onClick={openStraat}>Street View openen</button>
            <Knoppen>
              <button type="button" className="fm-knop" disabled={!!bezig} onClick={() => bestand.current?.click()}>Foto opladen</button>
              <button type="button" className="fm-knop" disabled={!!bezig} onClick={plak}>Plakken</button>
            </Knoppen>
            {lp.foto && (
              <Knoppen>
                <button type="button" className="fm-knop" disabled={!!bezig} onClick={() => openTeken(publiekeUrl(lp.foto))}>Aanduiden</button>
                <button type="button" className="fm-knop" disabled={!!bezig} onClick={async () => { if (await bevestig('De foto van dit leverpunt weghalen?', { ok: 'Weghalen', gevaar: true })) { const oud = lp.foto; zet({ foto: '' }); ruimFoto(oud); } }}>Foto weghalen</button>
              </Knoppen>
            )}
            <input ref={bestand} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) neemFoto(f); }} />
          </>
        )}
        {straat === 'balk' && <div className="fm-sub">Open Street View in het zwevende balkje, zet het beeld goed en kies Maak foto.<Info>Kies in de vraag van de browser het venster van Street View. Sluit dat venster daarna zelf.</Info></div>}
        {straat === 'venster' && (
          <>
            <div className="fm-sub">Street View staat open in een eigen venster.<Info>{steun.vast ? 'Zet het beeld goed en kom terug naar Toolen om de foto te maken.' : 'Maak daar een schermafbeelding en kies hier Plakken.'}</Info></div>
            {steun.vast && <button type="button" className="fm-knop zwart" disabled={!!bezig || !straatOpen()} onClick={fotoUitVenster}>Maak foto</button>}
          </>
        )}
        {bezig && <div className="fm-sub">{bezig}</div>}
        {fout && <div role="alert" className="fm-melding fout">{fout}</div>}
        <Knoppen>
          <button type="button" className="fm-knop" onClick={() => onToon?.(lp)}>Toon op kaart</button>
          {schrijven && <button type="button" className="fm-knop" onClick={() => onVerplaats?.(lp.id)}>Verplaatsen</button>}
        </Knoppen>
      </Blok>
      {opPlek.map((x) => {
        const aan = x.id === lp.id; const inh = leverInhoud(x, itemsMap, elementenMap, lagenMap);
        return (
          <Blok key={x.id} titel={wanneerTekst(x) ? `Levering ${wanneerTekst(x)}` : 'Levering zonder dag'} open={aan} onWissel={(o) => { if (o) onKies(x.id); }}
            samen={inh.length ? inhoudTekst(inh) : 'Nog niets gekoppeld'}>
            <div className="fm-raster2">
              <Veld titel="Leverancier" waarde={x.leverancier} lijst="fm-lever-levs" schrijven={schrijven} onZet={(v) => zetOp(x.id, { leverancier: v })} />
              <Veld titel="Komt te staan" waarde={x.bestemming} schrijven={schrijven} onZet={(v) => zetOp(x.id, { bestemming: v })} />
              <Veld titel="Leveren op" type="date" waarde={x.dag} schrijven={schrijven} onZet={(v) => zetDag(x, 'dag', v)} />
              <Veld titel="Kan tot en met" type="date" waarde={x.dag_tot} schrijven={schrijven} onZet={(v) => zetDag(x, 'dag_tot', v)} min={minVoor(x.dag)} />
              <Veld titel="Leveren van" type="time" waarde={x.uur} schrijven={schrijven} onZet={(v) => zetOp(x.id, { uur: v })} />
              <Veld titel="Tot" type="time" waarde={x.uur_tot} schrijven={schrijven} onZet={(v) => zetOp(x.id, { uur_tot: v })} />
              <Veld titel="Ophalen op" type="date" waarde={x.ophaal_dag} schrijven={schrijven} onZet={(v) => zetDag(x, 'ophaal_dag', v)} min={minVoor(x.dag)} />
              <Veld titel="Kan tot en met " type="date" waarde={x.ophaal_dag_tot} schrijven={schrijven} onZet={(v) => zetDag(x, 'ophaal_dag_tot', v)} min={minVoor(x.ophaal_dag || x.dag)} />
              <Veld titel="Ophalen van" type="time" waarde={x.ophaal_uur} schrijven={schrijven} onZet={(v) => zetOp(x.id, { ophaal_uur: v })} />
              <Veld titel="Tot " type="time" waarde={x.ophaal_uur_tot} schrijven={schrijven} onZet={(v) => zetOp(x.id, { ophaal_uur_tot: v })} />
            </div>
            <label className="fm-veld">Opmerking bij deze levering
              <textarea aria-label="Opmerking bij deze levering" rows={3} disabled={!schrijven} defaultValue={x.opmerking || ''} key={`${x.id}${x.opmerking || ''}`} onBlur={(e) => { const v = e.target.value.trim(); if (v !== (x.opmerking || '')) zetOp(x.id, { opmerking: v }); }} />
            </label>
            {(x.plan_stand || x.levering_id || x.ophaling_id) && <div className="fm-sub" style={x.plan_stand ? { color: '#B54708' } : undefined}>{x.plan_stand || `In de planning: ${[x.levering_id ? 'levering' : '', x.ophaling_id ? 'ophaling' : ''].filter(Boolean).join(' en ')}.`}</div>}
            {inh.map((r) => (
              <Rij key={r.sleutel} label={r.naam} sub={r.extra && r.extra !== 'meegeleverd' ? r.extra : null} waarde={r.aantal || `${Math.round(r.meter)} m`} onKlik={r.ids?.length ? () => onKiesItem?.(r.ids) : null}
                kind={r.los && schrijven ? <span role="button" tabIndex={0} className="fm-rijweg" aria-label={`${r.naam} weghalen`} title="Weghalen" onClick={(e) => { e.stopPropagation(); zetOp(x.id, { extra: leverExtra(x).filter((q) => q.id !== r.los) }); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); zetOp(x.id, { extra: leverExtra(x).filter((q) => q.id !== r.los) }); } }}><Icoon naam="sluit" maat={14} /></span> : null} />
            ))}
            {schrijven && (
              <form key={`x${x.id}${leverExtra(x).length}`} className="fm-lpextra" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const naam = String(f.get('naam') || '').trim(); if (!naam) return; zetOp(x.id, { extra: [...leverExtra(x), { id: Math.random().toString(36).slice(2, 10), naam, aantal: Math.max(1, Math.round(Number(f.get('aantal')) || 1)) }] }); }}>
                <label className="fm-veld">Aantal<input name="aantal" inputMode="numeric" defaultValue="1" /></label>
                <label className="fm-veld">Niet op de kaart<input name="naam" placeholder="bv. klapstoelen" /></label>
                <button type="submit" className="fm-knop">Toevoegen</button>
              </form>
            )}
            {schrijven && <button type="button" className="fm-knop zwart" onClick={() => onItems?.(x.id)}>Items toevoegen</button>}
            <Knoppen><button type="button" className="fm-knop" disabled={!!bezigPdf} onClick={() => onPdf?.(x.leverancier || '', x.id)}>{bezigPdf && !bezigPdf.startsWith('@') ? bezigPdf : 'PDF van deze levering'}</button></Knoppen>
            {schrijven && <Gevaar onKlik={async () => { if (await bevestig(opPlek.length > 1 ? 'Deze levering verwijderen? De plek en de andere leveringen blijven staan, net als de elementen zelf.' : `${leverTitel(lp)} verwijderen? De elementen zelf blijven staan.`, { ok: 'Verwijderen', gevaar: true })) { const oud = opPlek.length > 1 ? '' : lp.foto; const rest = opPlek.find((q) => q.id !== x.id); zetLijst(leverLijst(plan).filter((l) => l.id !== x.id)); if (oud) ruimFoto(oud); onKies(rest ? rest.id : null); } }}>{opPlek.length > 1 ? 'Levering verwijderen' : 'Leverpunt verwijderen'}</Gevaar>}
          </Blok>
        );
      })}
      {schrijven && <div className="fm-lpnieuw"><button type="button" className="fm-knop zwart" onClick={nieuw}>Levering toevoegen</button></div>}
      {teken && createPortal(<teken.Scherm bron={teken.bron} onSluit={() => setTeken(null)} onKlaar={async (blob) => { const doel = lpRef.current; if (!doel) return; const { pad } = await bewaarLeverFoto(plan.id, doel.id, blob); const oud = doel.foto; zetLijst(wijzigLeverpunt(leverLijst(plan), doel.id, { foto: pad })); if (oud && oud !== pad) ruimFoto(oud); setTeken(null); }} />, document.body)}
    </div>
  );
}
