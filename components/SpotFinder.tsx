"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useState } from "react";
import type {
  Decision,
  Destination,
  MoonInfo,
  Recommendation,
  RecommendResponse,
} from "@/types";
import { STRINGS, type Lang, type Strings } from "@/lib/i18n";
import { EVENTS, trackEvent } from "@/lib/analytics";
import ShowerGuidanceCard from "@/components/ShowerGuidance";
import LocationPicker from "@/components/LocationPicker";
import { formatCoordinates, parseLocationInput } from "@/lib/location-input";
import {
  clearAnalysis,
  loadAnalysis,
  saveAnalysis,
} from "@/lib/session-results";

/** Restauration avant le premier paint côté client, sans warning SSR. */
const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

type Phase =
  | { name: "idle" }
  | { name: "locating" }
  | { name: "analyzing" }
  | { name: "done"; data: RecommendResponse }
  /** Choix d'un lieu. `previous` permet d'annuler sans rien perdre. */
  | { name: "picking"; previous: RecommendResponse | null; message: string | null }
  | { name: "error"; message: string };

/**
 * Position forcée via ?pos=lat,lon, hors production seulement. Jamais stockée,
 * lue au clic uniquement. En production, la recherche de ville rend déjà ce
 * service sans laisser un paramètre d'URL court-circuiter la géolocalisation.
 */
function debugPosition(autorise: boolean): { lat: number; lon: number } | null {
  if (!autorise) return null;
  const raw = new URLSearchParams(window.location.search).get("pos");
  if (!raw) return null;
  const [lat, lon] = raw.split(",").map(Number);
  return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
}

function locate(): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("unavailable"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          lat: position.coords.latitude,
          lon: position.coords.longitude,
        }),
      (error) => reject(error),
      { timeout: 12000, maximumAge: 300000 }
    );
  });
}

