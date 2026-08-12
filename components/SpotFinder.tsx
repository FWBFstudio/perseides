"use client";

import { useState } from "react";
import type { RecommendResponse, SpotResult } from "@/types";

type Phase =
  | { name: "idle" }
  | { name: "locating" }
  | { name: "analyzing" }
  | { name: "searching" }
  | { name: "done"; data: RecommendResponse }
  | { name: "denied" }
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

export default function SpotFinder() {
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  const [city, setCity] = useState("");

  async function analyze(position: { lat: number; lon: number }) {
    setPhase({ name: "analyzing" });
    const timer = setTimeout(() => setPhase({ name: "searching" }), 2500);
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

function SpotCard({
  spot,
  title,
  highlight,
}: {
  spot: SpotResult;
  title: string;
  highlight?: boolean;
}) {
  return (
    <article
      className={`w-full rounded-2xl border px-5 py-4 text-left ${
        highlight ? "border-white/20" : "border-white/8"
      }`}
    >
      <header className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm tracking-[0.12em] text-muted uppercase">{title}</h3>
        <span
          className={`text-2xl font-light ${highlight ? "text-moon" : "text-foreground"}`}
        >
          {spot.scoring.score}
          <span className="ml-1 text-xs text-muted">/100</span>
        </span>
      </header>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm text-muted">
        {spot.distanceKm > 0 && (
          <>
            <dt>Distance</dt>
            <dd className="text-right text-foreground">
              {spot.distanceKm} km {spot.bearing ?? ""}
            </dd>
          </>
        )}
        <dt>Nuages cette nuit</dt>
        <dd className="text-right text-foreground">{spot.weather.meanCloudCover} %</dd>
        <dt>Ciel</dt>
        <dd className="text-right text-foreground">{spot.lightCategory}</dd>
        {spot.light.mpsas > 0 && (
          <>
            <dt>Luminosité</dt>
            <dd className="text-right text-foreground">
              {spot.light.mpsas} mag/arcsec²
            </dd>
          </>
        )}
      </dl>
      <p className="mt-3 font-mono text-[0.65rem] text-muted/50">
        {spot.lat}, {spot.lon}
      </p>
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
  const [bestSpot, ...alternatives] = data.best;
  return (
    <div className="flex w-full max-w-md flex-col items-center gap-4 pb-10">
      <SpotCard spot={bestSpot} title="Ton meilleur secteur" highlight />
      {alternatives.map((spot, index) => (
        <SpotCard key={index} spot={spot} title={`Alternative ${index + 1}`} />
      ))}
      <SpotCard spot={data.current} title="Ta position actuelle" />
      <p className="max-w-[22rem] text-center text-[0.65rem] leading-relaxed text-muted/50">
        {data.analyzedCount} points analysés · Météo : {data.sources.weather} ·{" "}
        {data.sources.lightPollution}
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
