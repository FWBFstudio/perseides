"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import CardSky, { type SkyPoint } from "@/components/invitation/CardSky";

/**
 * LA CARTE. Un objet qu'on tient, pas un panneau qu'on lit.
 *
 * Trois comportements, et rien d'autre : elle suit la main, elle revient à son
 * axe, elle se retourne. L'amplitude reste faible et volontairement en deçà de
 * ce que le procédé permet : on ne joue pas avec une carte à collectionner, on
 * tient un morceau de ciel.
 */

export interface InvitationData {
  /** Ce qui est proposé. Toujours présent. */
  title: string;
  subtitle: string;
  /** Lieu du rendez-vous. `null` quand l'analyse n'en nomme aucun. */
  placeLabel: string | null;
  /** Précision du lieu, seulement si l'analyse la donne. */
  placeAside: string | null;
  /** Créneau, heures locales du lieu. */
  windowStart: string;
  windowEnd: string;
  /** Événement et nuit concernée, dérivés des données, jamais écrits en dur. */
  eventName: string;
  eventNight: string;
  /** Point mis en avant sur le fragment de ciel. */
  point: SkyPoint;
}

export interface CardStrings {
  kicker: string;
  place: string;
  moment: string;
  event: string;
  flipHint: string;
  signature: string;
  faceFront: string;
  faceBack: string;
}

/** Amplitude du tilt, en degrés. Au-delà, l'objet devient un jouet. */
const TILT_MAX = 7.5;
/** Convergence par seconde, comme le globe : jamais un pas fixe par image. */
const EASE_PER_SECOND = 9;

/** L'inclinaison ne dépasse jamais l'amplitude choisie, même en bord d'écran. */
const clamp = (v: number) => Math.max(-TILT_MAX, Math.min(TILT_MAX, v));

