"use client";

import { useState } from "react";
import InvitationOverlay, {
  type OverlayStrings,
} from "@/components/invitation/InvitationOverlay";
import type { InvitationData } from "@/components/invitation/InvitationCard";

/**
 * Banc d'essai du mouvement. Deux jeux de données fictifs mais représentatifs
 * des deux formes réelles que prend une analyse :
 *
 * - un déplacement, avec un lieu nommé et une durée ;
 * - un « reste ici », où l'analyse ne fournit NI nom de lieu NI durée.
 *
 * Le second cas est celui qui casse une maquette faite pour le premier, d'où
 * sa présence ici dès le prototype.
 */

const FR: OverlayStrings = {
  kicker: "Rendez-vous",
  poetic: "Pour avoir la tête dans les étoiles.",
  place: "Lieu",
  moment: "Meilleur moment",
  event: "Événement",
  flipHint: "Touchez pour retourner",
  signature: "Trouvé avec Perseides",
  faceFront: "Invitation, recto. Activer pour retourner la carte.",
  faceBack: "Invitation, verso. Activer pour retourner la carte.",
  send: "Envoyer l'invitation",
  close: "Fermer",
  soundOn: "Son actif",
  soundOff: "Activer le son",
  sceneLabel: "Invitation à observer le ciel",
};

const EN: OverlayStrings = {
  kicker: "Meet me",
  poetic: "For a night with our heads in the stars.",
  place: "Place",
  moment: "Best hours",
  event: "Event",
  flipHint: "Tap to turn over",
  signature: "Found with Perseides",
  faceFront: "Invitation, front. Activate to turn the card over.",
  faceBack: "Invitation, back. Activate to turn the card over.",
  send: "Send the invitation",
  close: "Close",
  soundOn: "Sound on",
  soundOff: "Turn on sound",
  sceneLabel: "An invitation to watch the sky",
};

const MOVE_FR: InvitationData = {
  title: "Rendez-vous",
  subtitle: "sous le même ciel.",
  placeLabel: "Forêt de Marchiennes",
  placeAside: "à 22 min de chez moi",
  windowStart: "00:00",
  windowEnd: "05:00",
  eventName: "Perséides",
  eventNight: "nuit du 14 au 15 août 2026",
  point: { lat: 50.42, lon: 3.28 },
};

const STAY_FR: InvitationData = {
  ...MOVE_FR,
  // Une analyse « reste ici » ne nomme aucun lieu et ne mesure aucun trajet.
  placeLabel: null,
  placeAside: null,
  point: { lat: 50.63, lon: 3.06 },
};

const MOVE_EN: InvitationData = {
  ...MOVE_FR,
  subtitle: "under the same sky.",
  placeAside: "22 min from home",
  eventNight: "night of 14 to 15 August 2026",
};

const CAS = [
  { id: "move-fr", label: "Déplacement · FR", data: MOVE_FR, t: FR },
  { id: "stay-fr", label: "Reste ici · FR", data: STAY_FR, t: FR },
  { id: "move-en", label: "Move · EN", data: MOVE_EN, t: EN },
] as const;

export default function InvitationPrototype() {
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [dernier, setDernier] = useState<string | null>(null);
  const cas = CAS.find((c) => c.id === ouvert);

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center gap-8 px-6 text-center">
      <div className="starfield" aria-hidden />
      <div className="meteor" aria-hidden />

      <div className="relative z-10">
        <h1 className="text-[clamp(1.6rem,7vw,2.2rem)] font-light tracking-[0.06em] text-moon">
          Star Invitation
        </h1>
        <p className="mt-3 max-w-[22rem] text-[0.9rem] leading-relaxed text-muted">
          Prototype de mouvement. Aucune donnée réelle, aucun envoi, aucune
          mesure. Échap ferme la scène.
        </p>
      </div>

      <div className="relative z-10 flex flex-col items-center gap-3">
        {CAS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setOuvert(c.id)}
            className="pressable min-w-[15rem] rounded-full border border-accent/40 bg-accent/5 px-8 py-3.5 text-[0.9rem] tracking-[0.04em] text-accent hover:border-accent/70 hover:bg-accent/10"
          >
            {c.label}
          </button>
        ))}
        {dernier && (
          <p className="mt-2 text-[0.75rem] text-muted">{dernier}</p>
        )}
      </div>

      {cas && (
        <InvitationOverlay
          data={cas.data}
          t={cas.t}
          onClose={() => setOuvert(null)}
          onSent={() => setDernier("Carte envoyée. L'écran est resté intact.")}
        />
      )}
    </main>
  );
}
