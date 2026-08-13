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

      <div className="mt-4">
        <p className="text-[0.58rem] tracking-[0.16em] text-muted/80 uppercase">
          {t.bestWindowLabel}
        </p>
        <p className="mt-1 text-[1.35rem] font-light text-moon tabular-nums">
          {shower.window.start} <span className="text-muted">–</span>{" "}
          {shower.window.end}
        </p>
        <p className="mt-1.5 text-[0.8rem] leading-relaxed text-muted">
          {shower.isNow ? t.goodTimeNow : t.tooEarly(shower.window.start)}
        </p>
      </div>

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
