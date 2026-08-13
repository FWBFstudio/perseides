import type { ShowerGuidance as Guidance } from "@/types";
import type { Strings } from "@/lib/i18n";

/**
 * « Ce soir » : quand observer, et comment regarder.
 *
 * La consigne principale ne désigne aucune direction cardinale, et c'est
 * délibéré. Les sources d'observation visuelle (IMO, AMS) s'accordent sur
 * trois points : les météores d'une pluie peuvent apparaître partout dans le
 * ciel, il ne faut pas fixer le radiant, et ce qui compte le plus est un ciel
 * sombre et dégagé. Aucune ne prescrit un point cardinal unique.
 *
 * Le radiant reste affiché, mais comme origine apparente des météores, en
 * information secondaire. Voir lib/astro/radiant.ts pour l'audit qui a conduit
 * à retirer la direction de regard calculée.
 */

const COMPASS_POINTS: { key: "N" | "E" | "S" | "W"; angle: number }[] = [
  { key: "N", angle: 0 },
  { key: "E", angle: 90 },
  { key: "S", angle: 180 },
  { key: "W", angle: 270 },
];

/** Angle en degrés pour chaque point cardinal. */
const COMPASS_ANGLES: Record<string, number> = {
  N: 0,
  NE: 45,
  E: 90,
  SE: 135,
  S: 180,
  SW: 225,
  W: 270,
  NW: 315,
};

/**
 * Cadran situant le radiant. Un repère ponctuel, sans secteur ni aiguille :
 * l'ancienne version dessinait un cône cyan qui se lisait « vise ici », ce
 * que les sources ne permettent pas d'affirmer.
 */
function RadiantDial({
  azimuth,
  letters,
}: {
  azimuth: number;
  letters: Strings["compassLetters"];
}) {
  const size = 68;
  const c = size / 2;
  const r = 21;
  const rad = ((azimuth - 90) * Math.PI) / 180;
  const x = c + r * Math.cos(rad);
  const y = c + r * Math.sin(rad);

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="h-[68px] w-[68px] shrink-0"
      aria-hidden
    >
      <circle
        cx={c}
        cy={c}
        r={r}
        fill="none"
        stroke="rgba(118,135,155,0.28)"
        strokeWidth="1"
      />
      <circle cx={x} cy={y} r="3.2" fill="#7fd6e2" />
      <circle cx={x} cy={y} r="6.5" fill="rgba(127,214,226,0.18)" />
      {COMPASS_POINTS.map(({ key, angle }) => {
        const a = ((angle - 90) * Math.PI) / 180;
        return (
          <text
            key={key}
            x={c + (r + 8) * Math.cos(a)}
            y={c + (r + 8) * Math.sin(a) + 3}
            textAnchor="middle"
            fontSize="8"
            letterSpacing="0.8"
            fill="rgba(118,135,155,0.85)"
          >
            {letters[key]}
          </text>
        );
      })}
    </svg>
  );
}


/**
 * Message temporel : ce que l'utilisateur a besoin d'entendre selon l'heure
 * qu'il est chez lui, et selon ce qui explique l'amélioration.
 *
 * Dire « les conditions s'améliorent » quand seule la hauteur du radiant
 * change serait faux : le ciel, la Lune et la météo peuvent être identiques
 * toute la nuit. C'est la géométrie de la pluie qui évolue.
 */
function situation(shower: Guidance, t: Strings): string {
  switch (shower.phase) {
    case "during":
      return t.windowNow;
    case "afterPeak":
      // Le meilleur moment est passé, mais la nuit reste bonne : inutile de
      // parler du pic au futur.
      return t.windowUntil(shower.window.end);
    case "after":
      return t.windowPassed;
    default:
      break;
  }
  switch (shower.improvement) {
    case "radiant":
      return t.improvementRadiant;
    case "conditions":
      return t.improvementConditions(shower.window.start);
    case "mixed":
      return t.improvementMixed;
    default:
      return t.windowStartsAt(shower.window.start);
  }
}

export default function ShowerGuidanceCard({
  shower,
  t,
}: {
  shower: Guidance;
  t: Strings;
}) {
  const from =
    t.cardinalsFrom[shower.radiantCardinal] ?? shower.radiantCardinal;

  return (
    <section className="w-full rounded-2xl border border-white/8 px-5 py-5 text-left">
      <p className="text-[0.58rem] tracking-[0.18em] text-muted uppercase">
        {t.tonightTitle}
      </p>

      {/* Pas de nuit astronomique : annoncer une fenêtre serait faux. Ce cas
          est distinct du radiant sous l'horizon, traité plus bas. */}
      {shower.noAstronomicalNight ? (
        <div className="mt-4">
          <p className="text-[0.58rem] tracking-[0.16em] text-muted/80 uppercase">
            {t.noNightTitle}
          </p>
          <p className="mt-2 text-[0.85rem] leading-relaxed text-muted">
            {t.noNightBody}
          </p>
        </div>
      ) : (
        <div className="mt-4">
          <p className="text-[0.58rem] tracking-[0.16em] text-muted/80 uppercase">
            {t.bestWindowLabel}
          </p>
          <p className="mt-1 text-[1.35rem] font-light text-moon tabular-nums">
            {shower.window.start} <span className="text-muted">–</span>{" "}
            {shower.window.end}
          </p>

          {/* Le meilleur moment est une information distincte de la fenêtre :
              l'une dit quand c'est déjà utile, l'autre quand c'est le mieux.
              Une plage remplace l'heure unique quand plusieurs heures sont
              équivalentes, pour ne pas afficher une précision inexistante. */}
          <p className="mt-2 text-[0.8rem] leading-relaxed text-muted">
            <span className="text-muted/80">{t.peakLabel}</span>{" "}
            <span className="text-accent">
              {shower.peakEnd !== shower.window.peak
                ? t.peakBetween(shower.window.peak, shower.peakEnd)
                : t.peakAround(shower.window.peak)}
            </span>
          </p>

          <p className="mt-1.5 text-[0.8rem] leading-relaxed text-muted">
            {situation(shower, t)}
          </p>
        </div>
      )}

      <div className="mt-5 border-t border-white/8 pt-4">
        <p className="text-[0.58rem] tracking-[0.16em] text-muted/80 uppercase">
          {t.whereToLookLabel}
        </p>

        {/* La consigne de terrain, seule information principale. */}
        <p className="mt-2 text-[1.05rem] leading-snug text-accent">
          {t.lookAdvice}
        </p>
        <p className="mt-1.5 text-[0.8rem] leading-relaxed text-muted">
          {t.lookAnywhere}
        </p>

        {/* Le radiant, en information secondaire assumée. */}
        {shower.belowHorizon ? (
          <p className="mt-4 text-[0.75rem] leading-relaxed text-muted/80">
            {t.radiantBelowHorizon}
          </p>
        ) : (
          <div className="mt-4 flex items-center gap-3">
            <p className="min-w-0 flex-1 text-[0.85rem] leading-relaxed text-muted">
              {t.radiantOrigin(from, shower.radiantAltitude)}
            </p>
            <RadiantDial
              azimuth={COMPASS_ANGLES[shower.radiantCardinal] ?? 45}
              letters={t.compassLetters}
            />
          </div>
        )}
      </div>

      <p className="mt-4 text-[0.65rem] leading-relaxed text-muted/80">
        {t.darkAdaptHint}
      </p>
    </section>
  );
}
