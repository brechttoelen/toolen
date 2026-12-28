// Zwaar rekenwerk (vlakken samenvoegen, bomen meten) buiten het scherm, zodat de app vlot blijft.
import { rekenOndergrond } from './reken';

self.onmessage = (e) => { const { nr, ...a } = e.data; try { self.postMessage({ nr, uit: rekenOndergrond(a) }); } catch (f) { self.postMessage({ nr, fout: f?.message || String(f) }); } };
