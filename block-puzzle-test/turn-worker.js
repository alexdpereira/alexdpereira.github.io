// Cloudflare Worker: issues short-lived TURN credentials for Wood Block Battle.
// Add TURN_KEY_SECRET as a Worker secret in Cloudflare settings.
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = "https://alexdpereira.github.io";
    const cors = {"Access-Control-Allow-Origin":allowed,"Access-Control-Allow-Methods":"GET, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Vary":"Origin"};
    if (request.method === "OPTIONS") return new Response(null,{status:204,headers:cors});
    if (origin !== allowed) return new Response("Forbidden",{status:403,headers:cors});
    const url = new URL(request.url);
    if (url.pathname !== "/turn-credentials" || request.method !== "GET") return new Response("Not found",{status:404,headers:cors});
    if (!env.TURN_KEY_SECRET) return new Response("TURN_KEY_SECRET is not configured",{status:503,headers:cors});
    const upstream = await fetch("https://rtc.live.cloudflare.com/v1/turn/keys/df8c82c90aeb02afce6bd42fb6d6b5bf/credentials/generate-ice-servers",{method:"POST",headers:{"Authorization":"Bearer "+env.TURN_KEY_SECRET,"Content-Type":"application/json"},body:JSON.stringify({ttl:3600})});
    const body = await upstream.text();
    if (!upstream.ok) return new Response("TURN credential service error ("+upstream.status+"): "+body,{status:502,headers:cors});
    return new Response(body,{status:200,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
  }
};