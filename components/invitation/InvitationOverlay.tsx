"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Hyperspace, { type Regime } from "@/components/invitation/Hyperspace";
import InvitationCard, {
  type CardStrings,
  type InvitationData,
} from "@/components/invitation/InvitationCard";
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
  sceneLabel: string;
}

export default function InvitationOverlay({
  data,
  t,
  onClose,
  onSent,
}: {
  data: InvitationData;
  t: OverlayStrings;
  onClose: () => void;
  /** Appelé quand la carte a fini de partir. */
  onSent?: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("incoming");
  const scene = useRef<HTMLDivElement>(null);
  const minuteur = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      <Hyperspace regime={regimeDuFond(phase)} reducedMotion={reducedMotion} />

      <div className="relative flex flex-col items-center">
        <div className="inv-flight">
          <span className="inv-trail" aria-hidden />
          <InvitationCard data={data} t={t} reducedMotion={reducedMotion} />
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
          <button
            type="button"
            onClick={() => partir("dismissing")}
            className="pressable min-h-10 rounded-full px-4 text-[0.72rem] tracking-[0.1em] text-muted hover:text-foreground"
          >
            {t.close}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
