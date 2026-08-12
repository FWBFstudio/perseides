"use client";

import { useEffect, useRef, useState } from "react";
import { parseLocationInput } from "@/lib/location-input";
import type { Strings } from "@/lib/i18n";

/**
 * Choix du lieu à analyser : un seul champ pour une ville, une adresse ou des
 * coordonnées GPS, plus un raccourci vers la position de l'appareil.
 *
 * La géolocalisation reste un raccourci, jamais un mode exclusif : ce panneau
 * est accessible à tout moment, sans toucher aux permissions du navigateur.
 * Annuler ne détruit rien, l'analyse précédente reste affichée.
 */
export default function LocationPicker({
  t,
  error,
  canCancel,
  onSubmit,
  onUseMyLocation,
  onCancel,
}: {
  t: Strings;
  error?: string | null;
  canCancel: boolean;
  onSubmit: (value: string) => void;
  onUseMyLocation: () => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const parsed = parseLocationInput(value);
  const canSubmit = parsed.kind === "coordinates" || parsed.kind === "place";
  // Une erreur de format se voit avant l'envoi, sans appel réseau inutile.
  const liveError =
    value.trim().length > 0 && parsed.kind === "invalid" && parsed.reason === "coordinates"
      ? t.invalidCoordinates
      : null;
  const shown = liveError ?? error ?? null;

  return (
    <div className="flex w-full max-w-[21rem] flex-col items-center gap-5">
      <form
        className="w-full"
        onSubmit={(event) => {
          event.preventDefault();
          if (canSubmit) onSubmit(value);
        }}
      >
        <label
          htmlFor="perseides-location"
          className="block text-[0.58rem] tracking-[0.16em] text-muted/80 uppercase"
        >
          {t.locationFieldLabel}
        </label>
        <div className="mt-2 w-full border-b border-muted/70 pb-2 transition-colors duration-300 focus-within:border-accent/70">
          <input
            id="perseides-location"
            ref={inputRef}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder={t.locationPlaceholder}
            /* text plutôt que numérique : le champ accepte aussi une ville.
               16px minimum pour éviter le zoom automatique de Safari iOS. */
            inputMode="text"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={shown ? true : undefined}
            aria-describedby={shown ? "perseides-location-error" : undefined}
            className="w-full border-none bg-transparent text-center text-base font-light text-foreground caret-accent outline-none placeholder:text-muted/80"
          />
        </div>

        {shown && (
          <p
            id="perseides-location-error"
            role="alert"
            className="mt-2.5 text-center text-[0.72rem] leading-relaxed text-muted"
          >
            {shown}
          </p>
        )}

        <button
          type="submit"
          disabled={!canSubmit}
          className="pressable mt-5 w-full rounded-full border px-6 py-3 text-[0.9rem] tracking-[0.04em] enabled:border-accent/50 enabled:bg-accent/10 enabled:text-accent enabled:hover:border-accent/80 disabled:cursor-not-allowed disabled:border-muted/35 disabled:text-muted"
        >
          {t.analyzeHere}
        </button>
      </form>

      <div className="flex flex-col items-center gap-1">
        <button
          onClick={onUseMyLocation}
          className="pressable rounded-full px-4 py-2.5 text-[0.8rem] tracking-[0.04em] text-muted hover:text-foreground"
        >
          {t.useMyLocation}
        </button>
        {canCancel && (
          <button
            onClick={onCancel}
            className="pressable rounded-full px-4 py-2 text-[0.75rem] tracking-[0.04em] text-muted/70 hover:text-muted"
          >
            {t.cancel}
          </button>
        )}
      </div>
    </div>
  );
}
