// Server di sincronizzazione di My Daily Closet (Cloudflare Worker + D1).
// Non ci sono account né login: ogni utente ha un codice casuale che resta sui suoi dispositivi.
// Il server riceve solo dati già cifrati sul dispositivo e non può leggerli.
const MAX_BODY = 6 * 1024 * 1024;       // per richiesta
const MAX_BLOB = 1_000_000;             // per riga (D1 accetta 2 MB)
const MAX_OWNER_BYTES = 150 * 1024 * 1024;
const MAX_OWNERS = 20000;
const PULL_BYTES = 3 * 1024 * 1024;
const VERSION = 2;
const IDLE_DAYS = 400;                  // gli utenti mai tornati da oltre 400 giorni vengono eliminati

const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, X-Sync-Id, Authorization',
    'Access-Control-Allow-Methods': 'POST, DELETE, GET, OPTIONS',
    'Access-Control-Max-Age': '86400'
};
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', ...CORS } });
const HEX = /^[0-9a-f]{64}$/;
const NAME = /^[a-z]{1,16}$/;

async function sha256(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function timingSafeEqual(a, b) {
    if (a.length !== b.length) return false;
    let r = 0;
    for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return r === 0;
}

async function authenticate(request, env, mayCreate) {
    const id = request.headers.get('X-Sync-Id') || '';
    const auth = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
    if (!HEX.test(id) || !HEX.test(auth)) return { error: json({ error: 'credenziali non valide' }, 401) };
    const tokenHash = await sha256(auth);
    const row = await env.DB.prepare('SELECT token_hash FROM owners WHERE id = ?').bind(id).first();
    if (!row) {
        if (!mayCreate) return { error: json({ error: 'sconosciuto' }, 404) };
        const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM owners').first();
        if (n.n >= MAX_OWNERS) return { error: json({ error: 'servizio al completo' }, 503) };
        await env.DB.prepare('INSERT OR IGNORE INTO owners (id, token_hash, seq, created_at) VALUES (?, ?, 0, ?)').bind(id, tokenHash, Date.now()).run();
        const again = await env.DB.prepare('SELECT token_hash FROM owners WHERE id = ?').bind(id).first();
        if (!again || !timingSafeEqual(again.token_hash, tokenHash)) return { error: json({ error: 'non autorizzato' }, 403) };
    } else if (!timingSafeEqual(row.token_hash, tokenHash)) {
        return { error: json({ error: 'non autorizzato' }, 403) };
    }
    return { id };
}

async function handleSync(request, env) {
    const len = Number(request.headers.get('Content-Length') || 0);
    if (len > MAX_BODY) return json({ error: 'richiesta troppo grande' }, 413);
    let body;
    try { body = await request.json(); } catch (_) { return json({ error: 'JSON non valido' }, 400); }
    // "probe": controlla un codice senza crearlo (serve a chi collega un secondo dispositivo)
    const auth = await authenticate(request, env, !body.probe);
    if (auth.error) return auth.error;
    const owner = auth.id;
    const changes = Array.isArray(body.changes) ? body.changes : [];
    const now = Date.now();
    // segna l'ultimo accesso (al massimo una scrittura al giorno per utente)
    await env.DB.prepare('UPDATE owners SET last_seen = ? WHERE id = ? AND last_seen < ?').bind(now, owner, now - 86400000).run();

    if (changes.length) {
        const used = await env.DB.prepare('SELECT COALESCE(SUM(LENGTH(blob)),0) AS b FROM records WHERE owner = ?').bind(owner).first();
        let incoming = 0;
        const statements = [];
        for (const c of changes) {
            if (!c || !NAME.test(c.store || '') || typeof c.rid !== 'string' || c.rid.length > 64) continue;
            const part = Number.isInteger(c.part) && c.part >= 0 && c.part < 64 ? c.part : 0;
            const n = Number.isInteger(c.n) && c.n >= 1 && c.n <= 64 ? c.n : 1;
            const blob = typeof c.blob === 'string' ? c.blob : '';
            if (blob.length > MAX_BLOB) return json({ error: 'record troppo grande' }, 413);
            // una data nel futuro vincerebbe per sempre sulle modifiche vere: la si riporta a oggi
            const updatedAt = Number.isFinite(c.u) ? Math.min(Math.floor(c.u), now + 86400000) : 0;
            incoming += blob.length;
            statements.push(env.DB.prepare('UPDATE owners SET seq = seq + 1 WHERE id = ?').bind(owner));
            statements.push(env.DB.prepare(
                `INSERT INTO records (owner, store, rid, part, n, updated_at, deleted, seq, blob)
                 VALUES (?, ?, ?, ?, ?, ?, ?, (SELECT seq FROM owners WHERE id = ?), ?)
                 ON CONFLICT (owner, store, rid, part) DO UPDATE SET
                   n = excluded.n, updated_at = excluded.updated_at, deleted = excluded.deleted,
                   seq = excluded.seq, blob = excluded.blob
                 WHERE excluded.updated_at > records.updated_at`
            ).bind(owner, c.store, c.rid, part, n, updatedAt, c.d ? 1 : 0, owner, blob));
        }
        if (used.b + incoming > MAX_OWNER_BYTES) return json({ error: 'spazio esaurito' }, 507);
        for (let i = 0; i < statements.length; i += 90) await env.DB.batch(statements.slice(i, i + 90));
    }

    const since = Number.isFinite(body.since) ? body.since : 0;
    const rows = await env.DB.prepare(
        'SELECT store, rid, part, n, updated_at AS u, deleted AS d, seq, blob FROM records WHERE owner = ? AND seq > ? ORDER BY seq LIMIT 400'
    ).bind(owner, since).all();
    const out = [];
    let bytes = 0, next = since, more = false;
    for (const r of rows.results) {
        if (out.length && bytes + r.blob.length > PULL_BYTES) { more = true; break; }
        out.push({ store: r.store, rid: r.rid, part: r.part, n: r.n, u: r.u, d: r.d, seq: r.seq, blob: r.blob });
        bytes += r.blob.length;
        next = r.seq;
    }
    if (!more && rows.results.length === 400) more = true;
    if (!out.length) {
        const o = await env.DB.prepare('SELECT seq FROM owners WHERE id = ?').bind(owner).first();
        next = Math.max(next, o ? o.seq : 0);
    }
    return json({ changes: out, next, more });
}

async function handleDelete(request, env) {
    const auth = await authenticate(request, env, false);
    if (auth.error) return auth.error;
    await env.DB.batch([
        env.DB.prepare('DELETE FROM records WHERE owner = ?').bind(auth.id),
        env.DB.prepare('DELETE FROM owners WHERE id = ?').bind(auth.id)
    ]);
    return json({ ok: true });
}

export default {
    // ogni domenica: elimina chi non si collega da oltre IDLE_DAYS giorni (e i suoi dati)
    async scheduled(event, env) {
        const cutoff = Date.now() - IDLE_DAYS * 86400000;
        const old = await env.DB.prepare('SELECT id FROM owners WHERE MAX(last_seen, created_at) < ? LIMIT 200').bind(cutoff).all();
        for (const o of old.results) {
            await env.DB.batch([
                env.DB.prepare('DELETE FROM records WHERE owner = ?').bind(o.id),
                env.DB.prepare('DELETE FROM owners WHERE id = ?').bind(o.id)
            ]);
        }
    },
    async fetch(request, env) {
        if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
        const { pathname } = new URL(request.url);
        if (env.RL && pathname.startsWith('/v1/') && pathname !== '/v1/health') {
            const key = request.headers.get('X-Sync-Id') || request.headers.get('CF-Connecting-IP') || 'anon';
            const { success } = await env.RL.limit({ key });
            if (!success) return json({ error: 'troppe richieste, riprova tra poco' }, 429);
        }
        try {
            if (pathname === '/v1/sync' && request.method === 'POST') return await handleSync(request, env);
            if (pathname === '/v1/account' && request.method === 'DELETE') return await handleDelete(request, env);
            if (pathname === '/' || pathname === '/v1/health') return json({ ok: true, service: 'my-daily-closet-sync', version: VERSION });
            return json({ error: 'non trovato' }, 404);
        } catch (err) {
            return json({ error: 'errore del server' }, 500);
        }
    }
};
