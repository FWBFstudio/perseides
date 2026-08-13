"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { STRINGS, type Lang } from "@/lib/i18n";
import { EVENTS, trackEvent } from "@/lib/analytics";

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
        if (!d.id) return;
        rememberOwnWish(d.id);
        // MESURE : après la confirmation du serveur, jamais au clic. Un vœu
        // rejeté par la modération revient sans identifiant et ne compte pas.
        // L'identifiant sert à ne plus montrer son propre vœu ; il ne quitte
        // pas le navigateur, et le texte du vœu encore moins.
        trackEvent(EVENTS.wishSubmitted);
      })
      .catch(() => {});
    setTimeout(() => setPhase("sent"), 2300);
  }

  // Portal vers <body> : un ancêtre animé (transform) piégerait la modal fixed.
  return createPortal(
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center overflow-y-auto bg-[#04070c] px-7 pt-[max(16vh,env(safe-area-inset-top)+3.5rem)] pb-[max(2rem,env(safe-area-inset-bottom))] text-center transition-opacity duration-[1400ms] ${phase === "leaving" ? "opacity-0" : "opacity-100"}`}
      role="dialog"
      aria-modal="true"
    >
      {phase === "write" && (
        <button
          onClick={onClose}
          aria-label="close"
          className="pressable absolute top-[max(1.25rem,env(safe-area-inset-top))] right-6 px-2 text-2xl font-light text-muted/70 hover:text-foreground"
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
                aria-label={t.wishPrompt}
                className="w-full resize-none rounded-2xl border-none bg-transparent px-3 py-2 text-center text-[1.35rem] leading-relaxed font-light text-moon caret-accent transition-colors duration-300 outline-none placeholder:text-muted/80 focus:bg-white/[0.02]"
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

          <p
            className={`mt-1 w-full max-w-md pr-3 text-right text-[0.62rem] tabular-nums transition-opacity duration-500 ${
              phase === "sending" ? "opacity-0" : "opacity-100"
            } ${text.trim().length > 0 ? "text-muted/90" : "text-transparent"}`}
            aria-hidden={text.trim().length === 0}
          >
            {t.wishMeta(text.trim().length, MAX_LENGTH)}
          </p>

          <div
            className={`mt-7 flex w-full max-w-[19rem] flex-col items-center transition-opacity duration-700 ${phase === "sending" ? "pointer-events-none opacity-0" : "opacity-100"}`}
          >
            {/* Champ prénom : souligné discret mais réellement visible, réponse
                cyan au focus. Aucun chrome de formulaire. */}
            <div className="w-full border-b border-muted/70 pb-2 transition-colors duration-300 focus-within:border-accent/70">
              <input
                value={firstName}
                onChange={(e) => setFirstName(e.target.value.slice(0, NAME_MAX))}
                placeholder={t.wishNamePlaceholder}
                dir="auto"
                required
                aria-label={t.wishNamePlaceholder}
                className="w-full border-none bg-transparent text-center text-[0.95rem] font-light text-foreground caret-accent outline-none placeholder:text-muted/90"
              />
            </div>

            <p className="mt-5 max-w-[17rem] text-[0.68rem] leading-relaxed tracking-[0.02em] text-muted/90">
              {t.wishPrivacy}
            </p>

            <button
              onClick={send}
              disabled={!canSend}
              className="pressable mt-7 rounded-full border px-8 py-3.5 text-[0.95rem] tracking-[0.04em] enabled:border-accent/50 enabled:bg-accent/10 enabled:text-accent enabled:hover:border-accent/80 enabled:hover:bg-accent/15 disabled:cursor-not-allowed disabled:border-muted/35 disabled:text-muted"
            >
              {t.wishSend}
            </button>

            {/* L'inactivité du bouton s'explique, elle ne se devine pas. */}
            <p
              className={`mt-3 h-4 text-[0.65rem] tracking-[0.02em] text-muted/90 transition-opacity duration-300 ${
                canSend ? "opacity-0" : "opacity-100"
              }`}
              aria-live="polite"
            >
              {text.trim().length < 2 ? t.wishNeedWish : t.wishNeedName}
            </p>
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
