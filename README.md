# Anime News (PWA)

A installable news app for anime release information. All data is live — nothing is stored on a server.

## Sections

- **Airing Now** — anime currently broadcasting, with the next episode number and countdown.
- **Next Episodes** — every episode airing in the next 7 days, in chronological order.
- **Upcoming** — announced anime not yet released, sorted by earliest premiere date.
- **New Seasons** — announced sequels to popular currently-airing anime, with expected dates.
- **Dub News** — English dub headlines from Anime News Network (when the feed is reachable; button to open it directly as fallback).
- **My Watchlist** — search and track anime, increment watched episodes, export/import JSON.

Data sources: **AniList GraphQL API** (airing, episodes, dates, sequels) and **Anime News Network RSS** (dub news).

## Host / install

1. Upload the **contents of `web/`** to any free HTTPS static host (Netlify Drop, Cloudflare Pages, GitHub Pages).
2. Open the URL in Chrome on Android and tap **Install** in the app, or menu → **Install app / Add to Home screen**.
3. On Windows Chrome/Edge, press the **Install** button for a desktop app window.

Local test: `cd web; python -m http.server 8000` then open `http://localhost:8000/index.html`.

## Note on dub data

AniList does not provide English dub release dates. The Dub News tab therefore shows filtered headlines
from Anime News Network; if your browser blocks the external feed, use the "Open ANN news feed" button.
