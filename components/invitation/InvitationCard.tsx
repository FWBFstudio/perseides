"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import CardSky, { type SkyPoint } from "@/components/invitation/CardSky";
import type { Flux } from "@/components/invitation/Hyperspace";
import { hapticFlip } from "@/lib/invitation/haptics";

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
  /** La phrase qui dit pourquoi on sort, et non ce qu'on va mesurer. */
  poetic: string;
  place: string;
  moment: string;
  event: string;
  flipHint: string;
  signature: string;
  faceFront: string;
  faceBack: string;
}

/** Amplitude du tilt, en degrés. Au-delà, l'objet devient un jouet. */
const TILT_MAX = 12;
/**
 * RESSORT. Une convergence exponentielle rejoint sa cible sans jamais la
 * dépasser : la carte suivait la main, mais ne pesait rien. Un ressort amorti
 * dépasse légèrement puis revient, et c'est ce dépassement qu'on lit comme une
 * masse. La raideur donne la nervosité, l'amortissement le nombre
 * d'oscillations : en dessous de 1, le mouvement rebondit avant de se poser.
 */
const RAIDEUR = 150;
const AMORTISSEMENT = 13;

/** L'inclinaison ne dépasse jamais l'amplitude choisie, même en bord d'écran. */
const clamp = (v: number) => Math.max(-TILT_MAX, Math.min(TILT_MAX, v));

/**
 * VIBRATION DE VOL. Ce qu'on tient est dans le flux, pas à côté.
 *
 * L'amplitude suit la vitesse du fond, jamais une horloge propre : c'est ce
 * qui fait croire à une cause commune plutôt qu'à deux effets superposés. Elle
 * reste imperceptible en croisière et ne s'ouvre qu'à la poussée, la montée
 * étant quadratique.
 *
 * Quatre fréquences premières entre elles se recouvrent sans boucler à l'oeil ;
 * une seule sinusoïde donnerait un balancement de métronome, pas une
 * trépidation.
 */
const VIBRATION_MAX_DEG = 1.3;
const VIBRATION_MAX_PX = 3.2;

