"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import WishGlobe from "@/components/wishes/WishGlobe";
import SoundControl from "@/components/wishes/SoundControl";
import Footer from "@/components/Footer";
import { ownWishIds } from "@/components/wishes/WishComposer";
import { STRINGS, type Lang } from "@/lib/i18n";

/**
 * Le ciel des vœux — chorégraphie contemplative :
 *   dérive → la destination approche → le spot cyan émerge et pulse →
 *   le vœu apparaît (typographie flottante, sans boîte ni ligne) →
 *   présence → dissolution du texte → extinction du spot → silence → dérive.
 *
 * Composition retenue : le texte vit dans une zone stable AU-DESSUS du globe
 * (le spot, centré sur la face visible, respire juste en dessous). Lien
 * message → spot : aucun trait — la pulsation, la position et le timing
 * suffisent ; une ligne tirerait vers le dashboard géopolitique.
 *
 * Les vœux d'une même région n'imposent pas de réorientation (< 25° d'écart).
 * Les vœux de la session de l'utilisateur sont exclus du flux (LET IT GO).
 */

interface SkyWish {
  id: string;
  text: string;
  firstName: string | null;
  city: string | null;
  countryCode: string | null;
  lat: number | null;
  lon: number | null;
  /** Traduction dans la langue d'interface, absente si le vœu y est déjà. */
  translation: string | null;
}

type ShowPhase = "hidden" | "emerging" | "present" | "dissolving";

const NEARBY_ANGLE_DEG = 25;

/**
 * Vérification géographique : ?wishDebug=casablanca force un vœu unique à une
 * position connue, pour contrôler que le spot tombe bien sur le bon continent.
 * Repères de test uniquement, jamais stockés.
 */
const DEBUG_PLACES: Record<string, { city: string; cc: string; lat: number; lon: number }> = {
  casablanca: { city: "Casablanca", cc: "MA", lat: 33.57, lon: -7.59 },
  paris: { city: "Paris", cc: "FR", lat: 48.86, lon: 2.35 },
  newyork: { city: "New York", cc: "US", lat: 40.71, lon: -74.01 },
  tokyo: { city: "Tokyo", cc: "JP", lat: 35.68, lon: 139.69 },
  sydney: { city: "Sydney", cc: "AU", lat: -33.87, lon: 151.21 },
  jakarta: { city: "Jakarta", cc: "ID", lat: -6.21, lon: 106.85 },
};

function debugWishes(autorise: boolean): SkyWish[] | null {
  if (!autorise) return null;
  if (typeof window === "undefined") return null;
  const key = new URLSearchParams(window.location.search).get("wishDebug");
  if (!key) return null;
  const places = key === "all" ? Object.keys(DEBUG_PLACES) : [key.toLowerCase()];
  const list = places
    .map((name) => DEBUG_PLACES[name])
    .filter(Boolean)
    .map((place, i) => ({
      id: `debug-${i}`,
      text: `${place.city} test marker`,
      firstName: "Debug",
      city: place.city,
      countryCode: place.cc,
      lat: place.lat,
      lon: place.lon,
      translation: null,
    }));
  return list.length > 0 ? list : null;
}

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

