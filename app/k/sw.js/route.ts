// Bewaart de bezoekerskaart op de gsm, zodat ze ook zonder netwerk werkt (scope /k/, of het hele domein als de kaart op een
// eigen domein staat).
const SW = `const C="bezoekerskaart-1";
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",(e)=>e.waitUntil(self.clients.claim()));
const heel=()=>new URL(self.registration.scope).pathname==="/";
const mijn=(u)=>u.origin===location.origin&&!/\\/(sw\\.js|domein\\.json)$/.test(u.pathname)&&(heel()||u.pathname.startsWith("/k/")||u.pathname.startsWith("/m/bezoeker.")||u.pathname.startsWith("/fonts/kaart/"));
const vast=(u)=>/kaart-\\d+\\.json$|\\/foto\\/|^\\/m\\/bezoeker\\.|^\\/fonts\\//.test(u.pathname);
self.addEventListener("message",(e)=>{if(!e.data||e.data.soort!=="bewaar"||!Array.isArray(e.data.urls))return;e.waitUntil(caches.open(C).then(async(c)=>{for(const x of e.data.urls.slice(0,120)){const u=new URL(x,location.origin);if(!mijn(u))continue;if(vast(u)&&await c.match(u.href))continue;try{const r=await fetch(u.href);if(r.ok)await c.put(u.href,r)}catch{}}
const m=e.data.urls.map((x)=>new URL(x,location.origin)).find((u)=>/kaart-\\d+\\.json$/.test(u.pathname));if(m){const b=m.pathname.replace(/kaart-\\d+\\.json$/,"");for(const q of await c.keys()){const u=new URL(q.url);if((u.pathname.startsWith(b+"kaart-")&&u.pathname!==m.pathname)||(u.pathname.startsWith("/m/bezoeker.")&&!e.data.urls.some((x)=>new URL(x,location.origin).href===u.href)))await c.delete(q)}}}))});
self.addEventListener("fetch",(e)=>{const u=new URL(e.request.url);if(e.request.method!=="GET"||!mijn(u))return;
if(vast(u)){e.respondWith(caches.match(u.href).then((h)=>h||fetch(e.request).then((r)=>{if(r.ok){const k=r.clone();e.waitUntil(caches.open(C).then((c)=>c.put(u.href,k)))}return r})));return}
const sleutel=u.origin+u.pathname;e.respondWith((async()=>{const oud=await caches.match(sleutel);const net=fetch(e.request).then((r)=>{if(r.ok){const k=r.clone();e.waitUntil(caches.open(C).then((c)=>c.put(sleutel,k)))}return r});if(!oud)return net;return Promise.race([net.then((r)=>r.status>=500?oud:r).catch(()=>oud),new Promise((ok)=>setTimeout(()=>ok(oud),4000))])})())});`;
export const dynamic = "force-static";
export function GET() { return new Response(SW, { headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "public, max-age=0, must-revalidate", "Service-Worker-Allowed": "/" } }); }
