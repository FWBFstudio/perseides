"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import WishGlobe from "@/components/wishes/WishGlobe";
import { ownWishIds } from "@/components/wishes/WishComposer";
import { STRINGS, type Lang } from "@/lib/i18n";

/**
 * Le ciel des vœux — orchestration contemplative :
 *   obscurité → orientation lente du globe → émergence du vœu → présence
 *   → dissolution → respiration → vœu suivant.
 * Les vœux d'une même région n'imposent pas de réorientation (< 25° d'écart
 * angulaire : le globe reste où il est). Les vœux de la session de
 * l'utilisateur sont exclus du flux (LET IT GO).
 */

interface SkyWish {
  id: string;
  text: string;
  countryCode: string | null;
}

type ShowPhase = "hidden" | "emerging" | "present" | "dissolving";

const NEARBY_ANGLE_DEG = 25;

function angularDistance(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number }
): number {
  const toRad = Math.PI / 180;
  const d =
    Math.sin(a.lat * toRad) * Math.sin(b.lat * toRad) +
    Math.cos(a.lat * toRad) *
      Math.cos(b.lat * toRad) *
      Math.cos((a.lon - b.lon) * toRad);
  return Math.acos(Math.max(-1, Math.min(1, d))) / toRad;
}

export default function WishingSky({ lang }: { lang: Lang }) {
  const t = STRINGS[lang];
  const [wishes, setWishes] = useState<SkyWish[] | null>(null);
  const [centroids, setCentroids] = useState<Record<string, [number, number]>>({});
  const [current, setCurrent] = useState<SkyWish | null>(null);
  const [phase, setPhase] = useState<ShowPhase>("hidden");
  const [target, setTarget] = useState<{ lat: number; lon: number } | null>(null);
  const [reducedMotion] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  useEffect(() => {
    const exclude = ownWishIds().join(",");
    Promise.all([
      fetch(`/api/wishes${exclude ? `?exclude=${exclude}` : ""}`)
        .then((r) => r.json())
        .catch(() => ({ wishes: [] })),
      fetch("/globe/country-centroids.json")
        .then((r) => r.json())
        .catch(() => ({})),
    ]).then(([feed, cents]) => {
      setWishes((feed as { wishes: SkyWish[] }).wishes ?? []);
      setCentroids(cents as Record<string, [number, number]>);
    });
  }, []);

  // Boucle contemplative : tout est piloté par des timers, nettoyés au démontage.
  useEffect(() => {
    if (!wishes || wishes.length === 0) return;
    let disposed = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (fn: () => void, ms: number) => {
      if (!disposed) timers.push(setTimeout(fn, ms));
    };
    let index = 0;
    let lastTarget: { lat: number; lon: number } | null = null;

    const play = () => {
      const wish = wishes[index % wishes.length];
      index++;

      const centroid = wish.countryCode ? centroids[wish.countryCode] : undefined;
      const destination = centroid
        ? { lat: centroid[0], lon: centroid[1] }
        : null;

      // Regroupement spatial : pas de réorientation pour un vœu voisin.
      const isNearby =
        destination &&
        lastTarget &&
        angularDistance(destination, lastTarget) < NEARBY_ANGLE_DEG;
      const orientDelay =
        !destination || isNearby ? 900 : reducedMotion ? 1200 : 3200;

      if (destination) {
        setTarget(destination);
        lastTarget = destination;
      }

      setCurrent(wish);
      setPhase("hidden");

      later(() => {
        setPhase("emerging");
        later(() => setPhase("present"), 1500);
        const presence = 5200 + Math.min(2600, wish.text.length * 26);
        later(() => setPhase("dissolving"), 1500 + presence);
        later(() => {
          setPhase("hidden");
          later(play, 1600 + Math.random() * 1600);
        }, 1500 + presence + 1700);
      }, orientDelay);
    };

    later(play, 1800);
    return () => {
      disposed = true;
      timers.forEach(clearTimeout);
    };
  }, [wishes, centroids, reducedMotion]);

  const countryName = (code: string | null): string | null => {
    if (!code) return null;
    try {
      return new Intl.DisplayNames([lang], { type: "region" }).of(code) ?? null;
    } catch {
      return null;
    }
  };

  const phaseClass =
    phase === "emerging"
      ? "wish-emerge"
      : phase === "present"
        ? "wish-present"
        : phase === "dissolving"
          ? "wish-dissolve-slow"
          : "opacity-0";

  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden">
      <Link
        href="/"
        className="absolute top-[max(1.25rem,env(safe-area-inset-top))] left-6 z-20 text-[0.8rem] tracking-[0.08em] text-muted transition-colors hover:text-foreground"
      >
        ← Perseides
      </Link>

      <div className="h-[52dvh] w-full pt-[max(3rem,env(safe-area-inset-top))]">
        <WishGlobe target={target} reducedMotion={reducedMotion} />
      </div>

      <div className="flex flex-1 flex-col items-center justify-start px-8 pb-[max(2.5rem,env(safe-area-inset-bottom))] text-center">
        {wishes === null || wishes.length === 0 ? (
          <p className="status-message mt-8 text-sm tracking-[0.08em] text-muted/70">
            {t.skyListening}
          </p>
        ) : (
          current && (
            <div className={phaseClass}>
              {countryName(current.countryCode) && (
                <p className="text-[0.62rem] tracking-[0.22em] text-accent/70 uppercase">
                  {countryName(current.countryCode)}
                </p>
              )}
              <p
                dir="auto"
                className="mx-auto mt-4 max-w-[24rem] text-[1.25rem] leading-relaxed font-light text-moon"
              >
                {current.text}
              </p>
            </div>
          )
        )}
      </div>
    </main>
  );
}
