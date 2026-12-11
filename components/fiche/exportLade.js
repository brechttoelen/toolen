// Een export vanuit de fiche (Excel, leverplan, dossier) met voortgang in de lade rechtsonder (ExportVoortgang),
// zoals de PDF's vanuit de kaart. fn krijgt een voortgang(tekst) mee.
import { EXPORT_KANAAL } from '../maps/planLaden';

export async function metExportLade(naam, fn) {
  let c = null; try { c = new BroadcastChannel(EXPORT_KANAAL); } catch { /* geen kanaal: export loopt gewoon */ }
  const k = `fiche-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const zeg = (m) => { try { c?.postMessage({ k, naam, ...m }); } catch { /* */ } };
  zeg({ tekst: 'Starten…' });
  try {
    const r = await fn((tekst) => zeg({ tekst: String(tekst || '') }));
    zeg({ klaar: true, tekst: '' });
    return r;
  } catch (e) {
    zeg({ fout: `Mislukt: ${e?.message || e}` });
    throw e;
  } finally { setTimeout(() => { try { c?.close(); } catch { /* */ } }, 200); }
}
