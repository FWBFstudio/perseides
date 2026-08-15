"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import Hyperspace from "@/components/invitation/Hyperspace";
import type { Flux, Regime } from "@/lib/invitation/flight";
import InvitationCard, {
  type CardStrings,
  type InvitationData,
} from "@/components/invitation/InvitationCard";
import {
  FlightSound,
  flightSoundWanted,
  rememberFlightSound,
} from "@/lib/invitation/flightSound";
import {
  hapticArrival,
  hapticSend,
  hapticStop,
} from "@/lib/invitation/haptics";
import "@/components/invitation/invitation.css";

/**
 * LA SCÈNE. L'écran précédent ne disparaît pas, il se tait.
 *
 * Monté par portail vers `<body>`, comme le composer de vœu : un ancêtre animé
 * par `transform` piège les éléments en position fixe, la leçon a déjà été
 * payée une fois dans ce projet.
 *
 * Trois phases, et le composant se démonte de lui-même à la fin de la
 * dernière. Rien de l'écran d'origine n'est touché : au retour, le résultat
 * est là, dans l'état où il était.
 */

type Phase = "incoming" | "held" | "outgoing" | "dismissing";

/**
 * Le moteur du fond. Deux rendus pour la même physique : voir
 * `lib/invitation/flight`.
 */
export type Moteur = "2d" | "three";

/**
 * Three.js pèse plusieurs centaines de kilo-octets. Un import statique le
 * ferait entrer dans le lot de la page qui contient le bouton, donc dans le
 * chargement initial de tout visiteur, y compris ceux qui n'ouvriront jamais
 * une invitation. Chargé ainsi, il n'arrive que si la scène l'ouvre.
 *
 * `ssr: false` n'est pas une commodité : le module touche `window` et
 * `WebGLRenderingContext` dès son évaluation.
 */
const HyperspaceThree = dynamic(
  () => import("@/components/invitation/HyperspaceThree"),
  { ssr: false }
);

/**
 * Durées calées sur `invitation.css`. Elles doivent y rester fidèles : plus
 * courtes, la scène se démonterait au milieu d'un mouvement.
 *
 * La sortie dure plus longtemps que le vol de la carte : celle-ci quitte le
 * cadre en 760 ms, puis le fond continue de pousser et met encore près d'une
 * demi-seconde à s'éteindre.
 */
const DUREE = { incoming: 1280, outgoing: 1180, dismissing: 420 } as const;

/** Le fond suit la scène : la fermeture sans envoi retombe, elle ne s'élance pas. */
function regimeDuFond(phase: Phase): Regime {
  if (phase === "incoming") return "arriving";
  if (phase === "outgoing") return "leaving";
  if (phase === "dismissing") return "still";
  return "held";
}

export interface OverlayStrings extends CardStrings {
  send: string;
  close: string;
  soundOn: string;
  soundOff: string;
  sceneLabel: string;
}

