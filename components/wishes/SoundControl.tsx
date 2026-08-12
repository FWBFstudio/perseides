"use client";

import { useEffect, useRef, useState } from "react";
import {
  SESSION_KEY,
  SOUNDSCAPES,
  SoundscapeEngine,
  type SoundscapeName,
} from "@/lib/audio/soundscape";
import { STRINGS, type Lang } from "@/lib/i18n";

/**
 * Contrôle sonore discret du Wishing Sky. Pas de player, pas de timeline :
 * OFF · DRIFT · ORBIT · STILLNESS. Jamais d'autoplay — le son ne démarre
 * qu'au geste. La préférence est mémorisée pour la session uniquement
 * (sessionStorage), sans analytics.
 */
export default function SoundControl({ lang }: { lang: Lang }) {
  const t = STRINGS[lang];
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<SoundscapeName>("off");
  const engineRef = useRef<SoundscapeEngine | null>(null);

  useEffect(() => {
    const engine = new SoundscapeEngine();
    engineRef.current = engine;
    const onVisibility = () => engine.handleVisibility(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      engine.dispose();
    };
  }, []);

  function select(name: SoundscapeName) {
    setChoice(name);
    setOpen(false);
    engineRef.current?.play(name);
    try {
      sessionStorage.setItem(SESSION_KEY, name);
    } catch {
      // la préférence de session est un confort
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      {open && (
        <div
          role="radiogroup"
          aria-label={t.soundLabel}
          className="flex flex-col gap-1.5"
        >
          {SOUNDSCAPES.map((name) => (
            <button
              key={name}
              role="radio"
              aria-checked={choice === name}
              onClick={() => select(name)}
              className={`pressable px-1 py-1 text-left text-[0.65rem] tracking-[0.2em] uppercase ${
                choice === name
                  ? "text-accent"
                  : "text-muted/60 hover:text-muted"
              }`}
            >
              {name === "off" ? t.soundOff : name}
            </button>
          ))}
        </div>
      )}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="pressable px-1 py-2 text-[0.65rem] tracking-[0.2em] text-muted/50 uppercase hover:text-muted"
      >
        {t.soundLabel} · {choice === "off" ? t.soundOff : choice}
      </button>
    </div>
  );
}