export default function InvitationCard({
  data,
  t,
  reducedMotion,
  flux,
}: {
  data: InvitationData;
  t: CardStrings;
  reducedMotion: boolean;
  flux?: { current: Flux };
}) {
  const card = useRef<HTMLDivElement>(null);
  const [flipped, setFlipped] = useState(false);
  const [hintSeen, setHintSeen] = useState(false);

  // Cible visée par le pointeur et valeur affichée : l'écart entre les deux
  // est ce qui donne à la carte son poids.
  const cible = useRef({ x: 0, y: 0 });
  const courant = useRef({ x: 0, y: 0 });
  const vitesse = useRef({ x: 0, y: 0 });
  const horloge = useRef(0);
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
      const dt = Math.min((maintenant - dernier) / 1000, 0.032);
      dernier = maintenant;

      // Accélération vers la cible, freinée par la vitesse acquise.
      for (const axe of ["x", "y"] as const) {
        const ecart = cible.current[axe] - courant.current[axe];
        vitesse.current[axe] +=
          (ecart * RAIDEUR - vitesse.current[axe] * AMORTISSEMENT) * dt;
        courant.current[axe] += vitesse.current[axe] * dt;
      }

      const el = card.current;
      if (el) {
        const { x, y } = courant.current;

        // La trépidation s'ajoute à l'inclinaison sans la remplacer : la main
        // garde la main, le vol ne fait que traverser l'objet.
        horloge.current += dt;
        const v = flux?.current.vitesse ?? 0;
        /**
         * Montée linéaire, et non quadratique. Élevée au carré, la trépidation
         * ne valait plus que deux centièmes de pixel en croisière : elle
         * n'existait qu'à la poussée. Elle doit se sentir dès qu'on est en vol,
         * discrètement, et s'ouvrir ensuite.
         */
        const secoue = Math.max(0, Math.min(1, (v - 0.9) / 7.5));
        const hh = horloge.current;
        const bruitX = Math.sin(hh * 57.3) * 0.62 + Math.sin(hh * 91.7) * 0.28;
        const bruitY = Math.cos(hh * 63.1) * 0.56 + Math.cos(hh * 108.3) * 0.24;

        el.style.setProperty(
          "--tilt-x",
          `${(x + bruitX * secoue * VIBRATION_MAX_DEG).toFixed(2)}deg`
        );
        el.style.setProperty(
          "--tilt-y",
          `${(y + bruitY * secoue * VIBRATION_MAX_DEG).toFixed(2)}deg`
        );
        el.style.setProperty("--shake-x", `${(bruitY * secoue * VIBRATION_MAX_PX).toFixed(2)}px`);
        el.style.setProperty("--shake-y", `${(bruitX * secoue * VIBRATION_MAX_PX).toFixed(2)}px`);
        // La lumière naît de l'inclinaison, elle ne suit pas le curseur : une
        // tache qui colle au doigt se lit comme un effet, pas comme une surface.
        el.style.setProperty("--sheen-x", `${(-y * 3.6).toFixed(1)}%`);
        el.style.setProperty("--sheen-y", `${(x * 3.6).toFixed(1)}%`);
        // La bande de reflet balaie la surface dans le sens de l'inclinaison,
        // et sa force suit l'amplitude : à plat, la carte est mate.
        const amplitude = Math.min(1, Math.hypot(x, y) / TILT_MAX);
        el.style.setProperty("--gloss-angle", `${(105 + y * 3.2).toFixed(1)}deg`);
        el.style.setProperty("--gloss-shift", `${(y * 3.4).toFixed(1)}%`);
        el.style.setProperty("--gloss-strength", amplitude.toFixed(3));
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
  }, [reducedMotion, flux]);

  const retourner = useCallback(() => {
    if (!reducedMotion) hapticFlip();
    setHintSeen(true);
    setFlipped((v) => !v);
  }, [reducedMotion]);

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
          <span className="inv-gloss" aria-hidden />
          {/* « Rendez-vous » et la suite ne font qu'une phrase : elles se
              tiennent serrées, sinon on lit une étiquette puis un titre. */}
          <p className="text-[0.62rem] tracking-[0.32em] text-accent/70 uppercase">
            {t.kicker}
          </p>
          <p className="mt-0.5 text-[1.42rem] leading-[1.12] font-light text-moon">
            {data.subtitle}
          </p>
          {/* Prolongement du titre, pas une note de bas de page. L'italique a
              été retiré : c'était la seule occurrence dans tout Perseides, et
              elle introduisait une voix qui n'est pas celle du produit. La
              punchline reprend la graisse du titre pour lui appartenir, et
              s'en distingue par la taille et la valeur. */}
          <p className="mt-2.5 max-w-[15rem] text-[0.9rem] leading-[1.45] font-light text-moon/70">
            {t.poetic}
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
          <span className="inv-gloss" aria-hidden />
          {/* L'en-tête du recto ne se répète pas ici : on vient de retourner
              le même objet, on sait ce qu'on tient. La place revient au
              rendez-vous lui-même, qui respire au lieu de se tasser en bas. */}
          <dl className="flex flex-col gap-5 text-left">
            {/* Le lieu ne s'affiche que si l'analyse en nomme un : en « reste
                ici », il n'y en a aucun, et en zone estimée le moteur refuse
                déjà de le baptiser. */}
            {data.placeLabel && (
              <div>
                <dt className="text-[0.58rem] tracking-[0.24em] text-accent/60 uppercase">
                  {t.place}
                </dt>
                <dd className="mt-1.5 text-[1.02rem] leading-snug font-light text-moon">
                  {data.placeLabel}
                  {data.placeAside && (
                    <span className="mt-0.5 block text-[0.78rem] text-muted">
                      {data.placeAside}
                    </span>
                  )}
                </dd>
              </div>
            )}

            <div>
              <dt className="text-[0.58rem] tracking-[0.24em] text-accent/60 uppercase">
                {t.moment}
              </dt>
              <dd className="mt-1.5 text-[1.02rem] font-light text-moon tabular-nums">
                {data.windowStart} <span className="text-muted">→</span>{" "}
                {data.windowEnd}
              </dd>
            </div>

            <div>
              <dt className="text-[0.58rem] tracking-[0.24em] text-accent/60 uppercase">
                {t.event}
              </dt>
              <dd className="mt-1.5 text-[1.02rem] font-light text-moon">
                {data.eventName}
                <span className="mt-0.5 block text-[0.78rem] text-muted">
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
