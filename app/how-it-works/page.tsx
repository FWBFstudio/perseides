import Link from "next/link";
import { headers } from "next/headers";
import type { Metadata } from "next";
import Footer from "@/components/Footer";
import { pickLang } from "@/lib/i18n";
import { HOW_IT_WORKS, type HowEntry } from "./content";

export const metadata: Metadata = {
  title: "How it works · Perseides",
};

/** Liste sobre : le nom porte le lien, le rôle tient sur une ligne. */
function EntryList({ entries }: { entries: HowEntry[] }) {
  return (
    <ul className="mt-4">
      {entries.map((entry) => (
        <li
          key={entry.name}
          className="border-t border-white/8 py-3 first:border-t-0 first:pt-0"
        >
          {entry.href ? (
            <a
              href={entry.href}
              target="_blank"
              rel="noreferrer noopener"
              className="pressable text-[0.95rem] text-foreground underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
            >
              {entry.name}
            </a>
          ) : (
            <span className="text-[0.95rem] text-foreground">{entry.name}</span>
          )}
          <p className="mt-1 text-[0.85rem] leading-relaxed text-muted">
            {entry.role}
          </p>
        </li>
      ))}
    </ul>
  );
}

export default async function HowItWorksPage() {
  const lang = pickLang((await headers()).get("accept-language"));
  const c = HOW_IT_WORKS[lang];

  return (
    <main className="relative mx-auto flex min-h-dvh max-w-[34rem] flex-col px-6 pt-[max(4.5rem,env(safe-area-inset-top)+3rem)] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <Link
        href="/"
        className="pressable absolute top-[max(1.25rem,env(safe-area-inset-top))] left-6 rounded px-1 py-1 text-[0.8rem] tracking-[0.08em] text-muted hover:text-foreground"
      >
        ← Perseides
      </Link>

      <h1 className="text-reveal text-[clamp(1.9rem,8vw,2.6rem)] leading-tight font-light tracking-[0.02em] text-moon">
        {c.title}
      </h1>

      <div className="text-reveal mt-5 [animation-delay:0.1s]">
        {c.intro.map((paragraph) => (
          <p
            key={paragraph.slice(0, 24)}
            className="mt-3 text-[1rem] leading-relaxed text-muted first:mt-0"
          >
            {paragraph}
          </p>
        ))}
      </div>

      <div className="mt-12 flex flex-col gap-11">
        {c.sections.map((section, i) => (
          <section
            key={section.title}
            className="text-reveal"
            style={{ animationDelay: `${0.16 + i * 0.06}s` }}
          >
            <p
              aria-hidden
              className="text-[0.62rem] tracking-[0.22em] text-accent/70 tabular-nums"
            >
              {String(i + 1).padStart(2, "0")}
            </p>
            <h2 className="mt-2 text-[1.2rem] leading-snug font-light text-foreground">
              {section.title}
            </h2>
            {section.paragraphs.map((paragraph) => (
              <p
                key={paragraph.slice(0, 24)}
                className="mt-3 text-[0.95rem] leading-relaxed text-muted"
              >
                {paragraph}
              </p>
            ))}
            {section.aside && (
              <p className="mt-4 border-l border-accent/25 pl-4 text-[0.82rem] leading-relaxed text-muted">
                {section.aside}
              </p>
            )}
          </section>
        ))}
      </div>

      {/* Les limites ferment le raisonnement : elles sont mises en évidence,
          pas reléguées en note de bas de page. */}
      <section className="text-reveal mt-12 rounded-2xl border border-white/12 bg-surface/40 px-5 py-6 [animation-delay:0.5s]">
        <h2 className="text-[1.05rem] leading-snug font-light text-foreground">
          {c.limits.title}
        </h2>
        {c.limits.paragraphs.map((paragraph) => (
          <p
            key={paragraph.slice(0, 24)}
            className="mt-3 text-[0.9rem] leading-relaxed text-muted"
          >
            {paragraph}
          </p>
        ))}
      </section>

      <section className="text-reveal mt-12 [animation-delay:0.55s]">
        <h2 className="text-[0.65rem] tracking-[0.2em] text-accent/80 uppercase">
          {c.dataTitle}
        </h2>
        <EntryList entries={c.data} />
      </section>

      <section className="text-reveal mt-11 [animation-delay:0.6s]">
        <h2 className="text-[0.65rem] tracking-[0.2em] text-muted uppercase">
          {c.stackTitle}
        </h2>
        <EntryList entries={c.stack} />
      </section>

      <p className="text-reveal mt-10 text-[0.8rem] leading-relaxed text-muted [animation-delay:0.65s]">
        {c.note}
      </p>

      <div className="mt-auto pt-12">
        <Footer lang={lang} />
      </div>
    </main>
  );
}
