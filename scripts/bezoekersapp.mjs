// Vóór elke bouw: de kaartwerker van MapLibre klaarzetten en de bezoekersapp (/k/...) in één klein bestand bundelen.
import { build } from 'esbuild';
import { copyFileSync } from 'node:fs';

copyFileSync('node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs', 'public/m/maplibre-worker.mjs');
const o = { bundle: true, minify: true, write: true, legalComments: 'none', target: ['es2020', 'safari14.1'], logLevel: 'warning' };
await build({ ...o, entryPoints: ['components/eventkaart/publiek/app.js'], outfile: 'public/m/bezoeker.js', format: 'iife' });
await build({ ...o, entryPoints: ['components/eventkaart/publiek/app.css'], outfile: 'public/m/bezoeker.css', external: ['/fonts/*'] });
await build({ ...o, entryPoints: ['components/eventkaart/publiek/stand.js'], outfile: 'public/m/stand.js', format: 'iife' });
await build({ ...o, entryPoints: ['components/eventkaart/publiek/stand.css'], outfile: 'public/m/stand.css', external: ['/fonts/*'] });
