// Cloudflare Worker: issues short-lived TURN credentials for the Block Battle game.
// Configure secrets TURN_KEY_ID and TURN_KEY_API_TOKEN in the Worker settings.
// Restrict the route with Cloudflare rate limiting before production use.
const ALLOWED_ORIGIN = "https://alexdpereira.github.io";
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    };
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }
    if (origin !== ALLOWED_ORIGIN) {
      return new Response("Forbidden", { status: 403, headers: cors });
    }
    const url = new URL(request.url);
    if (url.pathname !== "/turn-credentials" || request.method !== "GET") {
      return new Response("Not found", { status: 404, headers: cors });
    }
    if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) {
      return new Response("TURN secrets are not configured", { status: 503, headers: cors });
    }
    const upstream = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${env.TURN_KEY_API_TOKEN}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ ttl: 3600 })
      }
    );
    if (!upstream.ok) {
      return new Response("Could not issue TURN credentials", { status: 502, headers: cors });
    }
    const data = await upstream.json();
    return Response.json(data, {
      headers: { ...cors, "Cache-Control": "no-store" }
    });
  }
};
