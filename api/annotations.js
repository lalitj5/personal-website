// Vercel serverless function: GET (public) / POST, DELETE (token required).
// Storage: Upstash Redis via its REST API (Vercel Marketplace integration sets
// KV_REST_API_URL and KV_REST_API_TOKEN). The whole list is one JSON value.
// Env: ANNOTATION_TOKEN = secret the Chrome extension sends as a Bearer token.

const KEY = 'annotations';

function redisConfig() {
    // Marketplace stores can add a custom prefix (e.g. MYSTORE_KV_REST_API_URL), so match by suffix.
    const env = process.env;
    const find = function (suffixes) {
        const name = Object.keys(env).find(function (k) {
            return suffixes.some(function (x) { return k === x || k.endsWith('_' + x); }) && env[k];
        });
        return name ? env[name] : '';
    };
    const url = find(['KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL']);
    const token = find(['KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_TOKEN']);
    if (!url || !token) throw new Error('Redis env vars are not set');
    return { url: url.replace(/\/$/, ''), token };
}

async function redis(command) {
    const { url, token } = redisConfig();
    const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(command)
    });
    if (!res.ok) throw new Error('Redis error ' + res.status);
    return (await res.json()).result;
}

async function load() {
    const raw = await redis(['GET', KEY]);
    return raw ? JSON.parse(raw) : [];
}

function save(list) {
    return redis(['SET', KEY, JSON.stringify(list)]);
}

function authorized(req) {
    const expected = process.env.ANNOTATION_TOKEN;
    if (!expected) return false;
    return (req.headers.authorization || '') === 'Bearer ' + expected;
}

function slugify(s) {
    return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'source';
}

function clip(v, max) {
    return typeof v === 'string' ? v.slice(0, max) : '';
}

module.exports = async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    if (req.method === 'OPTIONS') return res.status(204).end();

    try {
        if (req.method === 'GET') {
            res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=300');
            return res.status(200).json(await load());
        }

        if (!authorized(req)) return res.status(401).json({ error: 'Unauthorized' });

        if (req.method === 'POST') {
            const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
            const quote = clip(b.quote, 5000);
            const note = clip(b.note, 5000);
            const url = clip(b.url, 2000);
            if (!quote && !note) return res.status(400).json({ error: 'quote or note required' });
            if (!url) return res.status(400).json({ error: 'url required' });

            const item = { quote: quote, note: note };
            if (Number.isInteger(b.page) && b.page > 0) item.page = b.page;

            const list = await load();
            const today = new Date().toISOString().slice(0, 10);
            let source = list.find(function (s) { return s.url === url; });
            if (!source) {
                const title = clip(b.title, 200) || url;
                let id = slugify(title), n = 2;
                while (list.some(function (s) { return s.id === id; })) id = slugify(title) + '-' + n++;
                source = {
                    id: id,
                    title: title,
                    teaser: clip(b.teaser, 300) || 'Notes on ' + title,
                    url: url,
                    type: b.type === 'pdf' || /\.pdf($|\?)/i.test(url) ? 'pdf' : 'web',
                    date: today,
                    items: []
                };
                list.unshift(source);
            }
            source.items.push(item);
            source.date = today;
            await save(list);
            return res.status(201).json(source);
        }

        if (req.method === 'DELETE') {
            const q = req.query || {};
            const list = await load();
            const idx = list.findIndex(function (s) { return s.id === q.id; });
            if (idx === -1) return res.status(404).json({ error: 'not found' });
            if (q.i !== undefined) {
                const i = parseInt(q.i, 10);
                if (!(i >= 0 && i < list[idx].items.length)) return res.status(404).json({ error: 'item not found' });
                list[idx].items.splice(i, 1);
                if (!list[idx].items.length) list.splice(idx, 1);
            } else {
                list.splice(idx, 1);
            }
            await save(list);
            return res.status(200).json({ ok: true });
        }

        return res.status(405).json({ error: 'Method not allowed' });
    } catch (err) {
        return res.status(500).json({ error: String(err.message || err) });
    }
};
