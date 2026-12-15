// Vercel serverless function: fetches dub anime news server-side (no CORS issue).
// Source: Google News RSS search for English dub anime announcements.
const FEEDS = [
  'https://news.google.com/rss/search?q=anime+english+dub+cast+release&hl=en-US&gl=US&ceid=US:en',
  'https://news.google.com/rss/search?q=anime+english+dub+schedule+episode&hl=en-US&gl=US&ceid=US:en'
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
          if (!/\b(dub|dubbed|english cast|english voice|voice cast|english dub|release date)\b/i.test(title)) continue;
          out.push({ title, link: tag(b, 'link'), date: tag(b, 'pubDate'), desc: tag(b, 'description') });
        }
      } catch (e) { /* try next feed */ }
    }
    const seen = new Set();
    const items = out.filter(i => {
      const clean = i.title.replace(/\s*-\s*[^-]+$/, '').trim().toLowerCase();
      if (seen.has(clean)) return false;
      seen.add(clean); return true;
    }).slice(0, 50);
    return res.status(200).json({ items, source: 'Google News (dub announcements)' });
  } catch (e) {
    return res.status(502).json({ error: e.message, items: [] });
  }
}
