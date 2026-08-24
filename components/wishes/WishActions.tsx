"use client";

import Link from "next/link";
import { useState } from "react";
import WishComposer from "@/components/wishes/WishComposer";
import { STRINGS, type Lang } from "@/lib/i18n";
import type { SeasonState } from "@/lib/events/season";
import { EVENTS, trackEvent } from "@/lib/analytics";

/**
 * Les gestes des vœux, et ce qu'il en reste hors saison.
 *
 * ⚠️ `open` décide de ce que l'interface PROPOSE, jamais de ce qui est
 * AUTORISÉ : la règle vit dans `/api/wishes`, qui refuse un dépôt hors saison
 * même appelé directement. Ce composant ne fait que cesser d'offrir un geste
 * impossible.
 *
 * Hors saison, un bouton grisé ne dit rien : l'utilisateur croit à une panne, ou
 * cherche ce qu'il a mal fait. La fermeture est donc écrite, avec sa raison et
 * sa date de réouverture, et l'archive prend la place de l'action.
 */
export default function WishActions({
  lang,
  state = "active",
  year,
  nextYear,
}: {
  lang: Lang;
  /** État de la saison. Seul `active` autorise le geste. */
  state?: SeasonState;
  /** Millésime de la dernière saison, pour nommer l'archive. */
  year?: number;
  /** Saison suivante, pour l'invitation à revenir. */
  nextYear?: number;
}) {
  const t = STRINGS[lang];
  const [composing, setComposing] = useState(false);

  if (state !== "active") {
    const annee = year ?? new Date().getUTCFullYear();
    // Avant la saison, les vœux n'ont pas encore ouvert : les dire « refermés »
    // serait faux, et l'invitation à revenir ferait doublon avec le compte à
    // rebours déjà affiché plus haut sur la page.
    const avant = state === "upcoming";
    return (
      <div className="relative z-10 mt-2 flex flex-col items-center gap-4 pb-6">
        <p className="max-w-[21rem] text-[0.95rem] leading-relaxed text-muted">
          <span className="text-moon">
            {avant ? t.wishesClosed.notYet : t.wishesClosed.title}
          </span>{" "}
          {avant
            ? t.wishesClosed.bodyNotYet(annee)
            : t.wishesClosed.body(annee)}
        </p>
        {/* L'archive est la seule action possible : elle prend la place de
            l'action principale plutôt que de rester un lien secondaire. */}
        <Link
          href="/sky"
          onClick={() => trackEvent(EVENTS.wishingSkyOpened)}
          className="pressable rounded-full border border-white/12 px-7 py-3 text-sm tracking-[0.04em] text-foreground/90 hover:border-white/30"
        >
          ✦ {t.wishesClosed.archiveCta(annee)}
        </Link>
        {!avant && nextYear && (
          <p className="text-[0.8rem] tracking-[0.04em] text-muted/70">
            {t.wishesClosed.comeBack(nextYear)}
          </p>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="relative z-10 mt-2 flex flex-col items-center gap-4 pb-6">
        <button
          onClick={() => {
            trackEvent(EVENTS.wishComposerOpened);
            setComposing(true);
          }}
          className="pressable rounded-full border border-white/12 px-7 py-3 text-sm tracking-[0.04em] text-foreground/90 hover:border-white/30"
        >
          ✦ {t.wishCta}
        </button>
        {/* MESURE : l'ouverture délibérée, pas le rendu de /sky. La page est
            aussi atteinte automatiquement après l'envoi d'un vœu, ce qui n'est
            pas le même geste. */}
        <Link
          href="/sky"
          onClick={() => trackEvent(EVENTS.wishingSkyOpened)}
          className="pressable rounded-full px-3 py-2 text-[0.8rem] tracking-[0.06em] text-muted underline-offset-4 hover:text-foreground"
        >
          {t.skyCta} →
        </Link>
      </div>
      {composing && (
        <WishComposer lang={lang} onClose={() => setComposing(false)} />
      )}
    </>
  );
}
