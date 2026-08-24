import type { Metadata } from "next";
import { headers } from "next/headers";
import SpotFinder from "@/components/SpotFinder";
import WishActions from "@/components/wishes/WishActions";
import Footer from "@/components/Footer";
import { pickLang, STRINGS } from "@/lib/i18n";
import { debugSurfacesEnabled } from "@/lib/debug";
import { openGraphFor, SITE_NAME, twitterFor } from "@/lib/site";
import { CURRENT_SHOWER } from "@/lib/events/showers";
import type { ShowerPhase } from "@/lib/events/phase";
import { formatDay, formatNight, showerStatus } from "@/lib/events/phase";
import type { SeasonState } from "@/lib/events/season";
import { nextSeasonYear, seasonYear } from "@/lib/events/season";

/**
 * Fuseau de l'utilisateur, déduit de l'en-tête posé par Vercel.
 *
 * La homepage ne demande pas la position : la géolocalisation n'arrive qu'au
 * clic, et rien n'est conservé. Cet en-tête suffit pourtant à situer la nuit
 * d'observation, ce qui évite d'annoncer « le maximum est passé » à quelqu'un
 * encore dehors. En son absence, UTC : l'état reste juste à quelques heures près.
 */
function readTimeZone(value: string | null): string {
  if (!value) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return "UTC";
  }
}

const PHASES = ["upcoming", "rising", "peak", "fading", "ended"] as const;

/**
 * État de saison tel que l'INTERFACE le montre.
 *
 * Dérivé de la phase affichée, et non de l'horloge, pour que `?preview=ended`
 * ferme aussi les vœux et permette de relire l'écran de fin hors saison.
 *
 * ⚠️ Ce n'est pas la règle d'accès. Un dépôt reste refusé ou accepté par
 * `/api/wishes`, qui décide seul et ne lit rien de ce que le client raconte :
 * un aperçu ne peut donc pas rouvrir un dépôt fermé.
 */
function seasonOfPhase(phase: ShowerPhase): SeasonState {
  if (phase === "upcoming") return "upcoming";
  if (phase === "ended") return "ended";
  return "active";
}

type Params = { searchParams: Promise<{ preview?: string }> };

/**
 * État affiché : celui de l'événement, sauf prévisualisation hors production.
 *
 * Les cinq états ne se rencontrent qu'à cinq moments de l'année ; sans
 * `?preview=`, quatre d'entre eux ne seraient jamais relus avant d'être vus par
 * quelqu'un. Seul l'affichage change, jamais le moteur. Voir `lib/debug.ts`.
 *
 * La page et ses métadonnées passent toutes deux par ici : une description de
 * partage qui contredirait le titre affiché serait pire que pas de description.
 */
async function resolve(searchParams: Params["searchParams"]) {
  const h = await headers();
  const lang = pickLang(h.get("accept-language"));
  const status = showerStatus(
    CURRENT_SHOWER,
    readTimeZone(h.get("x-vercel-ip-timezone"))
  );
  const demande = debugSurfacesEnabled()
    ? (await searchParams).preview
    : undefined;
  const phase = PHASES.includes(demande as (typeof PHASES)[number])
    ? (demande as ShowerPhase)
    : status.phase;
  return { lang, status, phase };
}

/**
 * Description de partage accordée à l'état de l'événement.
 *
 * L'image reste la même toute l'année : elle porte la marque, pas l'actualité,
 * et en générer une par phase multiplierait le travail sans rien apporter. Seul
 * le texte bouge. La page étant rendue à la demande, la description suit le
 * cycle sans intervention.
 */
export async function generateMetadata({
  searchParams,
}: Params): Promise<Metadata> {
  const { lang, phase } = await resolve(searchParams);
  const description = STRINGS[lang].eventMeta[phase];
  return {
    description,
    openGraph: openGraphFor({ title: SITE_NAME, description, url: "/", lang }),
    twitter: twitterFor({ title: SITE_NAME, description }),
  };
}

export default async function Home({ searchParams }: Params) {
  const { lang, status, phase } = await resolve(searchParams);
  const t = STRINGS[lang];

  const body =
    phase === "upcoming"
      ? t.eventBody.upcoming(
          formatDay(CURRENT_SHOWER.activeFrom, lang),
          formatNight(status.peakNight, lang)
        )
      : phase === "rising"
        ? t.eventBody.rising(
            formatNight(status.peakNight, lang),
            phase === status.phase ? status.nightsToPeak : null
          )
        : phase === "peak"
          ? t.eventBody.peak
          : phase === "fading"
            ? t.eventBody.fading(formatDay(CURRENT_SHOWER.activeTo, lang))
            : t.eventBody.ended;

  return (
    <main
      data-event-phase={phase}
      className="relative flex min-h-dvh flex-col items-center px-6 pt-[max(4.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] text-center"
    >
      <div className="starfield" aria-hidden />
      <div className="meteor" aria-hidden />

      <h1 className="site-title text-reveal text-[clamp(2.5rem,11vw,4rem)] font-light tracking-[0.08em] text-moon [animation-delay:0.15s] [text-shadow:0_0_40px_rgba(194,204,219,0.12)]">
        Perseides
      </h1>

      <p
        data-invite
        className={`text-reveal mt-5 max-w-[20rem] text-[clamp(1.1rem,4.6vw,1.4rem)] leading-snug font-light [animation-delay:0.45s] sm:max-w-md ${
          phase === "peak" ? "text-accent" : "text-moon"
        }`}
      >
        {t.eventTitle[phase]}
      </p>

      <p
        data-invite
        className="text-reveal mt-3 max-w-[21rem] text-[0.95rem] leading-relaxed text-muted [animation-delay:0.7s] sm:max-w-md"
      >
        {body}
      </p>

      {phase === "ended" ? (
        <div className="flex-1" aria-hidden />
      ) : (
        <div className="finder-slot text-reveal relative z-10 mt-12 flex w-full flex-1 flex-col items-center [animation-delay:0.95s]">
          <SpotFinder lang={lang} debugSurfaces={debugSurfacesEnabled()} />
        </div>
      )}

      <div className="text-reveal flex flex-col items-center [animation-delay:1.2s]">
        {/* Une seule voix sur la fermeture : le bloc des vœux dit lui-même ce
            qui ferme, ce qui reste et quand cela rouvre. La ligne d'invitation
            qui vivait ici répétait les deux paragraphes au-dessus. */}
        <WishActions
          lang={lang}
          state={seasonOfPhase(phase)}
          year={seasonYear()}
          nextYear={nextSeasonYear()}
        />
      </div>

      <div className="text-reveal [animation-delay:1.4s]">
        <Footer lang={lang} />
      </div>
    </main>
  );
}