/** URL de navigation la plus native possible : Plans sur iOS, geo: sur Android. */
function navigationUrl(destination: Destination, label: string): string {
  const { lat, lon } = destination;
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  if (/iPad|iPhone|iPod/.test(ua)) {
    return `https://maps.apple.com/?daddr=${lat},${lon}&dirflg=d`;
  }
  if (/Android/.test(ua)) {
    return `geo:${lat},${lon}?q=${lat},${lon}(${encodeURIComponent(label)})`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
}

function destinationName(destination: Destination, t: Strings): string {
  if (destination.confidence === "area") return t.areaName(destination.town);
  return destination.name ?? t.kindNames[destination.kind] ?? t.kindNames.parking;
}

function formatRatio(ratio: number): string {
  return String(ratio).replace(".", ",");
}


/**
 * Rôle décisionnel affiché, dérivé des sorties existantes du moteur.
 * Aucun recalcul : `decision`, `role`, `worthiness` et `drivingMinutes`
 * viennent tels quels de l'API. Un trajet court qui vaut le coup se lit
 * « meilleur choix » ; un trajet long réellement justifié se lit « ça vaut
 * le trajet ». Le ciel le plus sombre n'est jamais une recommandation.
 */
const LOCAL_TRIP_MAX_MIN = 25;

/**
 * MESURE d'une analyse aboutie. Le nom de l'événement porte déjà la décision,
 * il serait redondant de la répéter en propriété. Pour un déplacement, la seule
 * chose ajoutée est l'effort demandé, dans les deux classes que l'interface
 * distingue déjà : jamais une durée exacte, jamais un lieu.
 */
function trackResult(data: RecommendResponse): void {
  if (data.decision === "stay") {
    trackEvent(EVENTS.spotResultStay);
    return;
  }
  const principale = data.recommendations.find((r) => r.role !== "best_sky");
  trackEvent(EVENTS.spotResultMove, {
    trip: principale && isLongTrip(principale) ? "far" : "local",
  });
}

/** Au-delà, ce n'est plus une alternative mais un catalogue. */
const MAX_ALTERNATIVES = 3;

function isLongTrip(reco: Recommendation): boolean {
  const minutes = reco.drivingMinutes ?? Math.round(reco.distanceKm * 1.1 + 5);
  return minutes > LOCAL_TRIP_MAX_MIN;
}

function decisionKicker(reco: Recommendation, t: Strings): string {
  return isLongTrip(reco) ? t.decisionWorthTrip : t.decisionBestChoice;
}


/**
 * Une destination calculée par le moteur peut jouer deux rôles très différents,
 * et le moteur les distingue déjà sans que l'interface l'ait exploité.
 *
 * En mode « bouge », `best_sky` a passé trois filtres, dont une justification
 * partielle du trajet : c'est une VRAIE ALTERNATIVE, que quelqu'un peut
 * choisir à la place du compromis recommandé.
 *
 * En mode « reste ici », `best_sky` n'est retenu que sur un critère de
 * noirceur, sans aucun test de justification : lib/recommend.ts le qualifie
 * lui-même « à titre d'information ». L'afficher sous « pour aller plus loin »
 * revenait à proposer un trajet que le moteur vient de juger non rentable.
 * C'est une PREUVE D'ANALYSE, pas une option.
 */
function isActionable(reco: Recommendation, decision: Decision): boolean {
  return !(reco.role === "best_sky" && decision === "stay");
}

/**
 * État éditorial de la conclusion. Jamais affiché : il ne sert qu'à choisir la
 * formulation. Entièrement dérivé de sorties existantes, sans nouveau seuil —
 * `STAY_GOOD_QUALITY` est celui qui distinguait déjà les deux textes de STAY,
 * et la longueur du trajet celui qui choisit déjà le libellé du hero.
 */
type RecommendationState =
  | "stay_strong"
  | "stay_balanced"
  | "stay_limited"
  | "move_clear"
  | "move_worth_it";

const STAY_GOOD_QUALITY = 65;

function recommendationState(
  data: RecommendResponse,
  best: Recommendation | undefined
): RecommendationState {
  if (data.decision === "stay") {
    if (data.current.quality < STAY_GOOD_QUALITY) return "stay_limited";
    // Aucun ciel nettement plus sombre à portée : on est vraiment bien ici.
    const darker = (data.recommendations ?? []).some((r) => r.role === "best_sky");
    return darker ? "stay_balanced" : "stay_strong";
  }
  return best && isLongTrip(best) ? "move_worth_it" : "move_clear";
}

/** Messages d'analyse qui se succèdent calmement (2,4 s), sans boucler. */
function StatusSequence({ messages }: { messages: string[] }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (index >= messages.length - 1) return;
    const timer = setTimeout(() => setIndex((i) => i + 1), 2400);
    return () => clearTimeout(timer);
  }, [index, messages.length]);
  return (
    <p
      key={index}
      className="status-message text-base tracking-[0.06em] text-muted"
      role="status"
    >
      {messages[index]}
    </p>
  );
}

