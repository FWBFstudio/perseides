export default function Home() {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <div className="starfield" aria-hidden />
      <div className="meteor" aria-hidden />

      <h1
        className="text-reveal text-[clamp(2.75rem,13vw,4.5rem)] font-light tracking-[0.08em] text-moon [animation-delay:0.15s] [text-shadow:0_0_40px_rgba(194,200,214,0.12)]"
      >
        Perseides
      </h1>
      <p className="text-reveal mt-5 max-w-[22rem] text-base leading-relaxed text-muted [animation-delay:0.45s] sm:max-w-md sm:text-lg">
        Trouve le meilleur endroit pour observer le ciel ce soir.
      </p>

      <p className="text-reveal absolute bottom-[max(2.5rem,env(safe-area-inset-bottom))] max-w-[17rem] px-4 text-[0.7rem] leading-relaxed tracking-[0.18em] text-muted/60 uppercase [animation-delay:0.85s] sm:max-w-none">
        Les Perséides atteignent leur maximum cette nuit
      </p>
    </main>
  );
}
