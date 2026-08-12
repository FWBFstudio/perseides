import SpotFinder from "@/components/SpotFinder";

export default function Home() {
  return (
    <main className="relative flex min-h-dvh flex-col items-center px-6 pt-[max(4.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] text-center">
      <div className="starfield" aria-hidden />
      <div className="meteor" aria-hidden />

      <h1 className="text-reveal text-[clamp(2.5rem,11vw,4rem)] font-light tracking-[0.08em] text-moon [animation-delay:0.15s] [text-shadow:0_0_40px_rgba(194,200,214,0.12)]">
        Perseides
      </h1>
      <p className="text-reveal mt-4 max-w-[22rem] text-base leading-relaxed text-muted [animation-delay:0.45s] sm:max-w-md sm:text-lg">
        Trouve le meilleur endroit pour observer le ciel ce soir.
      </p>
      <p className="text-reveal mt-3 text-[0.7rem] tracking-[0.18em] text-muted/60 uppercase [animation-delay:0.7s]">
        Les Perséides atteignent leur maximum cette nuit
      </p>

      <div className="text-reveal relative z-10 mt-12 flex w-full flex-1 flex-col items-center [animation-delay:0.95s]">
        <SpotFinder />
      </div>
    </main>
  );
}
