// Antwoordt enkel als een domein echt bij Toolen uitkomt. De app kijkt zo na of een eigen domein gekoppeld is.
export const dynamic = "force-dynamic";
export function GET() { return new Response('{"toolen":true}', { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" } }); }
