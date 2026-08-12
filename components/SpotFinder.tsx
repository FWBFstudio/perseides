"use client";

import { useState } from "react";
import type { Destination, Recommendation, RecommendResponse } from "@/types";

type Phase =
  | { name: "idle" }
  | { name: "locating" }
  | { name: "analyzing" }
  | { name: "searching" }
  | { name: "done"; data: RecommendResponse }
  | { name: "denied" }
  | { name: "error"; message: string };

const ROLE_TITLES: Record<Recommendation["role"], string> = {
  best: "Ton meilleur spot ce soir",
  darkest: "Ciel le plus sombre",
  closest: "Option proche",
};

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
function navigationUrl(destination: Destination): string {
  const { lat, lon, name } = destination;
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  if (/iPad|iPhone|iPod/.test(ua)) {
    return `https://maps.apple.com/?daddr=${lat},${lon}&dirflg=d`;
  }
  if (/Android/.test(ua)) {
    return `geo:${lat},${lon}?q=${lat},${lon}(${encodeURIComponent(name)})`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
}

function cloudLabel(percent: number): string {
  if (percent <= 10) return "Ciel dégagé";
  if (percent <= 30) return "Peu nuageux";
  if (percent <= 60) return "Assez nuageux";
  return "Très nuageux";
}

export default function SpotFinder() {
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  const [city, setCity] = useState("");

  async function analyze(position: { lat: number; lon: number }) {
    setPhase({ name: "analyzing" });
    const timer = setTimeout(() => setPhase({ name: "searching" }), 2600);
    try {
      const res = await fetch("/api/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(position),
      });
      if (!res.ok) throw new Error(`API ${res.status}`);
      const data = (await res.json()) as RecommendResponse;
      setPhase({ name: "done", data });
    } catch {
      setPhase({
        name: "error",
        message: "L'analyse du ciel a échoué. Réessaie dans un instant.",
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async function findSpot() {
    const debug = debugPosition();
    if (debug) {
      await analyze(debug);
      return;
    }
    setPhase({ name: "locating" });
    try {
      const position = await locate();
      await analyze(position);
    } catch {
      setPhase({ name: "denied" });
    }
  }

  async function searchCity() {
    const name = city.trim();
    if (!name) return;
    setPhase({ name: "locating" });
    try {
      const res = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=5&language=fr`
      );
      const json = (await res.json()) as {
        results?: { latitude: number; longitude: number; country_code?: string }[];
      };
      const hit =
        json.results?.find((r) => r.country_code === "FR") ?? json.results?.[0];
      if (!hit) {
        setPhase({ name: "error", message: "Ville introuvable. Essaie une autre orthographe." });
        return;
      }
      await analyze({ lat: hit.latitude, lon: hit.longitude });
    } catch {
      setPhase({ name: "error", message: "Recherche de la ville impossible. Réessaie." });
    }
  }

  if (phase.name === "idle" || phase.name === "error") {
    return (
      <div className="flex flex-col items-center gap-6">
        <button
          onClick={findSpot}
          className="rounded-full border border-white/15 px-9 py-4 text-base tracking-[0.04em] text-foreground transition-colors duration-300 hover:border-white/30 active:scale-[0.98]"
        >
          Trouver mon spot
        </button>
        {phase.name === "error" && (
          <p className="max-w-[20rem] text-sm text-muted">{phase.message}</p>
        )}
      </div>
    );
  }

  if (
    phase.name === "locating" ||
    phase.name === "analyzing" ||
    phase.name === "searching"
  ) {
    const label =
      phase.name === "locating"
        ? "Localisation…"
        : phase.name === "analyzing"
          ? "Analyse du ciel…"
          : "Recherche des meilleures conditions…";
    return (
      <p className="animate-pulse text-base tracking-[0.06em] text-muted" role="status">
        {label}
      </p>
    );
  }

  if (phase.name === "denied") {
    return (
      <div className="flex w-full max-w-[20rem] flex-col items-center gap-4">
        <p className="text-sm leading-relaxed text-muted">
          Sans ta position, indique une ville pour analyser son ciel.
        </p>
        <form
          className="flex w-full gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            searchCity();
          }}
        >
          <input
            value={city}
            onChange={(event) => setCity(event.target.value)}
            placeholder="Ville"
            autoFocus
            className="min-w-0 flex-1 rounded-full border border-white/15 bg-transparent px-5 py-3 text-base text-foreground placeholder:text-muted/50 focus:border-white/30 focus:outline-none"
          />
          <button
            type="submit"
            className="shrink-0 rounded-full border border-white/15 px-5 py-3 text-sm text-foreground transition-colors hover:border-white/30"
          >
            OK
          </button>
        </form>
      </div>
    );
  }

  return <Results data={phase.data} onReset={() => setPhase({ name: "idle" })} />;
}

function GoButton({
  destination,
  prominent,
}: {
  destination: Destination;
  prominent?: boolean;
}) {
  return (
    <a
      href={navigationUrl(destination)}
      className={
        prominent
          ? "mt-4 block w-full rounded-full border border-white/25 bg-white/5 py-3.5 text-center text-base tracking-[0.04em] text-foreground transition-colors hover:border-white/40 active:scale-[0.99]"
          : "mt-3 block w-full rounded-full border border-white/12 py-2.5 text-center text-sm tracking-[0.04em] text-foreground/90 transition-colors hover:border-white/30"
      }
    >
      Y aller
    </a>
  );
}

function DetailRow({
  icon,
  main,
  detail,
}: {
  icon: string;
  main: string;
  detail?: string;
}) {
  return (
    <div className="flex items-baseline gap-3">
      <span aria-hidden className="w-5 shrink-0 text-sm">
        {icon}
      </span>
      <span className="text-[0.95rem] text-foreground">{main}</span>
      {detail && <span className="ml-auto text-xs text-muted">{detail}</span>}
    </div>
  );
}

function RecommendationCard({
  reco,
  prominent,
}: {
  reco: Recommendation;
  prominent?: boolean;
}) {
  const { destination } = reco;
  const showTown =
    destination.confidence === "poi" && destination.town ? destination.town : null;
  const distance =
    reco.drivingMinutes !== null
      ? `${reco.distanceKm} km · environ ${reco.drivingMinutes} min`
      : `${reco.distanceKm} km`;

  return (
    <article
      className={`w-full rounded-2xl border px-5 py-5 text-left ${
        prominent ? "border-white/20" : "border-white/8"
      }`}
    >
      <p className="text-[0.65rem] tracking-[0.16em] text-muted uppercase">
        {ROLE_TITLES[reco.role]}
      </p>
      <h3
        className={`mt-1.5 leading-snug font-light ${
          prominent ? "text-2xl text-moon" : "text-lg text-foreground"
        }`}
      >
        {destination.name}
        {showTown && (
          <span className="text-muted"> · près de {showTown}</span>
        )}
      </h3>
      <p className="mt-1 text-sm text-muted">
        {reco.conditions} ·{" "}
        <span className="text-foreground">{reco.score}/100</span>
      </p>

      <div className="mt-4 flex flex-col gap-2.5">
        <DetailRow
          icon="🌌"
          main={reco.sky.label}
          detail={
            reco.light.mpsas > 0
              ? `${String(reco.light.mpsas).replace(".", ",")} mag/arcsec²`
              : undefined
          }
        />
        <DetailRow
          icon="☁️"
          main={cloudLabel(reco.weather.meanCloudCover)}
          detail={`${reco.weather.meanCloudCover} % de nuages`}
        />
        <DetailRow icon="🚗" main={distance} />
      </div>

      {prominent && reco.improvement && (
        <p className="mt-3 text-sm leading-relaxed text-moon/90">
          {reco.improvement}
        </p>
      )}
      {!prominent && (
        <p className="mt-3 text-xs leading-relaxed text-muted">{reco.reason}</p>
      )}
      {destination.confidence === "area" && (
        <p className="mt-2 text-xs leading-relaxed text-muted/70">
          Zone estimée : repère un bord de route ou un chemin dégagé une fois sur
          place.
        </p>
      )}

      <GoButton destination={destination} prominent={prominent} />
    </article>
  );
}

function Results({
  data,
  onReset,
}: {
  data: RecommendResponse;
  onReset: () => void;
}) {
  const [best, ...others] = data.recommendations ?? [];
  return (
    <div className="flex w-full max-w-md flex-col items-center gap-4 pb-10">
      {best ? (
        <RecommendationCard reco={best} prominent />
      ) : (
        <p className="text-sm text-muted">
          Aucune amélioration nette trouvée autour de toi ce soir.
        </p>
      )}
      {others.map((reco) => (
        <RecommendationCard key={reco.role} reco={reco} />
      ))}

      <div className="w-full rounded-2xl border border-white/8 px-5 py-4 text-left">
        <p className="text-[0.65rem] tracking-[0.16em] text-muted uppercase">
          Ta position actuelle
        </p>
        <p className="mt-1.5 text-sm text-muted">
          {data.current.conditions} ·{" "}
          <span className="text-foreground">{data.current.score}/100</span> ·{" "}
          {data.current.sky.label.toLowerCase()} ·{" "}
          {data.current.weather.meanCloudCover} % de nuages
        </p>
      </div>

      <p className="max-w-[22rem] text-center text-[0.65rem] leading-relaxed text-muted/50">
        {data.analyzedCount} points analysés · {data.sources.weather} ·{" "}
        {data.sources.lightPollution} · {data.sources.places}
      </p>
      <button
        onClick={onReset}
        className="mt-1 text-sm tracking-[0.06em] text-muted underline-offset-4 transition-colors hover:text-foreground"
      >
        Recommencer
      </button>
    </div>
  );
}
