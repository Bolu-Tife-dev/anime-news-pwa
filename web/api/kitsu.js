// Vercel proxy for Kitsu anime API (same-origin, avoids CORS/network issues).
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300');
  const status = (req.query.status || 'current').toString();
  const url = `https://kitsu.io/api/edge/anime?filter%5Bstatus%5D=${encodeURIComponent(status)}&page%5Blimit%5D=60&sort=popularityRank`;
  try {
    const r = await fetch(url, { headers: { Accept: 'application/vnd.api+json' } });
    if (!r.ok) return res.status(r.status).json({ error: 'Kitsu ' + r.status, data: [] });
    return res.status(200).json(await r.json());
  } catch (e) {
    return res.status(502).json({ error: e.message, data: [] });
  }
}
