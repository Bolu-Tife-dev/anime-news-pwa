// Vercel serverless proxy for AniList GraphQL.
// Makes all browser requests same-origin (no CORS / network blocking issues).
const ENDPOINT = 'https://graphql.anilist.co';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST required' });
  try {
    const upstream = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(req.body || {}),
    });
    const text = await upstream.text();
    let payload;
    try { payload = JSON.parse(text); } catch { payload = { error: text.slice(0, 200) }; }
    return res.status(upstream.ok ? 200 : upstream.status).json(payload);
  } catch (e) {
    return res.status(502).json({ error: 'AniList request failed: ' + e.message });
  }
}
