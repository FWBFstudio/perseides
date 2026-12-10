# Perseides

**Is the sky worth stepping outside for tonight?**

A clear forecast or a meteor shower on the calendar still leaves a decision to make. Will you see enough from where you are? Would a darker spot be worth the drive? When should you look up?

Perseides turns local conditions into a practical decision for someone who might step outside for a few minutes with no equipment. The current release follows the **2026 Perseid meteor shower**. Its observation finder runs in the seasonal flow. The Wishing Sky stays accessible after the season ends.

[Live demo](https://perseides-snowy.vercel.app) · [Wishing Sky](https://perseides-snowy.vercel.app/sky) · [How it works](https://perseides-snowy.vercel.app/how-it-works)

| After the shower | How the engine weighs the evidence |
| --- | --- |
| ![Perseides home page after the 2026 season, with a link to the Wishing Sky](docs/screenshots/season-closed.jpg) | ![The How it works page explaining the signals used by Perseides](docs/screenshots/how-it-works.jpg) |

## Product doctrine

The product starts with location and asks whether an event can give a first-time observer a moment worth remembering. To qualify, it must be visible to the naked eye, apparent to a beginner, worth a few minutes outdoors, time-bound, sensitive to location, quick to explain, and capable of eliciting surprise or wonder. An evening with nothing exceptional is a complete answer.

The [product doctrine](PRODUCT_DOCTRINE.md) describes two future sources of recommendations. The first is a curated set of established events, such as a prominent meteor shower or a visually striking eclipse. The second is a set of moments the product would calculate for a particular place and time, such as a low full Moon rising shortly after sunset. The event catalog currently contains the 2026 Perseids. Year-round selection, calculated moments, and an event-level decision to remain silent are part of the vision.

## The observation decision

During the Perseids flow, visitors can use device location on request or search for a city. The finder presents a stay-or-move decision, an observing window, and alternatives when the available data supports them.

1. Generate nearby candidate positions and gather cloud forecasts, artificial sky brightness, and estimates of road access.
2. Model the local night with twilight, the Moon's phase and altitude, and the meteor shower radiant's changing altitude. Use those signals to identify when conditions are most promising.
3. Compare the current spot with nearby alternatives. The [ranking model](lib/recommend.ts) weighs perceptible improvements in sky quality against the cost of the drive. It can recommend staying when the improvement is too small to justify moving.
4. Distinguish a named public point of interest from an estimated area. Show drive time when the routing provider returns one. Access, terrain, and safety still need to be checked on the ground.

Forecasts come from Open-Meteo. The engine uses David Lorenz's Light Pollution Atlas 2025, SunCalc and local radiant calculations, OpenStreetMap through Overpass and Nominatim, and OSRM routing. The seasonal event data uses the International Meteor Organization's 2026 calendar.

## The Wishing Sky

Making a wish belongs to the Perseids. During the active period, a visitor can send a short wish and first name. The server applies a basic lexical filter. Approved wishes can appear on an interactive globe, with approximate placement from a city or country when available. The archive remains readable after the season closes. The app's submission endpoint enforces the event dates.

An optional DeepL integration adds French and English translations where appropriate and retains the original text. The application can run without translation. Pending wishes stay out of the public app response.

## Experience design

The home page changes with the shower's phase, including a distinct end-of-season view that directs visitors to the archive. The finder leads with a decision and explains it in plain language. The interface is mobile-first, responds to French and English browser preferences, and has reduced-motion styling. The Wishing Sky pairs a 2D canvas globe with optional synthesized audio.

An invitation with CSS and Three.js motion experiments is available on an isolated prototype route. The observation and wishing flows work independently of that prototype.

## Architecture

| Layer | Implementation |
| --- | --- |
| Web | Next.js App Router, React, TypeScript, Tailwind CSS, deployed on Vercel |
| Observation | `POST /api/recommend`, ranking and night models in `lib/`, individual data adapters in `lib/providers/` |
| Wishes | `GET` and `POST /api/wishes`, with Supabase/PostgREST storage, server-side filtering and optional DeepL translation |
| Interface | UI in `components/`, language strings in `lib/i18n.ts`, Canvas 2D for the globe and Web Audio for sound |
| Product measurement | Vercel Analytics for page traffic and Umami for a fixed set of product actions in production |

## Data and privacy

The recommendation request uses location to calculate the result. The application has no server-side location history. In the browser, the last analysis and its location are kept in the current tab's session storage to support restoring or refreshing the result. Analytics events omit coordinates, place names, wish text, and identifiers.

An approved wish can publicly display its text, first name and approximate city. The globe uses positions rounded to half a degree where available. Submitting a wish needs no account or email. DeepL receives the text when translation is configured. The [privacy page](https://perseides-snowy.vercel.app/privacy) describes the production experience.

## Development

The project began with a Lovable prototype and was rebuilt in Next.js. The AI-assisted workflow uses the [product doctrine](PRODUCT_DOCTRINE.md) as a decision record, [repository guidance](AGENTS.md) to keep implementation in scope, isolated prototypes to explore interaction, and scripted checks to protect behavior such as observation timing and the closure of wish submissions. The recommendation engine uses explicit calculations and heuristics.

### Run locally

Use Node.js 24 and npm.

```bash
git clone https://github.com/FWBFstudio/perseides.git
cd perseides
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Outside production, use [the peak view](http://localhost:3000/?preview=peak) to inspect the seasonal interface. It changes the displayed phase and leaves the date-based submission rule in effect. Recommendation requests use live providers.

To connect your own test database, copy [.env.example](.env.example) to `.env.local` and set these server-side values. The site and deterministic checks can be run without credentials. With no Supabase connection, the Wishing Sky renders its empty state.

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | URL of your Supabase test project |
| `SUPABASE_SECRET_KEY` | Server-only Supabase secret key for the wishes API |
| `DEEPL_API_KEY` | Optional key for translating submitted wishes |

For a fresh test database, run [the wish-store setup](supabase/setup-wishes.sql), then apply [the optional translation migration](supabase/migrations/20260814_wish_translations.sql). The setup grants server-side access and removes direct access for public Data API roles. For an existing deployment, set `SUPABASE_SECRET_KEY`, redeploy, and verify wish reads with that key before applying the setup SQL. `SUPABASE_ANON_KEY` is a compatibility fallback during the transition. Keep credentials in local or host environment settings.

### Checks

```bash
npm run lint
npm run check:astro
npm run check:engine
npm run check:event
npm run check:season
npm run check:wishes
npm run check:meta
npm run check:analytics
npm run build
```

These checks cover astronomy calculations, recommendation fixtures, seasonal state and submission rules, wish handling, share metadata, and the allowed analytics payloads. Run `npm start` to serve the production build locally.

## Author

**Yann André**, founder of FWBF Studio. Perséide brings together product strategy, interaction design, and software development around one question about a night outdoors.

[Portfolio](https://yannandre.com)
