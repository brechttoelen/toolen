// Een digitale kaart op een eigen domein: map.ostend2027.com, of map.ostend2027.com/vip.
const DOMEIN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/; const PAD = /^[a-z0-9][a-z0-9-]{0,38}$/;
const BEZET = new Set(['k', 'kd', 's', 'm', 'b', 'd', '3d', 'api', 'fonts']); // paden die Toolen zelf gebruikt
// Wat iemand intikt of plakt → { domein, pad } of { fout }. Leeg = geen eigen adres.
export function leesAdres(t) {
  const s = String(t || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[?#].*$/, '').replace(/\/+$/, ''); if (!s) return { domein: null, pad: '' };
  const [domein, ...rest] = s.split('/'); const pad = rest.join('/');
  if (!DOMEIN.test(domein) || domein.length > 190) return { fout: 'Dit is geen geldig domein. Voorbeeld: map.ostend2027.com' };
  if (/(^|\.)(toolen\.be|vercel\.app)$/.test(domein)) return { fout: 'Kies een domein van jezelf, geen adres van Toolen.' };
  if (pad && !PAD.test(pad)) return { fout: 'Na het domein kan er één woord staan, met kleine letters, cijfers en streepjes. Voorbeeld: map.ostend2027.com/vip' };
  if (BEZET.has(pad)) return { fout: `Het woord "${pad}" gebruikt Toolen zelf. Kies een ander.` };
  return { domein, pad };
}
export const toonAdres = (b) => (b?.domein ? `${b.domein}${b.domein_pad ? `/${b.domein_pad}` : ''}` : '');
// Bij "map.ostend2027.com" heet het record "map". Bij .co.uk en dergelijke is dit een benadering.
export const recordNaam = (domein) => { const d = String(domein || '').split('.'); return d.length > 2 ? d.slice(0, -2).join('.') : '@'; };
// Het adres voor de link en de QR-code: het eigen domein zodra dat aanstaat, anders dat van Toolen.
export const linkVan = (b, oorsprong) => (b.domein && b.instellingen?.eigenAdres ? `https://${toonAdres(b)}` : `${oorsprong}/k/${b.slug}`);
// Hoever staat de koppeling? 'dns' = nog geen record, 'vercel' = record staat er maar Toolen antwoordt nog niet, 'ok' = klaar.
export async function kijkDomein(domein, haal = fetch) {
  const json = async (u) => { const c = new AbortController(); const t = setTimeout(() => c.abort(), 9000); try { const r = await haal(u, { signal: c.signal, cache: 'no-store', credentials: 'omit' }); return r.ok ? await r.json() : null; } catch { return null; } finally { clearTimeout(t); } };
  if ((await json(`https://${domein}/k/domein.json`))?.toolen === true) return 'ok';
  const l = await Promise.all(['CNAME', 'A'].map((t) => json(`https://dns.google/resolve?name=${encodeURIComponent(domein)}&type=${t}`)));
  if (l.every((x) => !x)) return 'onbekend'; return l.some((x) => x?.Answer?.length) ? 'vercel' : 'dns';
}
