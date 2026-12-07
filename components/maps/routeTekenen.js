// Route langs de weg (OSRM van FOSSGIS: auto, fiets, te voet) of recht.
// Uit Editor.jsx gehaald: de body van een useEffect; Editor roept dit aan met zijn
// state, refs en callbacks. Geeft de opruimfunctie terug.

import { zetCursor } from './cursor';
import * as geo from './geo';
import * as turf from '@turf/turf';

export default function routeTekenen(ctx) {
  // ctx is een functie: de waarden worden pas gelezen als het effect loopt (zoals de oorspronkelijke closure).
  const { kaartKlaar, maakItem, wijzigItem, mapRef, naTekenenRef, profielRef, routeKlaarRef, routeRef, routeTerugRef, routeTekenRef, setMelding, setRouteInfo, st, tdFeature, tdRef } = ctx();
    const map = mapRef.current;
    if (!map || !kaartKlaar) return;
    const teken = () => {
      const r = routeRef.current;
      const coords = r.segmenten.flat();
      const f = [];
      if (coords.length > 1) f.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: coords }, properties: {} });
      r.punten.forEach((p, i) => f.push({ type: 'Feature', geometry: { type: 'Point', coordinates: p }, properties: { eerste: i === 0, i } }));
      const data = { type: 'FeatureCollection', features: f };
      if (map.getSource('fm-route')) map.getSource('fm-route').setData(data);
      else {
        map.addSource('fm-route', { type: 'geojson', data });
        map.addLayer({ id: 'fm-route-l', type: 'line', source: 'fm-route', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#E11D48', 'line-width': 4, 'line-opacity': 0.85 } });
        map.addLayer({ id: 'fm-route-p', type: 'circle', source: 'fm-route', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': ['case', ['get', 'eerste'], 6, 4.5], 'circle-color': '#ffffff', 'circle-stroke-color': '#E11D48', 'circle-stroke-width': 2 } });
      }
      const L = coords.length > 1 ? geo.lengte({ type: 'LineString', coordinates: coords }) : 0;
      setRouteInfo(r.punten.length ? { n: r.punten.length, km: L / 1000, bewerk: !!r.bewerk } : null);
    };
    routeTekenRef.current = teken;
    // Hulp bij het tekenen, zoals in routeplanners: een hol bolletje op de lijn waar je kan slepen voor een nieuw punt,
    // en een stippellijn van het uiteinde waar je verder tekent naar de muis.
    const hulp = (punt, band) => {
      const f = [];
      if (punt) f.push({ type: 'Feature', geometry: { type: 'Point', coordinates: punt }, properties: {} });
      if (band) f.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: band }, properties: {} });
      const data = { type: 'FeatureCollection', features: f };
      if (map.getSource('fm-route-hulp')) map.getSource('fm-route-hulp').setData(data);
      else if (f.length) {
        map.addSource('fm-route-hulp', { type: 'geojson', data });
        map.addLayer({ id: 'fm-route-hb', type: 'line', source: 'fm-route-hulp', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#E11D48', 'line-width': 2, 'line-dasharray': [1.5, 2], 'line-opacity': 0.8 } });
        map.addLayer({ id: 'fm-route-hp', type: 'circle', source: 'fm-route-hulp', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 6, 'circle-color': '#ffffff', 'circle-opacity': 0.9, 'circle-stroke-color': '#E11D48', 'circle-stroke-width': 2 } });
      }
    };
    // Het uiteinde waar een klik verder tekent: bij een nieuwe route het laatste punt, bij aanpassen het gekozen uiteinde.
    const actiefEinde = () => { const r = routeRef.current; if (!r.punten.length) return null; if (!r.bewerk) return r.punten[r.punten.length - 1]; return r.verleng === 'begin' ? r.punten[0] : r.verleng ? r.punten[r.punten.length - 1] : null; };
    const haal = async (a, b, recht = false) => {
      const prof = profielRef.current;
      if (recht || prof === 'recht') return [a, b];
      try {
        const url = `https://routing.openstreetmap.de/routed-${prof}/route/v1/driving/${a[0]},${a[1]};${b[0]},${b[1]}?overview=full&geometries=geojson`;
        const res = await fetch(url);
        const j = await res.json();
        const c = j.routes?.[0]?.geometry?.coordinates;
        if (!c?.length) throw new Error('geen route');
        // Begin en einde exact op de aangeklikte punten.
        return [a, ...c, b];
      } catch {
        setMelding('Geen route gevonden (of geen verbinding): dit stuk is recht getekend.');
        return [a, b];
      }
    };
    // Punten verslepen terwijl je nog tekent: de stukken ervoor en erna volgen opnieuw de weg.
    let sleep = null; let negeerTot = 0; let volgTimer = null;
    const neer = (e) => {
      if (st.current.gereedschap !== 'route' || !routeRef.current.punten.length || !map.getLayer('fm-route-p')) return;
      const box = [[e.point.x - 7, e.point.y - 7], [e.point.x + 7, e.point.y + 7]];
      const hit = map.queryRenderedFeatures(box, { layers: ['fm-route-p'] })[0];
      const r0 = routeRef.current;
      if (!hit) {
        // Op de lijn zelf: een tussenpunt invoegen en meteen slepen (zoals in Google Maps).
        if (r0.punten.length < 2 || !map.queryRenderedFeatures(box, { layers: ['fm-route-l'] }).length) return;
        const p = [e.lngLat.lng, e.lngLat.lat];
        let k = 0; let best = Infinity;
        r0.segmenten.forEach((seg, j) => {
          if (seg.length < 2) return;
          const d = turf.pointToLineDistance(turf.point(p), turf.lineString(seg), { units: 'meters' });
          if (d < best) { best = d; k = j; }
        });
        const oud = r0.segmenten[k];
        r0.punten.splice(k + 1, 0, p);
        r0.segmenten.splice(k, 1, [r0.punten[k], p], [p, r0.punten[k + 2]]);
        e.preventDefault();
        sleep = { i: k + 1, bewogen: false, nieuw: true, oud };
        teken();
        map.dragPan.disable();
        zetCursor(map, 'sleep', 'grabbing');
        return;
      }
      e.preventDefault();
      sleep = { i: hit.properties.i, bewogen: false };
      map.dragPan.disable();
      zetCursor(map, 'sleep', 'grabbing');
    };
    const beweeg = (e) => {
      if (!sleep) {
        if (st.current.gereedschap === 'route' && map.getLayer('fm-route-p')) {
          const box = [[e.point.x - 7, e.point.y - 7], [e.point.x + 7, e.point.y + 7]];
          const opPunt = map.queryRenderedFeatures(box, { layers: ['fm-route-p'] }).length > 0;
          const opLijn = !opPunt && routeRef.current.punten.length > 1 && map.getLayer('fm-route-l') && map.queryRenderedFeatures(box, { layers: ['fm-route-l'] }).length > 0;
          zetCursor(map, 'route', opPunt ? 'grab' : opLijn ? 'copy' : '');
          let spook = null;
          if (opLijn) { try { spook = turf.nearestPointOnLine(turf.lineString(routeRef.current.segmenten.flat()), [e.lngLat.lng, e.lngLat.lat]).geometry.coordinates; } catch {} }
          const eind = !opPunt && !opLijn ? actiefEinde() : null;
          hulp(spook, eind ? [eind, [e.lngLat.lng, e.lngLat.lat]] : null);
        } else if (map.getSource('fm-route-hulp')) hulp(null, null);
        return;
      }
      hulp(null, null);
      sleep.recht = !!e.originalEvent?.shiftKey;
      const r = routeRef.current; const i = sleep.i;
      const p = [e.lngLat.lng, e.lngLat.lat];
      r.punten[i] = p; sleep.bewogen = true;
      if (i > 0) r.segmenten[i - 1] = [r.punten[i - 1], p];
      if (i < r.punten.length - 1) r.segmenten[i] = [p, r.punten[i + 1]];
      teken();
      // Even stilhouden tijdens het slepen: de lijn volgt dan al de weg, zodat je ziet wat loslaten geeft.
      clearTimeout(volgTimer);
      if (!sleep.recht) volgTimer = setTimeout(async () => {
        const werk = [];
        if (i > 0) werk.push([i - 1, r.punten[i - 1], p]);
        if (i < r.punten.length - 1) werk.push([i, p, r.punten[i + 1]]);
        for (const [k, a, b] of werk) {
          const seg = await haal(a, b);
          if (sleep && sleep.i === i && routeRef.current === r && r.punten[i] === p) r.segmenten[k] = seg; else return;
        }
        teken();
      }, 220);
    };
    const los = async () => {
      if (!sleep) return;
      const { i, bewogen, nieuw, oud, recht } = sleep; sleep = null; clearTimeout(volgTimer);
      map.dragPan.enable(); zetCursor(map, 'sleep', '');
      if (!bewogen) {
        if (nieuw) {
          // Enkel geklikt op de lijn: geen nieuw punt, de oude stukken terug.
          const r = routeRef.current;
          r.punten.splice(i, 1); r.segmenten.splice(i - 1, 2, oud);
          negeerTot = Date.now() + 400;
          teken();
        }
        return;
      }
      negeerTot = Date.now() + 400; // de klik na het loslaten zet geen nieuw punt
      const r = routeRef.current;
      const werk = [];
      if (i > 0) werk.push([i - 1, r.punten[i - 1], r.punten[i]]);
      if (i < r.punten.length - 1) werk.push([i, r.punten[i], r.punten[i + 1]]);
      for (const [k, a, b] of werk) {
        const seg = await haal(a, b, recht);
        if (routeRef.current === r && r.punten[k] === a) r.segmenten[k] = seg;
      }
      teken();
    };
    let klikBeurt = 0; // telt klikken en dubbelklikken, zodat een dubbelklik een wachtende verlenging afbreekt
    const klik = async (e) => {
      const s0 = st.current;
      if (!s0.schrijven || s0.gereedschap !== 'route') return;
      if (Date.now() < negeerTot) return;
      const p = [e.lngLat.lng, e.lngLat.lat];
      const r = routeRef.current;
      const recht = !!e.originalEvent?.shiftKey; // Shift ingedrukt: dit stuk recht, zonder de weg te volgen
      // Een bestaande route aanpassen. Verlengen doe je vanaf een uiteinde: klik op het begin- of eindpunt (of op de
      // groene +) en klik dan verder. Een losse klik naast de lijn doet niets, zodat je nooit per ongeluk een stuk bijzet.
      if (r.bewerk) {
        if (r.punten.length < 2) return;
        const box = [[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]];
        const puntHit = map.getLayer('fm-route-p') && map.queryRenderedFeatures(box, { layers: ['fm-route-p'] })[0];
        if (puntHit) {
          const k = puntHit.properties.i;
          if (k === 0 || k === r.punten.length - 1) { const kant = k === 0 ? 'begin' : 'einde'; r.verleng = r.verleng === kant ? null : kant; setMelding(r.verleng ? `Klik verder om de route aan het ${kant} te verlengen. Klik nog eens op het punt om te stoppen.` : 'Verlengen gestopt.'); hulp(null, null); }
          return;
        }
        if (map.getLayer('fm-route-l') && map.queryRenderedFeatures(box, { layers: ['fm-route-l'] }).length) return;
        if (!r.verleng) { setMelding('Verlengen: klik eerst op het begin- of eindpunt van de route en klik dan verder.'); return; }
        // Even wachten: de eerste klik van een dubbelklik mag geen stuk bijzetten.
        const beurt = ++klikBeurt;
        await new Promise((res) => setTimeout(res, 220));
        if (beurt !== klikBeurt || routeRef.current !== r) return;
        const eerste = r.punten[0]; const laatste = r.punten[r.punten.length - 1];
        const d = map.project(r.verleng === 'begin' ? eerste : laatste);
        if (Math.hypot(d.x - e.point.x, d.y - e.point.y) < 8) return;
        if (r.verleng === 'begin') {
          r.punten.unshift(p); r.segmenten.unshift([p, eerste]); teken();
          const seg = await haal(p, eerste, recht);
          if (routeRef.current === r && r.punten[0] === p) r.segmenten[0] = seg;
        } else {
          r.punten.push(p); const plek = r.segmenten.length; r.segmenten.push([laatste, p]); teken();
          const seg = await haal(laatste, p, recht);
          if (routeRef.current === r && r.punten[plek + 1] === p) r.segmenten[plek] = seg;
        }
        teken();
        return;
      }
      const vorige = r.punten[r.punten.length - 1];
      if (vorige) { const q = map.project(vorige); if (Math.hypot(q.x - e.point.x, q.y - e.point.y) < 6) return; }
      r.punten.push(p);
      if (vorige) {
        const plek = r.segmenten.length; r.segmenten.push([vorige, p]); teken();
        const seg = await haal(vorige, p, recht);
        if (routeRef.current === r && r.segmenten[plek]) { r.segmenten[plek] = seg; }
      }
      teken();
    };
    const klaar = () => {
      const r = routeRef.current;
      const coords = r.segmenten.flat().filter((c, i, a) => i === 0 || c[0] !== a[i - 1][0] || c[1] !== a[i - 1][1]);
      routeRef.current = { punten: [], segmenten: [] };
      hulp(null, null);
      teken();
      if (coords.length < 2) return;
      // Vereenvoudigen (±1 m): de weg blijft gevolgd, maar zonder honderden knooppunten.
      let lijnC = coords;
      try { if (coords.length > 20) lijnC = turf.simplify(turf.lineString(coords), { tolerance: 0.00001, highQuality: true }).geometry.coordinates; } catch {}
      const geometrie = { type: 'LineString', coordinates: lijnC.map((c) => c.map((v) => Math.round(v * 1e7) / 1e7)) };
      const route = { profiel: profielRef.current, punten: r.punten };
      if (r.bewerk) {
        const oud = st.current.items.find((x) => x.id === r.bewerk);
        if (!oud) return;
        wijzigItem(oud.id, { geometrie, parameters: { ...(oud.parameters || {}), route } });
        try { tdRef.current?.updateFeatureGeometry(oud.id, geometrie); } catch {}
        setMelding(`Route aangepast: ${geo.getal(geo.lengte(geometrie) / 1000, 2)} km. Ctrl Z zet de vorige versie terug.`);
        naTekenenRef.current?.([oud.id]);
        return;
      }
      const it = maakItem({ soort: 'lijn', geometrie, parameters: { route } });
      tdRef.current?.addFeatures([tdFeature(it)]);
      setMelding(`Route van ${geo.getal(geo.lengte(it.geometrie) / 1000, 2)} km getekend.`);
      naTekenenRef.current?.([it.id]);
    };
    const terug = () => {
      const r = routeRef.current;
      r.punten.pop(); r.segmenten.pop();
      teken();
    };
    routeKlaarRef.current = klaar;
    routeTerugRef.current = terug;
    // Een punt weghalen (dubbelklik of rechtsklik op het punt): de stukken ervoor en erna worden één stuk langs de weg.
    const puntWeg = async (i) => {
      const r = routeRef.current;
      if (!(i >= 0 && r.punten.length > 2 && (r.bewerk || i < r.punten.length - 1))) return false;
      r.punten.splice(i, 1);
      if (i === 0) r.segmenten.splice(0, 1);
      else if (i === r.punten.length) r.segmenten.splice(i - 1, 1);
      else {
        const a = r.punten[i - 1]; const b = r.punten[i];
        r.segmenten.splice(i - 1, 2, [a, b]);
        teken();
        const seg = await haal(a, b);
        if (routeRef.current === r && r.punten[i - 1] === a && r.punten[i] === b) r.segmenten[i - 1] = seg;
      }
      teken();
      return true;
    };
    const rechts = (e) => {
      if (st.current.gereedschap !== 'route' || !routeRef.current.punten.length || !map.getLayer('fm-route-p')) return;
      const box = [[e.point.x - 7, e.point.y - 7], [e.point.x + 7, e.point.y + 7]];
      const hit = map.queryRenderedFeatures(box, { layers: ['fm-route-p'] })[0];
      if (!hit) return;
      e.preventDefault(); e.originalEvent?.stopPropagation?.();
      puntWeg(hit.properties.i);
    };
    const dubbel = async (e) => {
      if (st.current.gereedschap !== 'route' || !routeRef.current.punten.length) return;
      e.preventDefault();
      klikBeurt += 1;
      // Dubbelklik op een tussenpunt (of een eindpunt bij aanpassen): punt weg, de weg opnieuw volgen.
      const r = routeRef.current;
      const box = [[e.point.x - 7, e.point.y - 7], [e.point.x + 7, e.point.y + 7]];
      const hit = map.getLayer('fm-route-p') && map.queryRenderedFeatures(box, { layers: ['fm-route-p'] })[0];
      const i = hit ? hit.properties.i : -1;
      if (await puntWeg(i)) return;
      if (r.bewerk) return;
      // Enkel afwerken bij een echte dubbelklik op hetzelfde punt (niet bij twee snelle klikken op andere plaatsen).
      const laatste = routeRef.current.punten[routeRef.current.punten.length - 1];
      const q = map.project(laatste);
      if (Math.hypot(q.x - e.point.x, q.y - e.point.y) < 10) klaar();
    };
    map.on('click', klik);
    map.on('dblclick', dubbel);
    map.on('contextmenu', rechts);
    map.on('mousedown', neer); map.on('mousemove', beweeg); map.on('mouseup', los);
    map.on('touchstart', neer); map.on('touchmove', beweeg); map.on('touchend', los);
    return () => {
      map.off('click', klik); map.off('dblclick', dubbel); map.off('contextmenu', rechts); clearTimeout(volgTimer);
      try { if (map.getSource('fm-route-hulp')) map.getSource('fm-route-hulp').setData({ type: 'FeatureCollection', features: [] }); } catch {}
      map.off('mousedown', neer); map.off('mousemove', beweeg); map.off('mouseup', los);
      map.off('touchstart', neer); map.off('touchmove', beweeg); map.off('touchend', los);
    };
}