export default function WishingSky({
  lang,
  debugSurfaces = false,
}: {
  lang: Lang;
  /** Les aides au développement sont autorisées hors production. */
  debugSurfaces?: boolean;
}) {
  const t = STRINGS[lang];
  const [wishes, setWishes] = useState<SkyWish[] | null>(null);
  const [centroids, setCentroids] = useState<Record<string, [number, number]>>({});
  const [current, setCurrent] = useState<SkyWish | null>(null);
  const [phase, setPhase] = useState<ShowPhase>("hidden");
  const [target, setTarget] = useState<{ lat: number; lon: number } | null>(null);
  const [spot, setSpot] = useState<{ lat: number; lon: number } | null>(null);
  const [connector, setConnector] = useState(false);
  const [reducedMotion] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  useEffect(() => {
    const forced = debugWishes(debugSurfaces);
    if (forced) {
      fetch("/globe/country-centroids.json")
        .then((r) => r.json())
        .then((cents) => {
          setCentroids(cents as Record<string, [number, number]>);
          setWishes(forced);
        })
        .catch(() => setWishes(forced));
      return;
    }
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
  }, [debugSurfaces]);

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

      // Position : ville quantifiée si fournie, sinon centroïde du pays.
      const centroid = wish.countryCode ? centroids[wish.countryCode] : undefined;
      const destination =
        wish.lat !== null && wish.lon !== null
          ? { lat: wish.lat, lon: wish.lon }
          : centroid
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
      } else {
        // Origine inconnue : le globe reprend sa dérive libre. Le laisser sur
        // la position précédente associerait visuellement ce vœu à une région
        // qui n'est pas la sienne.
        setTarget(null);
        lastTarget = null;
      }

      setCurrent(wish);
      setPhase("hidden");

      // Chorégraphie : spot → premier souffle → connecteur → card.
      if (destination) {
        later(() => setSpot(destination), Math.max(400, orientDelay * 0.65));
        later(() => setConnector(true), orientDelay + 500);
      }
      const textDelay = orientDelay + (destination ? 1100 : 0);

      later(() => {
        setPhase("emerging");
        later(() => setPhase("present"), 1500);
        const presence = 5200 + Math.min(2600, wish.text.length * 26);
        later(() => setPhase("dissolving"), 1500 + presence);
        later(() => {
          setPhase("hidden");
          setConnector(false);
          later(() => setSpot(null), 600);
          later(() => play(), 2100 + Math.random() * 1600);
        }, 1500 + presence + 1700);
      }, textDelay);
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

  const place = current
    ? [current.city, countryName(current.countryCode)].filter(Boolean).join(" · ")
    : null;

  return (
    <main
      className="relative flex min-h-dvh flex-col overflow-hidden"
      data-spot={spot ? `${spot.lat},${spot.lon}` : "none"}
      data-target={target ? `${target.lat},${target.lon}` : "none"}
      data-wish={current ? `${current.city ?? ""}/${current.countryCode ?? ""}` : "none"}
      data-phase={phase}
    >
      <Link
        href="/"
        className="absolute top-[max(1.25rem,env(safe-area-inset-top))] left-6 z-20 text-[0.8rem] tracking-[0.08em] text-muted transition-colors hover:text-foreground"
      >
        ← Perseides
      </Link>

      {/* Zone de composition stable : le vœu flotte au-dessus du globe. */}
      <div className="flex min-h-[34dvh] flex-col items-center justify-end px-8 pt-[max(4rem,env(safe-area-inset-top)+2.5rem)] pb-3 text-center">
        {/* ⚠️ TROIS ÉTATS, ET NON DEUX. « En attente » et « aucun vœu » étaient
            confondus : un ciel vide affichait donc son message d'attente pour
            toujours, ce qui s'est vu en production le 24 août 2026 quand la
            base est devenue injoignable. Une page qui charge doit finir par
            dire ce qu'elle a trouvé, même quand elle n'a rien trouvé. */}
        {wishes === null ? (
          <p className="status-message text-sm tracking-[0.08em] text-muted/70">
            {t.skyListening}
          </p>
        ) : wishes.length === 0 ? (
          <p className="status-message text-sm tracking-[0.08em] text-muted/70">
            {t.skyEmpty}
          </p>
        ) : (
          current && (
            <div className={phaseClass}>
              {/* Wish card — annotation astronomique : surface pétrole
                  translucide, liseré cyan à peine perceptible, halo modéré. */}
              <article
                className="mx-auto max-w-[21rem] rounded-3xl bg-[#0b1522]/90 px-6 py-5 ring-1 ring-accent/20 [box-shadow:0_0_60px_rgba(127,214,226,0.09)]"
                aria-live="polite"
              >
                {current.firstName && (
                  <p className="text-[0.68rem] tracking-[0.24em] text-accent/80 uppercase">
                    {current.firstName}
                  </p>
                )}
                {place && (
                  <p className="mt-1.5 text-[0.6rem] tracking-[0.2em] text-muted/70 uppercase">
                    {place}
                  </p>
                )}
                {/* Interligne resserré à 1,38 au lieu de 1,625 : sur un vœu
                    d'une ligne il ne change rien, la carte respire toujours par
                    son padding. Sur un vœu long il rend au bloc une trentaine de
                    pixels, ce qui éloigne la carte du globe sans rien réduire.
                    Reste assez généreux pour l'arabe et la devanagari, dont les
                    signes débordent au-dessus et en dessous de la ligne. */}
                <p
                  dir="auto"
                  className="mx-auto mt-4 max-w-[24rem] text-[1.25rem] leading-[1.38] font-light text-moon"
                >
                  {current.text}
                </p>
                {/* La traduction reste au second plan : plus petite, en muted,
                    précédée d'un court filet qui la sépare sans la nommer. Le
                    vœu original garde sa langue et sa direction d'écriture ;
                    la traduction est toujours de gauche à droite. */}
                {current.translation && (
                  <p
                    dir="ltr"
                    lang={lang}
                    className="mx-auto mt-4 max-w-[22rem] border-t border-white/10 pt-3 text-[0.85rem] leading-[1.5] text-muted"
                  >
                    {current.translation}
                  </p>
                )}
              </article>
            </div>
          )
        )}
      </div>

      <div className="relative min-h-0 w-full flex-1">
        <WishGlobe
          target={target}
          spot={spot}
          connector={connector}
          reducedMotion={reducedMotion}
        />
      </div>

      <div className="absolute top-[max(1.1rem,env(safe-area-inset-top))] right-5 z-20 flex flex-col items-end">
        <SoundControl lang={lang} />
      </div>
      {/* Base sombre sous le footer : lisibilité garantie quand le globe
          remonte sur les écrans courts, sans bloc visible. */}
      <div className="absolute right-0 bottom-0 left-0 z-20 bg-gradient-to-t from-[#04090f] via-[#04090f]/85 to-transparent pt-8 pb-[max(0.6rem,env(safe-area-inset-bottom))]">
        <Footer lang={lang} />
      </div>
    </main>
  );
}
