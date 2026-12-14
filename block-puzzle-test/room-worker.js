const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Max-Age": "86400"
};

function reply(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS }
  });
}

function makeCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, b => chars[b % chars.length]).join("");
}

async function hashPassword(salt, password) {
  const bytes = new TextEncoder().encode(salt + ":" + password);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

async function getRoom(env, code) {
  const value = await env.ROOMS.get(code);
  return value ? JSON.parse(value) : null;
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === "/health") return reply({ ok: true, service: "wood-block-rooms" });

    // Public lobby: only show rooms with a recent host heartbeat and no active reservation.
    if (url.pathname === "/rooms" && request.method === "GET") {
      const listed = await env.ROOMS.list({ limit: 1000 });
      const now = Date.now();
      const rooms = (await Promise.all(listed.keys.map(async key => {
        const room = await getRoom(env, key.name);
        if (!room || now - (room.lastSeen || room.createdAt || 0) > 90000) return null;
        if (room.occupiedAt && now - room.occupiedAt < 45000) return null;
        return {
          code: key.name,
          name: room.name,
          hasPassword: !!room.hasPassword,
          players: 1,
          maxPlayers: 2
        };
      }))).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
      return reply({ rooms });
    }

    if (url.pathname === "/rooms" && request.method === "POST") {
      let body;
      try { body = await request.json(); } catch { return reply({ error: "Dados inválidos." }, 400); }
      const peerId = String(body.peerId || "").trim();
      const name = String(body.name || "").trim().slice(0, 32);
      const password = String(body.password || "").trim().slice(0, 32);
      if (!peerId || !name) return reply({ error: "Informe o nome da sala e a conexão." }, 400);

      let code = "";
      for (let i = 0; i < 12; i++) {
        const candidate = makeCode();
        if (!(await env.ROOMS.get(candidate))) { code = candidate; break; }
      }
      if (!code) return reply({ error: "Não foi possível gerar um código. Tente novamente." }, 503);

      const ownerToken = crypto.randomUUID() + crypto.randomUUID();
      const salt = crypto.randomUUID();
      const room = {
        peerId, name, salt,
        passwordHash: password ? await hashPassword(salt, password) : "",
        hasPassword: !!password,
        ownerToken,
        createdAt: Date.now(),
        lastSeen: Date.now(),
        occupiedAt: 0
      };
      await env.ROOMS.put(code, JSON.stringify(room), { expirationTtl: 7200 });
      return reply({ code, name, hasPassword: !!password, ownerToken });
    }

    const match = url.pathname.match(/^\/rooms\/([A-HJ-NP-Z2-9]{6})(?:\/(join|heartbeat))?$/i);
    if (!match) return reply({ error: "Endereço não encontrado." }, 404);
    const code = match[1].toUpperCase();
    const room = await getRoom(env, code);
    if (!room) return reply({ error: "Sala não encontrada ou expirada." }, 404);

    if (request.method === "POST" && match[2] === "heartbeat") {
      const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      if (!token || token !== room.ownerToken) return reply({ error: "Sem permissão para atualizar esta sala." }, 403);
      room.lastSeen = Date.now();
      await env.ROOMS.put(code, JSON.stringify(room), { expirationTtl: 7200 });
      return reply({ ok: true });
    }

    if (request.method === "GET" && !match[2]) {
      return reply({ code, name: room.name, hasPassword: room.hasPassword });
    }

    if (request.method === "POST" && match[2] === "join") {
      let body;
      try { body = await request.json(); } catch { return reply({ error: "Dados inválidos." }, 400); }
      if (room.occupiedAt && Date.now() - room.occupiedAt < 45000) {
        return reply({ error: "Esta sala já está recebendo outro jogador. Atualize a lista." }, 409);
      }
      const password = String(body.password || "").trim();
      if (room.hasPassword) {
        const candidate = await hashPassword(room.salt, password);
        if (candidate !== room.passwordHash) return reply({ error: "Senha incorreta." }, 403);
      }
      room.occupiedAt = Date.now();
      await env.ROOMS.put(code, JSON.stringify(room), { expirationTtl: 7200 });
      return reply({ peerId: room.peerId, name: room.name, code });
    }

    if (request.method === "DELETE" && !match[2]) {
      const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      if (!token || token !== room.ownerToken) return reply({ error: "Sem permissão para encerrar esta sala." }, 403);
      await env.ROOMS.delete(code);
      return reply({ ok: true });
    }
    return reply({ error: "Método não permitido." }, 405);
  }
};
