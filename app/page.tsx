import { headers } from "next/headers";
import SpotFinder from "@/components/SpotFinder";
import WishActions from "@/components/wishes/WishActions";
import Footer from "@/components/Footer";
import { pickLang, STRINGS } from "@/lib/i18n";

export default async function Home() {
  const lang = pickLang((await headers()).get("accept-language"));
  const t = STRINGS[lang];

  return (
    <main className="relative flex min-h-dvh flex-col items-center px-6 pt-[max(4.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] text-center">
      <div className="starfield" aria-hidden />
      <div className="meteor" aria-hidden />

      <h1 className="site-title text-reveal text-[clamp(2.5rem,11vw,4rem)] font-light tracking-[0.08em] text-moon [animation-delay:0.15s] [text-shadow:0_0_40px_rgba(194,204,219,0.12)]">
        Perseides
      </h1>
      <p data-invite className="text-reveal mt-4 max-w-[22rem] text-base leading-relaxed text-muted [animation-delay:0.45s] sm:max-w-md sm:text-lg">
        {t.tagline}
      </p>
      <p data-invite className="text-reveal mt-3 text-[0.7rem] tracking-[0.18em] text-muted/60 uppercase [animation-delay:0.7s]">
        {t.peakTonight}
      </p>

      <div className="finder-slot text-reveal relative z-10 mt-12 flex w-full flex-1 flex-col items-center [animation-delay:0.95s]">
        <SpotFinder lang={lang} />
      </div>

      <div className="text-reveal [animation-delay:1.2s]">
        <WishActions lang={lang} />
      </div>

      <div className="text-reveal [animation-delay:1.4s]">
        <Footer lang={lang} />
      </div>
    </main>
  );
}
