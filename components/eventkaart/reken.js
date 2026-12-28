import { bouwOndergrond, meetBomen } from './ondergrond';
import { bladProjectie } from './projectie';
import { kaderVan } from './meetkunde';

export function rekenOndergrond({ bronnen, raster, blad, opties, bomen }) {
  const p = bladProjectie(blad); const og = bouwOndergrond({ ...bronnen, raster }, { m: p.lokaal.m, ll: p.lokaal.ll, kader: kaderVan([p.kaderM]), opties });
  return { og, bomen: bomen && raster ? meetBomen(raster, p.lokaal.m, og.gebouwen.flatMap((g) => g.r)) : [] };
}