export default function InvitationOverlay({
  data,
  t,
  onClose,
  onSent,
  moteur = "three",
}: {
  data: InvitationData;
  t: OverlayStrings;
  onClose: () => void;
  /** Appelé quand la carte a fini de partir. */
  onSent?: () => void;
  moteur?: Moteur;
}) {
  const [phase, setPhase] = useState<Phase>("incoming");
  const scene = useRef<HTMLDivElement>(null);
  const minuteur = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Le fond écrit sa vitesse ici, la carte et le son la lisent : une seule
  // source pour trois effets, sinon ils dérivent les uns des autres.
  const flux = useRef<Flux>({ vitesse: 0 });
  const son = useRef<FlightSound | null>(null);
  // Préférence lue à la construction : la scène ne vit qu'un geste, et un
  // effet qui poserait cet état déclencherait un rendu en cascade.
  const [sonActif, setSonActif] = useState(
    () => typeof window !== "undefined" && flightSoundWanted()
  );

  // Lu une seule fois, à la construction : la scène ne vit que le temps d'un
  // geste, et la préférence ne change pas en cours de route.
  const [reducedMotion] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  // La carte se pose : on passe en tenue, le vol ne doit plus rejouer.
  useEffect(() => {
    if (phase !== "incoming") return;
    // Le grondement part avec la traversée, pas avant : la main et l'œil
    // doivent recevoir la même information au même instant.
    if (!reducedMotion) hapticArrival();
    const d = reducedMotion ? 260 : DUREE.incoming;
    const id = setTimeout(() => setPhase("held"), d);
    return () => clearTimeout(id);
  }, [phase, reducedMotion]);

  const partir = useCallback(
    (sortie: "outgoing" | "dismissing") => {
      if (phase === "outgoing" || phase === "dismissing") return;
      setPhase(sortie);
      if (!reducedMotion) {
        // Un envoi se sent ; une fermeture, non. Rien n'est parti.
        if (sortie === "outgoing") hapticSend();
        else hapticStop();
      }
      const d = reducedMotion ? 260 : DUREE[sortie];
      minuteur.current = setTimeout(() => {
        if (sortie === "outgoing") onSent?.();
        onClose();
      }, d);
    },
    [phase, reducedMotion, onClose, onSent]
  );

  useEffect(() => () => {
    if (minuteur.current) clearTimeout(minuteur.current);
  }, []);

  /**
   * Le son suit la même vitesse que le reste. Il ne démarre jamais seul : la
   * règle du projet interdit la lecture automatique, et le choix de la session
   * est retenu comme celui du ciel des vœux.
   */
  useEffect(() => {
    if (reducedMotion || !sonActif) return;
    const moteur = new FlightSound();
    son.current = moteur;
    let vivant = true;
    void moteur.start();
    const suivre = () => {
      if (!vivant) return;
      moteur.update(flux.current.vitesse);
      requestAnimationFrame(suivre);
    };
    requestAnimationFrame(suivre);
    return () => {
      vivant = false;
      moteur.stop();
      son.current = null;
    };
  }, [sonActif, reducedMotion]);

  // Échappement au clavier : fermer, jamais envoyer.
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === "Escape") partir("dismissing");
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [partir]);

  // La page derrière ne défile plus tant que la scène est ouverte.
  useEffect(() => {
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = avant;
    };
  }, []);

  // Aucun rendu serveur à craindre : la scène n'est montée qu'au clic.
  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={scene}
      className="inv-scene"
      data-phase={phase}
      data-leaving={phase === "outgoing" || phase === "dismissing" || undefined}
      role="dialog"
      aria-modal="true"
      aria-label={t.sceneLabel}
    >
      {/* Le voile ferme la scène : cliquer à côté de l'objet le repose. */}
      <button
        type="button"
        className="inv-veil"
        aria-label={t.close}
        onClick={() => partir("dismissing")}
      />

      {/* Le fond raconte la même chose que la carte, un cran plus bas : il
          emmène le regard pendant la traversée, se calme pendant la tenue,
          et repart à l'envoi. */}
      {moteur === "three" ? (
        <HyperspaceThree
          regime={regimeDuFond(phase)}
          reducedMotion={reducedMotion}
          flux={flux}
        />
      ) : (
        <Hyperspace
          regime={regimeDuFond(phase)}
          reducedMotion={reducedMotion}
          flux={flux}
        />
      )}

      <div className="relative flex flex-col items-center">
        <div className="inv-flight">
          <span className="inv-trail" aria-hidden />
          <InvitationCard
            data={data}
            t={t}
            reducedMotion={reducedMotion}
            flux={flux}
          />
        </div>

        {/* L'action reste hors de la carte : rien ne doit s'imprimer sur
            l'objet lui-même. Elle n'apparaît qu'une fois la carte posée, pour
            que le regard aille d'abord à ce qui vient d'arriver. */}
        <div
          className="mt-7 flex flex-col items-center gap-3 transition-opacity duration-500"
          style={{ opacity: phase === "held" ? 1 : 0 }}
          aria-hidden={phase !== "held"}
        >
          <button
            type="button"
            onClick={() => partir("outgoing")}
            className="pressable rounded-full border border-accent/40 bg-accent/5 px-8 py-3.5 text-[0.9rem] tracking-[0.04em] text-accent hover:border-accent/70 hover:bg-accent/10"
          >
            {t.send}
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => partir("dismissing")}
              className="pressable min-h-10 rounded-full px-4 text-[0.72rem] tracking-[0.1em] text-muted hover:text-foreground"
            >
              {t.close}
            </button>
            {!reducedMotion && (
              <button
                type="button"
                aria-pressed={sonActif}
                onClick={() => {
                  const suivant = !sonActif;
                  setSonActif(suivant);
                  rememberFlightSound(suivant);
                }}
                className="pressable min-h-10 rounded-full px-4 text-[0.72rem] tracking-[0.1em] text-muted hover:text-foreground"
              >
                {sonActif ? t.soundOn : t.soundOff}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
