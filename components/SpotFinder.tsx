"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import type {
  Destination,
  MoonInfo,
  Recommendation,
  RecommendResponse,
} from "@/types";
import { STRINGS, type Lang, type Strings } from "@/lib/i18n";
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

/** Position de debug via ?pos=lat,lon — jamais stockée, lecture au clic uniquement. */
function debugPosition(): { lat: number; lon: number } | null {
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

export default function SpotFinder({ lang }: { lang: Lang }) {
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

  async function analyze(
    position: { lat: number; lon: number },
    label?: string
  ) {
    setPhase({ name: "analyzing" });
    if (label !== undefined) setPlaceLabel(label);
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
    } catch {
      setPhase({ name: "error", message: t.analysisFailed });
    }
  }

  async function locateAndAnalyze(previous: RecommendResponse | null = null) {
    const debug = debugPosition();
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

function Module({
  label,
  value,
  detail,
  accent,
}: {
  label: string;
  value: string;
  detail?: string;
  accent?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 text-left">
      <p className="text-[0.58rem] tracking-[0.16em] text-muted/80 uppercase">
        {label}
      </p>
      <p
        className={`text-[0.95rem] leading-tight ${accent ? "text-accent" : "text-foreground"}`}
      >
        {value}
      </p>
      {detail && (
        <p className="text-[0.65rem] leading-tight text-muted/70">{detail}</p>
      )}
    </div>
  );
}

/**
 * Ligne Lune + créneau : discrète quand la Lune est sans conséquence,
 * visible quand elle contraint la nuit (fenêtre réduite, coucher à attendre).
 */
function MoonAndWindow({
  moon,
  window,
  t,
}: {
  moon: MoonInfo;
  window: { start: string; end: string; wholeNight: boolean };
  t: Strings;
}) {
  const showWindow = !window.wholeNight;
  const showMoon = moon.level !== "none" || moon.optimal;
  if (!showWindow && !showMoon) return null;
  return (
    <div className="mt-4 flex flex-col gap-1.5">
      {showWindow && (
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

function BestCard({
  reco,
  moon,
  t,
}: {
  reco: Recommendation;
  moon: MoonInfo;
  t: Strings;
}) {
  const { destination } = reco;
  const name = destinationName(destination, t);
  const skyLabel = reco.skyRank >= 0 ? t.skyLabels[reco.skyRank] : t.skyUnknown;

  return (
    <article className="w-full rounded-3xl border border-white/12 bg-surface/60 px-6 py-6 text-left">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[0.62rem] tracking-[0.2em] text-accent/90 uppercase">
          {t.roleTitles.balanced}
        </p>
        <p className="shrink-0 text-[0.58rem] tracking-[0.14em] text-muted uppercase">
          {t.worthBadges[reco.worthiness]}
        </p>
      </div>

      <h3 className="mt-2 text-[1.7rem] leading-tight font-light text-foreground">
        {name}
      </h3>
      {destination.confidence === "poi" && destination.town && (
        <p className="mt-0.5 text-sm text-muted">{t.nearTown(destination.town)}</p>
      )}

      <div className="mt-5 flex items-end justify-between gap-4">
        <div>
          <span className="text-[3.25rem] leading-none font-extralight tracking-tight text-moon tabular-nums">
            {reco.quality}
          </span>
          <span className="ml-1 text-sm text-muted">/100</span>
          <p className="mt-1.5 text-[0.62rem] tracking-[0.16em] text-muted uppercase">
            {t.conditions(reco.quality)}
          </p>
        </div>
        {reco.improvementRatio !== null && (
          <div className="pb-1 text-right">
            <p className="text-[0.95rem] leading-tight text-accent">
              {t.darker(formatRatio(reco.improvementRatio))}
            </p>
            <p className="text-[0.65rem] text-muted">{t.darkerSub}</p>
          </div>
        )}
      </div>

      <div className="mt-6 grid grid-cols-3 gap-3 border-t border-white/8 pt-5">
        <Module
          label={t.labelSky}
          value={skyLabel}
          detail={
            reco.light.mpsas > 0
              ? `${String(reco.light.mpsas).replace(".", ",")} mag/arcsec²`
              : undefined
          }
        />
        <Module
          label={t.labelWeather}
          value={t.cloudLabel(reco.weather.meanCloudCover)}
          detail={t.cloudDetail(reco.weather.meanCloudCover)}
        />
        <Module
          label={t.labelTrip}
          value={t.tripValue(reco.distanceKm, reco.drivingMinutes)}
          detail={`${reco.distanceKm} km`}
        />
      </div>

      <MoonAndWindow moon={moon} window={reco.window} t={t} />

      {destination.confidence === "area" && (
        <p className="mt-4 text-xs leading-relaxed text-muted/70">{t.areaHint}</p>
      )}

      <div className="mt-4 flex justify-end border-t border-white/8 pt-3">
        <a
          href={navigationUrl(destination, name)}
          className="pressable -mr-2 rounded-full px-4 py-2.5 text-base tracking-[0.04em] text-accent hover:text-accent/80"
        >
          {t.goThere} →
        </a>
      </div>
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

  return (
    <article className="w-full rounded-2xl border border-white/8 px-5 py-4 text-left">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[0.58rem] tracking-[0.18em] text-muted uppercase">
          {t.roleTitles[reco.role]}
        </p>
        <p className="shrink-0 text-lg font-light text-foreground tabular-nums">
          {reco.quality}
          <span className="ml-0.5 text-[0.65rem] text-muted">/100</span>
        </p>
      </div>
      <h4 className="mt-1 text-base leading-snug text-foreground">
        {name}
        {destination.confidence === "poi" && destination.town && (
          <span className="text-muted"> · {t.nearTown(destination.town)}</span>
        )}
      </h4>
      <p className="mt-1.5 text-[0.8rem] text-muted">
        {skyLabel}
        {reco.light.mpsas > 0 &&
          ` · ${String(reco.light.mpsas).replace(".", ",")} mag/arcsec²`}{" "}
        · {t.cloudLabel(reco.weather.meanCloudCover)} · {reco.distanceKm} km
        {reco.drivingMinutes !== null && ` · ≈ ${reco.drivingMinutes} min`}
      </p>
      {reco.improvementRatio !== null && (
        <p className="mt-1.5 text-[0.8rem] text-accent/90">
          {t.darker(String(reco.improvementRatio).replace(".", ","))}{" "}
          <span className="text-muted">{t.darkerSub}</span>
        </p>
      )}
      {note && (
        <p className="mt-2 text-xs leading-relaxed text-muted/70">{note}</p>
      )}
      <div className="mt-2 flex justify-end">
        <a
          href={navigationUrl(destination, name)}
          className="pressable -mr-2 rounded-full px-4 py-2.5 text-sm tracking-[0.04em] text-accent/90 hover:text-accent"
        >
          {t.goThere} →
        </a>
      </div>
    </article>
  );
}

function StayCard({ data, t }: { data: RecommendResponse; t: Strings }) {
  const { current, moon } = data;
  const skyLabel =
    current.skyRank >= 0 ? t.skyLabels[current.skyRank] : t.skyUnknown;

  return (
    <article className="w-full rounded-3xl border border-white/12 bg-surface/60 px-6 py-6 text-left">
      <p className="text-[0.62rem] tracking-[0.2em] text-accent/90 uppercase">
        {t.stayTitle}
      </p>

      <div className="mt-4">
        <span className="text-[3.25rem] leading-none font-extralight tracking-tight text-moon tabular-nums">
          {current.quality}
        </span>
        <span className="ml-1 text-sm text-muted">/100</span>
        <p className="mt-1.5 text-[0.62rem] tracking-[0.16em] text-muted uppercase">
          {t.conditions(current.quality)}
        </p>
      </div>

      <p className="mt-4 text-sm leading-relaxed text-muted">
        {current.quality >= 65 ? t.stayBodyExcellent : t.stayBodyLimited}
      </p>
      <p className="mt-3 text-xs leading-relaxed text-muted/70">
        {t.stayGuidance}
      </p>

      <div className="mt-6 grid grid-cols-2 gap-3 border-t border-white/8 pt-5">
        <Module
          label={t.labelSky}
          value={skyLabel}
          detail={
            current.light.mpsas > 0
              ? `${String(current.light.mpsas).replace(".", ",")} mag/arcsec²`
              : undefined
          }
        />
        <Module
          label={t.labelWeather}
          value={t.cloudLabel(current.weather.meanCloudCover)}
          detail={t.cloudDetail(current.weather.meanCloudCover)}
        />
      </div>

      <MoonAndWindow moon={moon} window={current.window} t={t} />
    </article>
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
  const others = stay ? recos : recos.slice(1);
  const currentSky =
    data.current.skyRank >= 0 ? t.skyLabels[data.current.skyRank] : t.skyUnknown;

  return (
    <div className="flex w-full max-w-md flex-col items-center gap-4 pb-10">
      {placeLabel && (
        <p className="text-reveal w-full px-2 text-center text-[0.65rem] tracking-[0.06em] text-muted/80">
          {t.analyzingPlace(placeLabel)}
        </p>
      )}

      {stay ? (
        <div className="text-reveal w-full [animation-delay:0.05s]">
          <StayCard data={data} t={t} />
        </div>
      ) : best ? (
        <div className="text-reveal w-full [animation-delay:0.05s]">
          <BestCard reco={best} moon={data.moon} t={t} />
        </div>
      ) : (
        <p className="text-reveal text-sm text-muted">{t.noRecommendation}</p>
      )}
      {others.map((reco, i) => (
        <div
          key={reco.role}
          className="text-reveal w-full"
          style={{ animationDelay: `${0.18 + i * 0.1}s` }}
        >
          <AltCard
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
        </div>
      ))}

      {data.shower && (
        <div
          className="text-reveal w-full"
          style={{ animationDelay: `${0.3 + others.length * 0.1}s` }}
        >
          <ShowerGuidanceCard shower={data.shower} t={t} />
        </div>
      )}

      {!stay && (
        <div className="text-reveal mt-1 w-full px-2 text-left [animation-delay:0.42s]">
          <p className="text-[0.58rem] tracking-[0.18em] text-muted/70 uppercase">
            {t.currentTitle}
          </p>
          <p className="mt-1 text-sm text-muted">
            {t.currentLine(
              data.current.quality,
              currentSky,
              data.current.weather.meanCloudCover
            )}
          </p>
        </div>
      )}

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
