// Vercel serverless function: fetches ANN RSS server-side (no CORS issue), filters dub headlines.
const FEEDS = [
  'https://www.animenewsnetwork.com/news/rss.xml',
  'https://www.animenewsnetwork.com/interest/rss.xml'
];

function decode(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&')
    .replace(/<[^>]+>/g, '').trim();
}
function tag(block, name) {
  const m = block.match(new RegExp('<' + name + '[^>]*>([\\s\\S]*?)</' + name + '>', 'i'));
  return m ? decode(m[1]) : '';
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300');
  try {
    const out = [];
    for (const url of FEEDS) {
      try {
        const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (AnimeNews PWA)' } });
        if (!r.ok) continue;
        const xml = await r.text();
        const blocks = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
        for (const b of blocks) {
          const title = tag(b, 'title');
          if (!/\b(dub|dubbed|english cast|english voice|voice cast|english dub)\b/i.test(title)) continue;
          out.push({ title, link: tag(b, 'link'), date: tag(b, 'pubDate'), desc: tag(b, 'description') });
        }
      } catch (e) { /* try next feed */ }
    }
    const seen = new Set();
    const items = out.filter(i => { const k = i.title.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
                     .slice(0, 40);
    return res.status(200).json({ items, source: 'Anime News Network' });
  } catch (e) {
    return res.status(502).json({ error: e.message, items: [] });
  }
}
