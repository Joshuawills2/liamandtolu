// Tiny shared store for "Liam & Tolu". Runs on Vercel as /api/db.
// Uses the Redis database you connect in Vercel -> Storage (Upstash).
// No npm packages needed.
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const KEY = 'liamtolu:v1';
const PATH_OK = /^(liam|tolu|w|plans\/[a-z0-9]{1,24})$/;

async function redis(cmd) {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error || 'redis ' + r.status);
  return j.result;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!URL_ || !TOKEN) return res.status(503).json({ error: 'storage not connected' });
  try {
    if (req.method === 'GET') {
      const arr = (await redis(['HGETALL', KEY])) || [];
      const out = {}, plans = {};
      for (let i = 0; i + 1 < arr.length; i += 2) {
        let v; try { v = JSON.parse(arr[i + 1]); } catch (e) { continue; }
        if (arr[i].indexOf('plans/') === 0) plans[arr[i].slice(6)] = v; else out[arr[i]] = v;
      }
      if (Object.keys(plans).length) out.plans = plans;
      return res.status(200).json(out);
    }
    const p = String((req.query && req.query.p) || '');
    if (!PATH_OK.test(p)) return res.status(400).json({ error: 'bad path' });
    if (req.method === 'DELETE') {
      await redis(['HDEL', KEY, p]);
      return res.status(200).json({ ok: true });
    }
    if (req.method === 'PUT') {
      let body = req.body;
      if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
      if (!body || typeof body !== 'object') return res.status(400).json({ error: 'bad body' });
      const s = JSON.stringify(body);
      if (s.length > 30000) return res.status(413).json({ error: 'too big' });
      await redis(['HSET', KEY, p, s]);
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: 'method' });
  } catch (e) {
    return res.status(500).json({ error: 'server' });
  }
};
