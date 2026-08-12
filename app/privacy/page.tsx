import Link from "next/link";
import { headers } from "next/headers";
import type { Metadata } from "next";
import Footer from "@/components/Footer";
import { pickLang } from "@/lib/i18n";
import { PRIVACY_CONTENT } from "./content";

export const metadata: Metadata = {
  title: "Privacy & safety · Perseides",
};

export default async function PrivacyPage() {
  const lang = pickLang((await headers()).get("accept-language"));
  const c = PRIVACY_CONTENT[lang];

  return (
    <main className="relative mx-auto flex min-h-dvh max-w-xl flex-col px-6 pt-[max(4rem,env(safe-area-inset-top)+2.5rem)] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <Link
        href="/"
        className="pressable absolute top-[max(1.25rem,env(safe-area-inset-top))] left-6 rounded px-1 py-1 text-[0.8rem] tracking-[0.08em] text-muted hover:text-foreground"
      >
        ← Perseides
      </Link>

      <h1 className="text-reveal text-xl font-light tracking-[0.06em] text-moon">
        {c.title}
      </h1>
      <p className="text-reveal mt-3 text-sm leading-relaxed text-muted [animation-delay:0.1s]">
        {c.intro}
      </p>

      <div className="mt-8 flex flex-col gap-8">
        {c.sections.map((section, i) => (
          <section
            key={section.title}
            className="text-reveal"
            style={{ animationDelay: `${0.15 + i * 0.08}s` }}
          >
            <h2 className="text-[0.68rem] tracking-[0.18em] text-accent/80 uppercase">
              {section.title}
            </h2>
            {section.paragraphs.map((paragraph) => (
              <p
                key={paragraph.slice(0, 24)}
                className="mt-2.5 text-sm leading-relaxed text-muted"
              >
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>

      <div className="mt-auto pt-10">
        <Footer lang={lang} />
      </div>
    </main>
  );
}
