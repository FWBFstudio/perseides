"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { STRINGS, type Lang } from "@/lib/i18n";

const MAX_LENGTH = 120;
const OWN_WISHES_KEY = "perseides-own-wishes";

/** Ids des vœux confiés pendant cette session — exclus du ciel (LET IT GO). */
export function ownWishIds(): string[] {
  try {
    return JSON.parse(sessionStorage.getItem(OWN_WISHES_KEY) ?? "[]");
  } catch {
    return [];
  }
}

function rememberOwnWish(id: string) {
  try {
    sessionStorage.setItem(OWN_WISHES_KEY, JSON.stringify([...ownWishIds(), id]));
  } catch {
    // stockage indisponible : l'exclusion session est un confort, pas un droit
  }
}

type Phase = "write" | "sending" | "sent";

export default function WishComposer({
  lang,
  onClose,
}: {
  lang: Lang;
  onClose: () => void;
}) {
  const t = STRINGS[lang];
  const [phase, setPhase] = useState<Phase>("write");
  const [text, setText] = useState("");
  const [firstName, setFirstName] = useState("");
  const [city, setCity] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  useEffect(() => {
    if (phase !== "sent") return;
    const timer = setTimeout(onClose, 2600);
    return () => clearTimeout(timer);
  }, [phase, onClose]);

  async function send() {
    const wish = text.trim();
    if (wish.length < 2 || phase !== "write") return;
    setPhase("sending");
    // L'envoi part pendant que le vœu se dissout — les deux durées se recouvrent.
    fetch("/api/wishes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: wish,
        firstName: firstName.trim() || undefined,
        city: city.trim() || undefined,
      }),
    })
      .then((r) => r.json())
      .then((d: { id?: string | null }) => {
        if (d.id) rememberOwnWish(d.id);
      })
      .catch(() => {});
    setTimeout(() => setPhase("sent"), 2300);
  }

  // Portal vers <body> : un ancêtre animé (transform) piégerait la modal fixed.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex flex-col items-center overflow-hidden bg-[#04070c] px-7 pt-[max(16vh,env(safe-area-inset-top)+3.5rem)] pb-[max(2rem,env(safe-area-inset-bottom))] text-center"
      role="dialog"
      aria-modal="true"
    >
      {phase === "write" && (
        <button
          onClick={onClose}
          aria-label="close"
          className="absolute top-[max(1.25rem,env(safe-area-inset-top))] right-6 text-2xl font-light text-muted/70 transition-colors hover:text-foreground"
        >
          ×
        </button>
      )}

      {phase !== "sent" ? (
        <>
          <p
            className={`text-[0.62rem] tracking-[0.22em] text-accent/80 uppercase transition-opacity duration-700 ${phase === "sending" ? "opacity-0" : "opacity-100"}`}
          >
            {t.wishTitle}
          </p>
          <p
            className={`mt-3 text-base leading-relaxed text-muted transition-opacity duration-700 ${phase === "sending" ? "opacity-0" : "opacity-100"}`}
          >
            {t.wishPrompt}
          </p>

          <div className="mt-8 w-full max-w-md">
            {phase === "write" ? (
              <textarea
                ref={textareaRef}
                value={text}
                onChange={(e) => setText(e.target.value.slice(0, MAX_LENGTH))}
                placeholder={t.wishPlaceholder}
                rows={3}
                dir="auto"
                className="w-full resize-none border-none bg-transparent text-center text-[1.35rem] leading-relaxed font-light text-moon caret-accent outline-none placeholder:text-muted/35"
              />
            ) : (
              <p
                dir="auto"
                className="wish-dissolve text-[1.35rem] leading-relaxed font-light text-moon"
              >
                {text.trim()}
              </p>
            )}
          </div>

          <div
            className={`mt-5 flex w-full max-w-[19rem] flex-col items-center gap-6 transition-opacity duration-700 ${phase === "sending" ? "pointer-events-none opacity-0" : "opacity-100"}`}
          >
            <div className="flex w-full flex-col gap-3">
              <div className="flex items-baseline gap-3 border-b border-white/8 pb-1.5">
                <input
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value.slice(0, 30))}
                  placeholder={t.wishNamePlaceholder}
                  dir="auto"
                  className="min-w-0 flex-1 border-none bg-transparent text-sm font-light text-foreground caret-accent outline-none placeholder:text-muted/40"
                />
                <span className="shrink-0 text-[0.55rem] tracking-[0.14em] text-muted/40 uppercase">
                  {t.wishOptional}
                </span>
              </div>
              <div className="flex items-baseline gap-3 border-b border-white/8 pb-1.5">
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value.slice(0, 60))}
                  placeholder={t.wishCityPlaceholder}
                  dir="auto"
                  className="min-w-0 flex-1 border-none bg-transparent text-sm font-light text-foreground caret-accent outline-none placeholder:text-muted/40"
                />
                <span className="shrink-0 text-[0.55rem] tracking-[0.14em] text-muted/40 uppercase">
                  {t.wishOptional}
                </span>
              </div>
            </div>
            <p className="max-w-[17rem] text-[0.62rem] leading-relaxed tracking-[0.04em] text-muted/60">
              {t.wishPrivacy} · {t.wishMeta(text.trim().length, MAX_LENGTH)}
            </p>
            <button
              onClick={send}
              disabled={text.trim().length < 2}
              className="rounded-full border border-accent/40 bg-accent/5 px-8 py-3.5 text-[0.95rem] tracking-[0.04em] text-accent transition-all duration-300 hover:border-accent/70 disabled:border-white/10 disabled:text-muted/40"
            >
              {t.wishSend}
            </button>
          </div>
        </>
      ) : (
        <p className="status-message mt-[12vh] max-w-[20rem] text-lg leading-relaxed font-light text-moon">
          {t.wishSent}
        </p>
      )}
    </div>,
    document.body
  );
}
