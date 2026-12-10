# Perseides

**Is tonight’s sky worth stepping outside for?**

Perseides helps people decide when to look up, where to look, and whether a drive would noticeably improve the view. It starts from the sky you can actually see at your location and is designed for anyone who can step outside and look up with the naked eye.

[Live demo](https://perseides-snowy.vercel.app) · [Wishing Sky](https://perseides-snowy.vercel.app/sky) · [How it works](https://perseides-snowy.vercel.app/how-it-works)

**Try it today.** The 2026 Perseids season has ended. The live site leads to the interactive globe of wishes collected during the shower. The observation finder is visible in the [local seasonal preview](#run-locally). The next season needs updated event dates before wish submissions reopen.

![Perseides home page after the 2026 meteor shower, with a link to the annual wish archive](docs/screenshots/season-archive.webp)

## The product decision

A meteor shower can be on the calendar while clouds, twilight, moonlight or city glow make it an ordinary night at home. Even on a good night, a darker spot an hour away may barely improve the view. Perseides makes that trade-off explicit. A visitor can enter a place or share their location on request, then see a stay-or-travel recommendation, a local viewing window and advice on where to look.

The [product doctrine](PRODUCT_DOCTRINE.md) gives the product permission to stay quiet. A phenomenon earns attention when it is visibly remarkable to someone looking up with the naked eye. The implemented event is the 2026 Perseid meteor shower. The longer-term vision combines catalogued events with locally calculated moments, such as a low full Moon rising near sunset.

## How the recommendation works

1. **Start from the observer.** Sample their position and 40 candidate points across five rings, from 4 to 50 km away.
2. **Find a local viewing window.** Combine regional light pollution, hourly cloud forecasts, the Moon’s position and phase, astronomical twilight and the altitude of the shower’s radiant.
3. **Weigh the improvement against the drive.** Compare expected viewing quality with travel time. A modest improvement can lead to a recommendation to stay put. When moving is worthwhile, the app distinguishes a named place from an estimated area.

The app presents estimates. Regional sky glow misses lamps on a particular street, and routing data cannot verify access, opening hours or safety on the ground. [Read the model and its limits](https://perseides-snowy.vercel.app/how-it-works).

![The live How it works page explaining the observing decision and local light pollution](docs/screenshots/how-it-works.webp)

## The Wishing Sky

Making a wish belongs to the Perseids season. A visitor can leave a short wish under a first name while submissions are open. The server checks the event dates and applies a lightweight text filter. Approved wishes can appear on an interactive globe. After the season, the globe stays open as a readable archive.

The interface is mobile-first and follows French or English browser preferences. Where a translation exists, the globe can display it alongside the original. The globe has optional sound, and the interface supports reduced motion.

## Architecture and data

| Layer | Implementation |
| --- | --- |
| Web | Next.js App Router, React, TypeScript and Tailwind CSS. Server-rendered seasonal pages and client interaction components. |
| Observing engine | [Recommendation route](app/api/recommend/route.ts), [viewing windows](lib/observation.ts) and [destination ranking](lib/recommend.ts). SunCalc supplies solar and lunar calculations. |
| External data | Open-Meteo for weather and geocoding, David Lorenz’s Light Pollution Atlas for sky brightness, OpenStreetMap via Overpass and Nominatim for places, and OSRM for routing estimates. |
| Wishes | [Wishes route](app/api/wishes/route.ts), Supabase through PostgREST, and optional DeepL translation. The globe uses Canvas 2D and Web Audio. |
| Hosting and measurement | Vercel hosts the app. Vercel Analytics measures traffic, and Umami receives a defined set of interaction events in production. |

Viewing calculations use the location provided. The browser keeps the last result and its starting position in session storage. The app creates no server-side location history.

Public wishes can include the submitted first name, text, an approximate city or country, and an approximate globe position. The write path rounds GPS-derived wish positions to a half-degree grid. Product analytics events contain no wish text or coordinates. [Privacy details](https://perseides-snowy.vercel.app/privacy).

## Run locally

Use Node.js 22.13 or later with npm.

```bash
git clone https://github.com/FWBFstudio/perseides.git
cd perseides
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Visit [/?preview=peak](http://localhost:3000/?preview=peak) to see the in-season interface in development. It changes what the page displays. The server still enforces the actual dates for wish submission. Recommendation analysis needs network access to the data providers.

The home page, finder and explanatory pages run without Supabase. To connect a separate development database, copy [.env.example](.env.example) to `.env.local`.

| Variable | Use |
| --- | --- |
| `SUPABASE_URL` | Development Supabase project URL. |
| `SUPABASE_SECRET_KEY` | Server-only Supabase secret key for the wishes API. |
| `DEEPL_API_KEY` | Optional server-side key for translating new wishes. |

For a fresh test database, run [the wish-store setup](supabase/setup-wishes.sql), then apply [the optional translation migration](supabase/migrations/20260814_wish_translations.sql). With no Supabase connection, the archive renders without entries.

For an existing deployment, set `SUPABASE_SECRET_KEY`, redeploy, and verify wish reads with that key before applying the setup SQL. The setup removes direct access for public Data API roles while preserving existing wishes. `SUPABASE_ANON_KEY` remains a compatibility fallback during the transition.

## Verification

```bash
npm run lint
for check in astro engine wishes event meta analytics season; do
  npm run "check:$check" || exit 1
done
npm run build
```

The checks cover astronomical calculations, recommendation fixtures, wish moderation and translation, event phases, page metadata, analytics payloads and server-side wish season boundaries.

## How it was built

Yann André started Perseides in Lovable and rebuilt it in Next.js. The AI-assisted workflow pairs a written product doctrine with isolated interaction prototypes and executable checks. The `/invitation-preview` motion study uses fictional data. The recommendations themselves come from public data and explicit calculations.

**Yann André** works across product management, product design and software development, with a focus on applied AI. [Portfolio](https://yannandre.com).
