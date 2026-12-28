// Hoogteraster van Vlaanderen op ongeveer 1 m: het maaiveld en de hoogte van alles wat erop staat.
import { hoogteUrl, leesTiff } from '../maps/hoogte';
import { inVlaanderenBox } from './bron';

export async function haalRaster(bbox, { signal, max = 1600 } = {}) {
  if (!inVlaanderenBox(bbox)) return null; const kx = Math.cos((((bbox[1] + bbox[3]) / 2) * Math.PI) / 180) * 111320; const bm = (bbox[2] - bbox[0]) * kx; const hm = (bbox[3] - bbox[1]) * 111200; const f = Math.max(1, bm / max, hm / max); const w = Math.max(8, Math.round(bm / f)); const h = Math.max(8, Math.round(hm / f));
  try {
    const [dtm, dsm] = await Promise.all(['DTM', 'DSM'].map(async (l) => { let r = null; for (let i = 0; i < 3; i++) { r = await fetch(hoogteUrl(bbox, w, h, l), { signal }).catch((e) => { if (signal?.aborted || i === 2) throw e; return null; }); if (r?.ok || (r && r.status < 500)) break; if (i < 2) await new Promise((ok) => setTimeout(ok, 900 * (i + 1))); } if (!r?.ok || !/tiff/i.test(r.headers.get('content-type') || '')) throw new Error('geen hoogte'); return leesTiff(await r.arrayBuffer()); }));
    if (dtm.w !== dsm.w || dtm.h !== dsm.h) return null; const boven = new Float32Array(dtm.z.length); let n = 0; for (let i = 0; i < boven.length; i++) { const v = dsm.z[i] - dtm.z[i]; if (v === v) { boven[i] = v; n += 1; } } // eslint-disable-line no-self-compare
    return n ? { bbox, w: dtm.w, h: dtm.h, maaiveld: dtm.z, boven } : null;
  } catch (e) { if (signal?.aborted) throw e; return null; }
}
