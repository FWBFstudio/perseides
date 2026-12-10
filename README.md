# Perseides

**Is tonight’s sky worth stepping outside for?**

Perseides helps people decide when to look up, where to look, and whether leaving home would noticeably improve the experience. It starts with the sky a person can actually see from their location.

[Live demo](https://perseides-snowy.vercel.app) · [The Wishing Sky](https://perseides-snowy.vercel.app/sky) · [How it works](https://perseides-snowy.vercel.app/how-it-works)

![Perseides home page after the 2026 meteor shower, with a link to the annual wish archive](docs/screenshots/season-archive.webp)

## The product decision

A meteor shower can be on the calendar while clouds, twilight, moonlight or city glow make it an ordinary night at home. A darker point on a map can also mean a long drive for barely any improvement. Perseides starts with the observer’s location and turns those trade-offs into a decision a person can act on.

[The product doctrine](PRODUCT_DOCTRINE.md) gives the product permission to stay quiet. A phenomenon earns attention when it is visibly remarkable to someone looking up with the naked eye. The long-term vision brings together authoritative event calendars and moments Perseides could calculate for itself, such as a low full Moon rising near sunset. That broader selection and its visual-impact criteria are product direction. The implemented event is the 2026 Perseid meteor shower.

## What you can use

| Experience | Behaviour |
| --- | --- |
| Seasonal home page | The message follows the shower’s phase. After the season, the home page leads to the 2026 wish archive. |
| Observing guidance | When the finder is available, use browser location on request or search for a place. See whether to stay or travel, when to look and where in the sky to start. Local development offers an in-season UI preview. |
| The Wishing Sky | Explore approved wishes on an interactive globe. The 2026 archive remains readable after submissions close. |
| French and English | The interface follows the browser’s language preferences. Where a translation exists, the archive can show it alongside the original. |

The shower dates come from the checked-in 2026 event definition. The 2027 return message is an invitation for the next season. Reopening requires adding the next season’s dates. The motion study at `/invitation-preview` uses fictional data and sits outside the main experience.

## How the recommendation works

1. **Start where the observer is.** Sample the starting point and 40 candidate points across five rings, from 4 to 50 km away.
2. **Find the local observing window.** Combine sky brightness from David Lorenz’s Light Pollution Atlas, hourly forecasts from Open-Meteo, the Moon’s position and phase, astronomical twilight and the meteor shower’s radiant altitude. The result includes a best viewing window and a suggested moment in local time.
3. **Weigh the improvement against the trip.** The engine compares estimated observing quality with the cost of driving. It can recommend staying put. For a meaningful gain, it looks for an accessible destination using OSRM and OpenStreetMap data. It distinguishes a named place from an estimated area.

Forecasts and access estimates can be wrong. The app estimates regional sky glow. It cannot see the lamp across the street, verify opening hours or establish that a site is safe to visit. [Read the model and its limits](https://perseides-snowy.vercel.app/how-it-works).

![The live How it works page explaining the observing decision and local light pollution](docs/screenshots/how-it-works.webp)

## Wishing together

Making a wish belongs to the Perseids season. The app’s submission endpoint checks the event dates on the server. Outside the season, the ritual becomes a readable archive. During the season a visitor can leave a short wish under a first name. The app applies a lightweight text filter, and the globe reads approved entries. DeepL can add a translation when configured. The original text stays intact.

The interface is mobile-first, with a restrained night palette, soft motion, optional sound on the globe and support for reduced motion. The recommendation leads with the decision. Maps and the explanation are available when the visitor wants more detail.

## Architecture and data

| Layer | Implementation |
| --- | --- |
| Web | Next.js App Router, React, TypeScript and Tailwind CSS. Server-rendered seasonal pages and client interaction components. |
| Observing engine | `app/api/recommend` coordinates requests. `lib/observation.ts`, `lib/recommend.ts` and the astronomy modules calculate viewing windows and make the stay-or-travel decision. SunCalc supplies solar and lunar calculations. |
| External data | Open-Meteo for weather and geocoding, the Light Pollution Atlas for sky brightness, OpenStreetMap via Overpass and Nominatim for places, and OSRM for routing estimates. |
| Wishes | `app/api/wishes` reads and writes to Supabase through PostgREST. The globe uses Canvas 2D and the soundscape uses Web Audio. Three.js powers an effect in the separate motion prototype. |
| Hosting and measurement | Vercel hosts the app. Vercel Analytics measures traffic, and Umami receives a defined set of interaction events in production. |

The recommendation uses the position you provide, including requests to external weather and routing providers where needed. The last result and its starting position are kept in browser session storage so a refresh or a return from the globe preserves context. The app does not create a server-side location history.

Public wishes can include the submitted first name, text, an approximate city or country, and an approximate globe position. The write path rounds GPS-derived wish positions to a half-degree grid. If configured, DeepL receives the text for translation. Product analytics events contain no wish text or coordinates. See the [app privacy page](https://perseides-snowy.vercel.app/privacy).

## Run locally

Use Node.js 22.13 or later with npm. Node’s TypeScript stripping is used by the verification scripts.

```bash
git clone https://github.com/FWBFstudio/perseides.git
cd perseides
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). For the in-season interface, open [/?preview=peak](http://localhost:3000/?preview=peak) in development. This changes the displayed phase. The server still enforces the actual dates for wish submission. Recommendation analysis needs network access to the data providers.

The home page, finder and explanatory pages can run without Supabase. To connect a separate development database, copy `.env.example` to `.env.local`.

| Variable | Use |
| --- | --- |
| `SUPABASE_URL` | Development Supabase project URL. |
| `SUPABASE_SECRET_KEY` | Server-only Supabase secret key for the wishes API. |
| `DEEPL_API_KEY` | Optional server-side key for translating new wishes. |

For a fresh test database, run [the wish-store setup](supabase/setup-wishes.sql), then apply [the optional translation migration](supabase/migrations/20260814_wish_translations.sql). With no Supabase connection, the archive renders without entries.

For an existing deployment, set `SUPABASE_SECRET_KEY`, redeploy, and verify wish reads with that key before applying the setup SQL. The setup removes direct access for public Data API roles while preserving existing wishes. `SUPABASE_ANON_KEY` remains a compatibility fallback during the transition.

## Verification

Run the checks individually, or run the full suite in a shell.

```bash
npm run lint
for check in astro engine wishes event meta analytics season; do
  npm run "check:$check" || exit 1
done
npm run build
```

The checks cover astronomical calculations, recommendation fixtures, wish moderation and translation, event phases, page metadata, analytics payloads and server-side wish season boundaries.

## AI-assisted development

Yann André started Perseides in Lovable and rebuilt it in Next.js. The commit history records Claude-assisted implementation. The workflow pairs a written product doctrine with isolated UX prototypes and executable checks for behaviours such as season boundaries, recommendation decisions and the fields allowed in analytics events.

**Yann André** works across product management, product design and software development, with a focus on applied AI. [Portfolio](https://yannandre.com).