export default function SpotFinder({
  lang,
  hint = null,
  debugSurfaces = false,
}: {
  lang: Lang;
  /** Nuance de contexte sous le bouton, quand l'état de l'événement en appelle une. */
  hint?: string | null;
  /** Les aides au développement sont autorisées hors production. */
  debugSurfaces?: boolean;
}) {
  const t = STRINGS[lang];
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  const [stale, setStale] = useState(false);
  const [placeLabel, setPlaceLabel] = useState<string | null>(null);
  const [lastPosition, setLastPosition] = useState<{
    lat: number;
    lon: number;
  } | null>(null);

  // Continuité de session : le dernier résultat est restauré avant le paint,
  // donc l'utilisateur ne voit jamais repasser l'écran initial.
  useIsomorphicLayoutEffect(() => {
    const restored = loadAnalysis();
    if (restored) {
      setPhase({ name: "done", data: restored.data });
      setStale(restored.stale);
      setLastPosition(restored.position);
      setPlaceLabel(restored.label ?? null);
    }
    // Le masque anti-flash posé par le script inline n'a plus lieu d'être.
    delete document.documentElement.dataset.restoring;
  }, []);

  /**
   * MESURE. Les deux seuls appels du parcours d'analyse vivent ici, et non dans
   * un effet de rendu : une analyse est un appel à cette fonction, ni un rendu,
   * ni une restauration de session, ni un changement de langue. La restauration
   * pose directement la phase « done » sans passer par ici, donc elle ne peut
   * pas fabriquer de faux entonnoir. Un échec ne produit aucun résultat.
   */
  async function analyze(
    position: { lat: number; lon: number },
    label?: string
  ) {
    setPhase({ name: "analyzing" });
    if (label !== undefined) setPlaceLabel(label);
    trackEvent(EVENTS.spotSearchStarted);
    try {
      const res = await fetch("/api/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(position),
      });
      if (!res.ok) throw new Error(`API ${res.status}`);
      const data = (await res.json()) as RecommendResponse;
      saveAnalysis(data, position, label ?? placeLabel ?? undefined);
      setLastPosition(position);
      setStale(false);
      setPhase({ name: "done", data });
      trackResult(data);
    } catch {
      setPhase({ name: "error", message: t.analysisFailed });
    }
  }

  async function locateAndAnalyze(previous: RecommendResponse | null = null) {
    const debug = debugPosition(debugSurfaces);
    if (debug) {
      await analyze(debug, t.myLocation);
      return;
    }
    setPhase({ name: "locating" });
    try {
      const position = await locate();
      // Contexte de lieu pour un éventuel vœu : position QUANTIFIÉE à 0.5°
      // (~50 km), session uniquement — jamais la position brute.
      try {
        sessionStorage.setItem(
          "perseides-wish-place",
          JSON.stringify({
            qlat: Math.round(position.lat * 2) / 2,
            qlon: Math.round(position.lon * 2) / 2,
          })
        );
      } catch {}
      await analyze(position, t.myLocation);
    } catch {
      // Permission refusée ou indisponible : on bascule sur la saisie
      // manuelle sans jamais bloquer l'utilisateur.
      setPhase({ name: "picking", previous, message: t.deniedHint });
    }
  }

  /** Coordonnées explicites : aucun appel réseau. Sinon, géocodage. */
  async function submitLocation(raw: string) {
    const parsed = parseLocationInput(raw);
    const previous = phase.name === "picking" ? phase.previous : null;

    if (parsed.kind === "coordinates") {
      await analyze(
        { lat: parsed.lat, lon: parsed.lon },
        formatCoordinates(parsed.lat, parsed.lon)
      );
      return;
    }
    if (parsed.kind !== "place") {
      setPhase({ name: "picking", previous, message: t.invalidCoordinates });
      return;
    }

    setPhase({ name: "locating" });
    try {
      const res = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(parsed.query)}&count=5&language=${lang}`
      );
      const json = (await res.json()) as {
        results?: {
          latitude: number;
          longitude: number;
          name?: string;
          country?: string;
          country_code?: string;
        }[];
      };
      const hit = json.results?.[0];
      if (!hit) {
        setPhase({ name: "picking", previous, message: t.placeNotFound });
        return;
      }
      // Ville saisie volontairement : réutilisable pour situer un vœu.
      try {
        sessionStorage.setItem(
          "perseides-wish-place",
          JSON.stringify({ city: hit.name ?? parsed.query })
        );
      } catch {}
      const label = [hit.name ?? parsed.query, hit.country]
        .filter(Boolean)
        .join(", ");
      await analyze({ lat: hit.latitude, lon: hit.longitude }, label);
    } catch {
      setPhase({ name: "picking", previous, message: t.citySearchFailed });
    }
  }

  if (phase.name === "idle" || phase.name === "error") {
    return (
      <div className="analysis-entry flex flex-col items-center gap-4">
        <button
          onClick={() => locateAndAnalyze()}
          className="pressable rounded-full border border-accent/40 bg-accent/5 px-10 py-4 text-base tracking-[0.04em] text-accent hover:border-accent/70 hover:bg-accent/10"
        >
          {t.cta}
        </button>
        {hint && (
          <p className="max-w-[19rem] text-[0.8rem] leading-relaxed text-muted">
            {hint}
          </p>
        )}
        <button
          onClick={() =>
            setPhase({ name: "picking", previous: null, message: null })
          }
          className="pressable rounded-full px-4 py-2 text-[0.8rem] tracking-[0.04em] text-muted hover:text-foreground"
        >
          {t.chooseAnotherPlace}
        </button>
        {phase.name === "error" && (
          <p className="max-w-[20rem] text-sm text-muted">{phase.message}</p>
        )}
      </div>
    );
  }

  if (phase.name === "locating" || phase.name === "analyzing") {
    return (
      <div className="analyzing flex flex-col items-center gap-5 pt-6">
        <span
          aria-hidden
          className="block h-1.5 w-1.5 animate-pulse rounded-full bg-accent/80 [animation-duration:2.4s]"
        />
        {phase.name === "locating" ? (
          <p className="status-message text-base tracking-[0.06em] text-muted" role="status">
            {t.statusLocating}
          </p>
        ) : (
          <StatusSequence messages={t.statusSequence} />
        )}
      </div>
    );
  }

  if (phase.name === "picking") {
    const previous = phase.previous;
    return (
      <LocationPicker
        t={t}
        error={phase.message}
        canCancel={previous !== null}
        onSubmit={(value) => submitLocation(value)}
        onUseMyLocation={() => locateAndAnalyze(previous)}
        onCancel={() => {
          // Annuler ne détruit rien : on retrouve l'analyse précédente.
          if (previous) setPhase({ name: "done", data: previous });
          else setPhase({ name: "idle" });
        }}
      />
    );
  }

  return (
    <Results
      data={phase.data}
      t={t}
      placeLabel={placeLabel}
      onChangePlace={() =>
        setPhase({
          name: "picking",
          previous: phase.name === "done" ? phase.data : null,
          message: null,
        })
      }
      stale={stale}
      onRefresh={lastPosition ? () => analyze(lastPosition) : undefined}
      onReset={() => {
        clearAnalysis();
        setStale(false);
        setPhase({ name: "idle" });
      }}
    />
  );
}

/**
 * Ligne Lune : discrète quand la Lune est sans conséquence, visible quand elle
 * contraint la nuit. Le créneau n'apparaît ici qu'à défaut de section « ce
 * soir », pour ne jamais afficher deux fois la même heure.
 */
function MoonLine({
  moon,
  window,
  t,
}: {
  moon: MoonInfo;
  window?: { start: string; end: string; wholeNight: boolean };
  t: Strings;
}) {
  const showWindow = window ? !window.wholeNight : false;
  const showMoon = moon.level !== "none" || moon.optimal;
  if (!showWindow && !showMoon) return null;
  return (
    <div className="flex flex-col gap-1.5">
      {showWindow && window && (
        <p className="text-[0.8rem] tracking-[0.04em] text-accent">
          {t.bestWindowLine(window.start, window.end)}
        </p>
      )}
      {moon.level !== "none" ? (
        <p className="text-[0.7rem] text-muted">
          {t.moonLabel} · {t.moonPercent(Math.round(moon.illumination * 100))}
          {moon.setLocal && ` · ${t.moonSetAt(moon.setLocal)}`}
          {!moon.setLocal && moon.riseLocal && ` · ${t.moonRiseAt(moon.riseLocal)}`}
        </p>
      ) : (
        moon.optimal && (
          <p className="text-[0.7rem] text-muted/70">
            {t.moonLabel} · {t.moonNew} · {t.moonOptimal}
          </p>
        )
      )}
    </div>
  );
}

/**
 * Ce que le déplacement change, pour la seule décision retenue.
 *
 * Deux scores côte à côte ont été le défaut du Sprint 5 : ils faisaient
 * rivaliser deux destinations. Ici ce sont deux états du même utilisateur,
 * avant et après. La lecture doit donc être une progression, pas une liste :
 * une direction, et « ici » délibérément en retrait par rapport à « là-bas ».
 * Le détail chiffré est visuel ; la phrase équivalente est lue à voix haute.
 */
function ComparisonStrip({
  current,
  reco,
  t,
}: {
  current: RecommendResponse["current"];
  reco: Recommendation;
  t: Strings;
}) {
  const hereSky =
    current.skyRank >= 0 ? t.skyLabels[current.skyRank] : t.skyUnknown;
  const thereSky = reco.skyRank >= 0 ? t.skyLabels[reco.skyRank] : t.skyUnknown;
  const ratio =
    reco.improvementRatio !== null ? formatRatio(reco.improvementRatio) : null;

  return (
    <div className="mt-5 border-t border-white/8 pt-4">
      <p className="text-[0.58rem] tracking-[0.18em] text-muted/70 uppercase">
        {t.gainTitle}
      </p>

      <p className="sr-only">
        {t.comparisonSpoken(
          `${t.scoreOutOf(current.quality)}, ${hereSky}`,
          `${t.scoreOutOf(reco.quality)}, ${thereSky}`,
          destinationName(reco.destination, t),
          ratio
        )}
      </p>

      <div
        aria-hidden
        className="mt-2.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2"
      >
        <div className="min-w-0">
          <p className="text-[0.6rem] tracking-[0.14em] text-muted/70 uppercase">
            {t.hereLabel}
          </p>
          <p className="mt-0.5 text-[1.4rem] leading-none font-light text-muted tabular-nums">
            {current.quality}
          </p>
          <p className="mt-1 text-[0.7rem] leading-snug text-muted/70">
            {hereSky}
          </p>
        </div>

        <span className="px-0.5 text-[0.95rem] text-muted/50">→</span>

        <div className="min-w-0">
          <p className="text-[0.6rem] tracking-[0.14em] text-accent/80 uppercase">
            {t.thereLabel}
          </p>
          <p className="mt-0.5 text-[1.4rem] leading-none font-light text-moon tabular-nums">
            {reco.quality}
          </p>
          <p className="mt-1 text-[0.7rem] leading-snug text-accent/90">
            {thereSky}
          </p>
        </div>
      </div>

      {ratio && (
        <p className="mt-3 text-[0.9rem] text-accent">{t.darkerShort(ratio)}</p>
      )}
    </div>
  );
}

function BestCard({
  reco,
  current,
  t,
}: {
  reco: Recommendation;
  current: RecommendResponse["current"];
  t: Strings;
}) {
  const { destination } = reco;
  const name = destinationName(destination, t);
  const minutes = reco.drivingMinutes;

  return (
    <article className="w-full rounded-3xl border border-white/12 bg-surface/60 px-6 py-7 text-left">
      {/* 1. La décision. C'est la réponse à « qu'est-ce que je fais ce soir ». */}
      <p className="text-[0.7rem] tracking-[0.2em] text-accent uppercase">
        {decisionKicker(reco, t)}
      </p>

      {/* 2. Le lieu. */}
      <h2 className="mt-3 text-[1.7rem] leading-tight font-light text-foreground">
        {name}
      </h2>
      {destination.confidence === "poi" && destination.town && (
        <p className="mt-0.5 text-sm text-muted">{t.nearTown(destination.town)}</p>
      )}

      {/* 3. Le coût du déplacement : le temps décide, la distance renseigne. */}
      <p className="mt-4 flex items-baseline gap-2">
        <span className="text-[1.35rem] leading-none font-light text-moon tabular-nums">
          {minutes !== null
            ? t.driveMinutes(minutes)
            : t.distanceAside(reco.distanceKm)}
        </span>
        {minutes !== null && (
          <span className="text-[0.85rem] text-muted tabular-nums">
            {t.distanceAside(reco.distanceKm)}
          </span>
        )}
      </p>

      {/* 4. Ce que ça change par rapport à ici. */}
      <ComparisonStrip current={current} reco={reco} t={t} />

      {destination.confidence === "area" && (
        <p className="mt-4 text-xs leading-relaxed text-muted/70">{t.areaHint}</p>
      )}

      <a
        href={navigationUrl(destination, name)}
        onClick={() => trackEvent(EVENTS.directionsClicked)}
        className="pressable mt-6 block w-full rounded-full bg-accent py-3.5 text-center text-base font-medium tracking-[0.04em] text-[#0a1420]"
      >
        {t.goThere}
      </a>

      {/* Ce que Perseides sait du ciel régional, il ne le sait pas de ce qu'il
          y a autour de toi : un lampadaire dans le champ de vision empêche les
          yeux de s'adapter, et rien dans nos données ne le voit. La nuance
          n'apparaît que si le trajet demande un vrai effort, et vient après
          l'action pour ne pas la freiner. */}
      {isLongTrip(reco) && (
        <div className="mt-6 border-t border-white/8 pt-4">
          <p className="text-[0.58rem] tracking-[0.16em] text-muted/80 uppercase">
            {t.localCheckTitle}
          </p>
          <p className="mt-2 text-[0.8rem] leading-relaxed text-muted">
            {t.localCheckAction}
          </p>
          <p className="mt-2 text-[0.8rem] leading-relaxed text-muted">
            {t.localCheckWhy}
          </p>
        </div>
      )}
    </article>
  );
}

function AltCard({
  reco,
  t,
  note,
}: {
  reco: Recommendation;
  t: Strings;
  note?: string;
}) {
  const { destination } = reco;
  const name = destinationName(destination, t);
  const skyLabel = reco.skyRank >= 0 ? t.skyLabels[reco.skyRank] : t.skyUnknown;
  const minutes = reco.drivingMinutes;
  // Le ciel le plus sombre est une exploration, jamais une recommandation.
  const label =
    reco.role === "best_sky" ? t.furtherAfield : t.roleTitles[reco.role];

  return (
    <article className="w-full border-t border-white/8 px-1 py-4 text-left">
      <p className="text-[0.58rem] tracking-[0.18em] text-muted/80 uppercase">
        {label}
      </p>
      <div className="mt-1.5 flex items-baseline justify-between gap-3">
        <h3 className="min-w-0 text-[1.05rem] leading-snug font-light text-foreground">
          {name}
          {destination.confidence === "poi" && destination.town && (
            <span className="text-muted"> · {t.nearTown(destination.town)}</span>
          )}
        </h3>
        <span className="shrink-0 text-[0.95rem] text-moon tabular-nums">
          {minutes !== null ? `${minutes} min` : `${reco.distanceKm} km`}
        </span>
      </div>
      {/* Pas de score en vedette ici : il inviterait à arbitrer deux nombres
          alors que la décision est déjà prise plus haut. */}
      <p className="mt-1 text-[0.8rem] text-muted">
        {reco.improvementRatio !== null
          ? t.proofDarker(formatRatio(reco.improvementRatio))
          : skyLabel}
      </p>
      {note && (
        <p className="mt-1.5 text-xs leading-relaxed text-muted/70">{note}</p>
      )}
      <a
        href={navigationUrl(destination, name)}
        onClick={() => trackEvent(EVENTS.alternativeClicked, { role: reco.role })}
        className="pressable mt-1 inline-block rounded-full py-3.5 text-[0.8rem] tracking-[0.04em] text-accent/90 hover:text-accent"
      >
        {t.goThere} →
      </a>
    </article>
  );
}

function StayCard({
  data,
  state,
  t,
}: {
  data: RecommendResponse;
  state: RecommendationState;
  t: Strings;
}) {
  const { current } = data;
  const skyLabel =
    current.skyRank >= 0 ? t.skyLabels[current.skyRank] : t.skyUnknown;
  const limited = state === "stay_limited";

  return (
    <article className="w-full rounded-3xl border border-white/12 bg-surface/60 px-6 py-7 text-left">
      {/* Rester est une recommandation à part entière : elle prend le titre. */}
      <h2 className="text-[1.7rem] leading-tight font-light text-foreground">
        {limited ? t.decisionStayLimited : t.decisionStayGood}
      </h2>
      <p className="mt-3 text-[0.95rem] leading-relaxed text-muted">
        {limited
          ? t.stayLimitedBody
          : state === "stay_strong"
            ? t.stayStrongBody
            : t.stayGoodBody}
      </p>

      {/* Le score justifie la décision, il ne la remplace pas. */}
      <p className="mt-5 text-[0.95rem] text-accent/90">
        {t.qualityProof(skyLabel, current.quality)}
      </p>
      <p className="mt-1.5 text-[0.85rem] text-muted">
        {t.cloudLabel(current.weather.meanCloudCover)}
      </p>

      <p className="mt-5 border-t border-white/8 pt-4 text-xs leading-relaxed text-muted">
        {t.stayGuidance}
      </p>
    </article>
  );
}

/**
 * Preuve que les alentours ont été comparés. Elle remplace la section des
 * options quand aucune n'est actionable : sans elle, « reste ici » se lirait
 * comme « rien trouvé ». Traitement volontairement sobre, et aucun bouton
 * d'itinéraire : proposer d'y aller contredirait ce que la phrase affirme.
 */
function AnalysisEvidence({
  evidence,
  t,
  /** La section des options porte déjà un filet de clôture : on n'en ajoute
      pas un second, deux traits rapprochés se lisant comme un défaut. */
  afterOptions,
}: {
  evidence: Recommendation | undefined;
  t: Strings;
  afterOptions: boolean;
}) {
  return (
    <section
      className={`w-full px-1 text-left ${
        afterOptions ? "" : "border-t border-white/12 pt-6"
      }`}
    >
      <h2 className="text-[0.58rem] tracking-[0.18em] text-muted uppercase">
        {t.aroundYouTitle}
      </h2>
      <p className="mt-2 text-[0.8rem] leading-relaxed text-muted">
        {t.aroundYouCompared}
      </p>
      {evidence && (
        <div className="mt-4">
          <p className="text-[0.58rem] tracking-[0.16em] text-muted/80 uppercase">
            {t.darkestFoundLabel}
          </p>
          <p className="mt-1 text-[0.95rem] leading-snug text-foreground">
            {destinationName(evidence.destination, t)}
            {evidence.destination.confidence === "poi" &&
              evidence.destination.town && (
                <span className="text-muted">
                  {" "}
                  · {t.nearTown(evidence.destination.town)}
                </span>
              )}
          </p>
          {evidence.drivingMinutes !== null && (
            <p className="mt-1 text-[0.8rem] text-muted tabular-nums">
              {t.darkestFigures(
                evidence.quality,
                evidence.distanceKm,
                evidence.drivingMinutes
              )}
            </p>
          )}
          {evidence.improvementRatio !== null && (
            <p className="mt-1 text-[0.8rem] text-muted">
              {t.proofDarker(formatRatio(evidence.improvementRatio))}
            </p>
          )}
          <p className="mt-2 text-[0.8rem] leading-relaxed text-muted">
            {t.darkerNotWorth}
          </p>
          {/* Le moteur conseille, l'utilisateur décide : le lieu trouvé reste
              consultable. Lien discret, jamais un bouton plein, pour ne pas
              contredire la phrase qui précède. */}
          <a
            onClick={() =>
              trackEvent(EVENTS.alternativeClicked, { role: "best_sky" })
            }
            href={navigationUrl(
              evidence.destination,
              destinationName(evidence.destination, t)
            )}
            className="pressable mt-1 inline-block rounded-full py-3.5 text-[0.8rem] tracking-[0.04em] text-accent/90 hover:text-accent"
          >
            {t.seePlace} →
          </a>
        </div>
      )}
    </section>
  );
}

function Results({
  data,
  t,
  placeLabel,
  onChangePlace,
  stale,
  onRefresh,
  onReset,
}: {
  data: RecommendResponse;
  t: Strings;
  placeLabel: string | null;
  onChangePlace: () => void;
  stale: boolean;
  onRefresh?: () => void;
  onReset: () => void;
}) {
  const recos = data.recommendations ?? [];
  const stay = data.decision === "stay";
  const best = stay ? undefined : recos[0];
  const state = recommendationState(data, best);
  // Une section d'options n'existe que si elle contient de vraies options.
  const candidates = stay ? recos : recos.slice(1);
  const others = candidates.filter((r) => isActionable(r, data.decision));
  const evidence = candidates.find((r) => !isActionable(r, data.decision));

  return (
    <div
      data-results
      className="flex w-full max-w-md flex-col items-center gap-5 pb-10"
    >
      {placeLabel && (
        <p className="text-reveal w-full px-2 text-center text-[0.65rem] tracking-[0.06em] text-muted/80">
          {t.analyzingPlace(placeLabel)}
        </p>
      )}

      {/* OÙ ? Une seule recommandation dominante, jamais deux. */}
      {stay ? (
        <div className="text-reveal w-full [animation-delay:0.05s]">
          <StayCard data={data} state={state} t={t} />
        </div>
      ) : best ? (
        <div className="text-reveal w-full [animation-delay:0.05s]">
          <BestCard reco={best} current={data.current} t={t} />
        </div>
      ) : (
        <p className="text-reveal text-sm text-muted">{t.noRecommendation}</p>
      )}

      {/* QUAND, et COMMENT REGARDER. Le créneau ne vit qu'ici. */}
      <div className="text-reveal w-full [animation-delay:0.18s]">
        {data.shower && <ShowerGuidanceCard shower={data.shower} t={t} />}
        <div className={data.shower ? "mt-3 px-2" : "px-2"}>
          <MoonLine
            moon={data.moon}
            window={data.shower ? undefined : data.current.window}
            t={t}
          />
        </div>
      </div>

      {/* Rupture de niveau : la décision est prise, ce qui suit est facultatif.
          L'écart vertical et la règle disent « autre chose » avant même la
          lecture du titre ; chaque option porte ensuite sa raison d'être. */}
      {others.length > 0 && (
        <section className="text-reveal mt-6 w-full border-y border-white/12 px-1 pt-7 pb-6 text-left [animation-delay:0.3s]">
          <h2 className="text-[0.62rem] tracking-[0.2em] text-foreground/70 uppercase">
            {t.moreOptions}
          </h2>
          <p className="mt-1.5 text-[0.75rem] leading-relaxed text-muted/60">
            {t.moreOptionsHint}
          </p>
          <div className="mt-4">
            {others.slice(0, MAX_ALTERNATIVES).map((reco) => (
              <AltCard
                key={reco.role}
                reco={reco}
                t={t}
                note={
                  reco.role === "local_setting"
                    ? t.localSettingNote
                    : stay
                      ? t.stayAltNote
                      : undefined
                }
              />
            ))}
          </div>
        </section>
      )}

      {/* La preuve accompagne les options plutôt que de les remplacer : un
          ciel plus sombre écarté reste une information sur ce qui a été
          cherché, même quand une option locale existe par ailleurs. */}
      {stay && (
        <div
          className={`text-reveal w-full [animation-delay:0.36s] ${
            others.length > 0 ? "mt-1" : "mt-6"
          }`}
        >
          <AnalysisEvidence
            evidence={evidence}
            afterOptions={others.length > 0}
            t={t}
          />
        </div>
      )}

      <Link
        href="/how-it-works"
        onClick={() => trackEvent(EVENTS.howItWorksOpened)}
        className="pressable text-reveal mt-2 rounded px-3 py-3.5 text-center text-[0.72rem] tracking-[0.04em] text-muted underline decoration-muted/30 underline-offset-4 hover:text-foreground hover:decoration-muted [animation-delay:0.5s]"
      >
        {t.howItWorksLink}
      </Link>

      <p className="mt-2 max-w-[22rem] text-center text-[0.6rem] leading-relaxed text-muted/50">
        {t.analyzedFooter(data.analyzedCount)} · {data.sources.weather} ·{" "}
        {data.sources.lightPollution} · {data.sources.places}
      </p>
      <div className="max-w-[22rem] text-center">
        <p className="text-[0.58rem] tracking-[0.16em] text-muted/50 uppercase">
          {t.safetyTitle}
        </p>
        <p className="mt-1 text-[0.6rem] leading-relaxed text-muted/40">
          {t.safetyNote}
        </p>
      </div>
      <div className="mt-1 flex flex-col items-center gap-2">
        {stale && onRefresh && (
          <button
            onClick={onRefresh}
            className="pressable rounded-full border border-accent/30 px-5 py-2.5 text-sm tracking-[0.04em] text-accent hover:border-accent/60"
          >
            {t.refreshConditions}
          </button>
        )}
        <button
          onClick={onChangePlace}
          className="pressable rounded-full border border-white/12 px-6 py-2.5 text-sm tracking-[0.04em] text-foreground/90 hover:border-white/30"
        >
          {t.tryAnotherLocation}
        </button>
        <button
          onClick={onReset}
          className="pressable px-3 py-2 text-sm tracking-[0.06em] text-muted underline-offset-4 hover:text-foreground"
        >
          {t.restart}
        </button>
      </div>
    </div>
  );
}
