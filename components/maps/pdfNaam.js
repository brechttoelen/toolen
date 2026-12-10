// Elke PDF die de app bewaart, begint met datum en uur: "261210 2037 Leverplan - Stad Oostende.pdf". Zo sorteren
// downloads op het moment waarop ze gemaakt zijn en zie je meteen welke versie de laatste is.
// Dit bestand vervangt jsPDF.save één keer; elk bestand dat jsPDF gebruikt, laadt het mee.
import { jsPDF } from 'jspdf';
import { metStempel } from './stempel';

export { stempel, metStempel } from './stempel';

// jsPDF.API is enkel voor uitbreidingen: daar staat geen eigen save op (die zit per document binnen jsPDF), maar wat hier
// staat, vervangt wel de save van elk nieuw document. Dus zelf bewaren: het document als blob en een downloadlink.
if (jsPDF?.API && !jsPDF.API.__metStempel) {
  jsPDF.API.save = function bewaarMetStempel(naam, opties = {}) {
    const n = metStempel(naam || 'document.pdf');
    const doe = () => {
      const blob = this.output('blob');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = n; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    };
    if (opties?.returnPromise) return new Promise((ok, fout) => { try { doe(); ok(this); } catch (e) { fout(e); } });
    doe(); return this;
  };
  jsPDF.API.__metStempel = true;
}
