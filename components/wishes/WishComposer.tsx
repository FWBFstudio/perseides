"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { STRINGS, type Lang } from "@/lib/i18n";

const MAX_LENGTH = 120;
const NAME_MAX = 30;
const OWN_WISHES_KEY = "perseides-own-wishes";
/**
 * Contexte de lieu hérité de la session d'observation (jamais du GPS brut) :
 * {city} si l'utilisateur a saisi une ville, {qlat,qlon} quantifiés à 0.5°
 * si la géolocalisation a servi au moteur. Purement session, purement local.
 */
export const WISH_PLACE_KEY = "perseides-wish-place";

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

function sessionPlace(): { city?: string; qlat?: number; qlon?: number } {
  try {
    return JSON.parse(sessionStorage.getItem(WISH_PLACE_KEY) ?? "{}");
  } catch {
    return {};
  }
}

type Phase = "write" | "sending" | "sent" | "leaving";

export default function WishComposer({
  lang,
  onClose,
}: {
  lang: Lang;
  onClose: () => void;
}) {
  const t = STRINGS[lang];
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("write");
  const [text, setText] = useState("");
  const [firstName, setFirstName] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  // Transition complète : confirmation → dissolution → obscurité → /sky.
  // L'utilisateur n'appuie sur rien ; son propre vœu reste exclu du flux.
  useEffect(() => {
    if (phase === "sent") {
      const timer = setTimeout(() => setPhase("leaving"), 2800);
      return () => clearTimeout(timer);
    }
    if (phase === "leaving") {
      const timer = setTimeout(() => router.push("/sky"), 1500);
      return () => clearTimeout(timer);
    }
  }, [phase, router]);

  const canSend = text.trim().length >= 2 && firstName.trim().length >= 1;

  async function send() {
    if (!canSend || phase !== "write") return;
    setPhase("sending");
    const place = sessionPlace();
    // L'envoi part pendant que le vœu se dissout — les deux durées se recouvrent.
    fetch("/api/wishes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: text.trim(),
        firstName: firstName.trim(),
        city: place.city,
        qlat: place.qlat,
        qlon: place.qlon,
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
      className={`fixed inset-0 z-50 flex flex-col items-center overflow-hidden bg-[#04070c] px-7 pt-[max(16vh,env(safe-area-inset-top)+3.5rem)] pb-[max(2rem,env(safe-area-inset-bottom))] text-center transition-opacity duration-[1400ms] ${phase === "leaving" ? "opacity-0" : "opacity-100"}`}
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

      {phase === "write" || phase === "sending" ? (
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
            <div className="flex w-full items-baseline gap-3 border-b border-white/8 pb-1.5">
              <input
                value={firstName}
                onChange={(e) => setFirstName(e.target.value.slice(0, NAME_MAX))}
                placeholder={t.wishNamePlaceholder}
                dir="auto"
                required
                className="min-w-0 flex-1 border-none bg-transparent text-sm font-light text-foreground caret-accent outline-none placeholder:text-muted/40"
              />
            </div>
            <p className="max-w-[17rem] text-[0.62rem] leading-relaxed tracking-[0.04em] text-muted/60">
              {t.wishPrivacy} · {t.wishMeta(text.trim().length, MAX_LENGTH)}
            </p>
            <button
              onClick={send}
              disabled={!canSend}
              className="rounded-full border border-accent/40 bg-accent/5 px-8 py-3.5 text-[0.95rem] tracking-[0.04em] text-accent transition-all duration-300 hover:border-accent/70 disabled:border-white/10 disabled:text-muted/40"
            >
              {t.wishSend}
            </button>
          </div>
        </>
      ) : (
        <p
          className={`mt-[12vh] max-w-[20rem] text-lg leading-relaxed font-light text-moon ${phase === "leaving" ? "wish-dissolve-slow" : "status-message"}`}
        >
          {t.wishSent}
        </p>
      )}
    </div>,
    document.body
  );
}
