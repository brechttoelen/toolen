// Elke PDF die de app bewaart, begint met datum en uur: "261210 2037 Leverplan - Stad Oostende.pdf". Zo sorteren
// downloads op het moment waarop ze gemaakt zijn en zie je meteen welke versie de laatste is.
// Dit bestand vervangt jsPDF.save één keer; elk bestand dat jsPDF gebruikt, laadt het mee.
import { jsPDF } from 'jspdf';
import { metStempel } from './stempel';

export { stempel, metStempel } from './stempel';

if (jsPDF?.API && !jsPDF.API.__metStempel) {
  const oud = jsPDF.API.save;
  jsPDF.API.save = function bewaarMetStempel(naam, opties) { return oud.call(this, metStempel(naam), opties); };
  jsPDF.API.__metStempel = true;
}
