"use client";

import Link from "next/link";
import { useState } from "react";
import WishComposer from "@/components/wishes/WishComposer";
import { STRINGS, type Lang } from "@/lib/i18n";
import { EVENTS, trackEvent } from "@/lib/analytics";

/** Accès aux deux gestes des vœux, hiérarchisés sous l'action principale. */
export default function WishActions({ lang }: { lang: Lang }) {
  const t = STRINGS[lang];
  const [composing, setComposing] = useState(false);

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