export default function InvitationCard({
  data,
  t,
  reducedMotion,
}: {
  data: InvitationData;
  t: CardStrings;
  reducedMotion: boolean;
}) {
  const card = useRef<HTMLDivElement>(null);
  const [flipped, setFlipped] = useState(false);
  const [hintSeen, setHintSeen] = useState(false);

  // Cible visée par le pointeur et valeur affichée : l'écart entre les deux
  // est ce qui donne à la carte son poids.
  const cible = useRef({ x: 0, y: 0 });
  const courant = useRef({ x: 0, y: 0 });
  const frame = useRef(0);

  /**
   * Le pointeur est suivi sur la fenêtre, pas sur la carte.
   *
   * `pointerleave` sur l'élément laissait un angle mort : un pointeur sorti
   * vite, ou récupéré par un élément voisin, ne déclenchait rien et la carte
   * restait inclinée. Suivre la fenêtre supprime le cas limite et donne au
   * passage un comportement plus juste : l'objet réagit à l'approche, et
   * l'inclinaison s'efface à mesure qu'on s'en éloigne.
   */
  useEffect(() => {
    if (reducedMotion) return;

    const bouger = (e: PointerEvent) => {
      const el = card.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const nx = (e.clientX - (r.left + r.width / 2)) / r.width;
      const ny = (e.clientY - (r.top + r.height / 2)) / r.height;
      // Au-delà d'une carte de distance, l'objet est au repos.
      const portee = Math.max(Math.abs(nx), Math.abs(ny));
      const attenuation = Math.max(0, 1 - Math.max(0, portee - 0.5) / 0.6);
      cible.current = {
        x: clamp(-ny * 2 * TILT_MAX * attenuation),
        y: clamp(nx * 2 * TILT_MAX * attenuation),
      };
      el.style.setProperty("--sheen-strength", attenuation > 0.05 ? "1" : "0");
      if (attenuation > 0.05) el.dataset.guided = "true";
      else delete el.dataset.guided;
    };

    const relacher = () => {
      cible.current = { x: 0, y: 0 };
      const el = card.current;
      if (el) {
        delete el.dataset.guided;
        el.style.setProperty("--sheen-strength", "0");
      }
    };

    window.addEventListener("pointermove", bouger, { passive: true });
    // Au doigt, le mouvement s'arrête avec le contact : rien ne signalerait
    // autrement que la main a quitté l'objet.
    window.addEventListener("pointerup", relacher);
    window.addEventListener("pointercancel", relacher);
    document.addEventListener("pointerleave", relacher);

    let dernier = performance.now();

    const boucle = (maintenant: number) => {
      const dt = Math.min((maintenant - dernier) / 1000, 0.05);
      dernier = maintenant;
      const k = 1 - Math.exp(-EASE_PER_SECOND * dt);
      courant.current.x += (cible.current.x - courant.current.x) * k;
      courant.current.y += (cible.current.y - courant.current.y) * k;

      const el = card.current;
      if (el) {
        el.style.setProperty("--tilt-x", `${courant.current.x.toFixed(2)}deg`);
        el.style.setProperty("--tilt-y", `${courant.current.y.toFixed(2)}deg`);
        // La lumière naît de l'inclinaison, elle ne suit pas le curseur : une
        // tache qui colle au doigt se lit comme un effet, pas comme une surface.
        el.style.setProperty("--sheen-x", `${(-courant.current.y * 3.4).toFixed(1)}%`);
        el.style.setProperty("--sheen-y", `${(courant.current.x * 3.4).toFixed(1)}%`);
      }
      frame.current = requestAnimationFrame(boucle);
    };

    frame.current = requestAnimationFrame(boucle);
    return () => {
      cancelAnimationFrame(frame.current);
      window.removeEventListener("pointermove", bouger);
      window.removeEventListener("pointerup", relacher);
      window.removeEventListener("pointercancel", relacher);
      document.removeEventListener("pointerleave", relacher);
    };
  }, [reducedMotion]);

  const retourner = useCallback(() => {
    setHintSeen(true);
    setFlipped((v) => !v);
  }, []);

  return (
    <div className="inv-stage">
      <div
        ref={card}
        className="inv-card"
        style={{ ["--flip" as string]: flipped ? "180deg" : "0deg" }}
        onClick={retourner}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            retourner();
          }
        }}
        role="button"
        tabIndex={0}
        aria-pressed={flipped}
        aria-label={flipped ? t.faceBack : t.faceFront}
      >
        {/* Une seule face est lisible à la fois : `inert` retire l'autre de
            l'ordre de lecture et du parcours clavier, sans quoi un lecteur
            d'écran énoncerait le recto et le verso à la suite. */}
        <div className="inv-face" inert={flipped}>
          <span className="inv-sheen" aria-hidden />
          <p className="text-[0.62rem] tracking-[0.32em] text-accent/70 uppercase">
            {t.kicker}
          </p>
          <p className="mt-2 text-[1.42rem] leading-[1.2] font-light text-moon">
            {data.subtitle}
          </p>
          <CardSky point={data.point} />
          <p
            className="inv-hint absolute inset-x-0 bottom-4 text-center text-[0.6rem] tracking-[0.18em] text-muted uppercase"
            data-seen={hintSeen || undefined}
            aria-hidden
          >
            {t.flipHint}
          </p>
        </div>

        <div className="inv-face inv-face--back" inert={!flipped}>
          <span className="inv-sheen" aria-hidden />
          <p className="text-[0.62rem] tracking-[0.32em] text-accent/70 uppercase">
            {t.kicker}
          </p>
          <p className="mt-1.5 text-[1.06rem] leading-snug font-light text-moon">
            {data.subtitle}
          </p>

          <dl className="mt-6 flex flex-col gap-4 text-left">
            {/* Le lieu ne s'affiche que si l'analyse en nomme un : en « reste
                ici », il n'y en a aucun, et en zone estimée le moteur refuse
                déjà de le baptiser. */}
            {data.placeLabel && (
              <div>
                <dt className="text-[0.56rem] tracking-[0.22em] text-muted/70 uppercase">
                  {t.place}
                </dt>
                <dd className="mt-1 text-[0.92rem] leading-snug text-moon">
                  {data.placeLabel}
                  {data.placeAside && (
                    <span className="block text-[0.76rem] text-muted">
                      {data.placeAside}
                    </span>
                  )}
                </dd>
              </div>
            )}

            <div>
              <dt className="text-[0.56rem] tracking-[0.22em] text-muted/70 uppercase">
                {t.moment}
              </dt>
              <dd className="mt-1 text-[0.92rem] text-moon tabular-nums">
                {data.windowStart} <span className="text-muted">→</span>{" "}
                {data.windowEnd}
              </dd>
            </div>

            <div>
              <dt className="text-[0.56rem] tracking-[0.22em] text-muted/70 uppercase">
                {t.event}
              </dt>
              <dd className="mt-1 text-[0.92rem] text-moon">
                {data.eventName}
                <span className="block text-[0.76rem] text-muted">
                  {data.eventNight}
                </span>
              </dd>
            </div>
          </dl>

          <p className="mt-auto pt-4 text-[0.58rem] tracking-[0.18em] text-muted/60">
            {t.signature}
          </p>
        </div>
      </div>
    </div>
  );
}
