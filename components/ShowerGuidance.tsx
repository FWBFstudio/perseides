import type { ShowerGuidance as Guidance } from "@/types";
import type { Strings } from "@/lib/i18n";

/**
 * « Ce soir » : quand observer et vers où se tourner.
 *
 * Deux décisions distinctes de « où aller » : ce bloc ne parle que du moment
 * et de l'orientation. La direction indiquée n'est pas celle du radiant mais
 * celle du regard, décalée d'une quarantaine de degrés, conformément aux
 * recommandations d'observation visuelle (IMO, AMS) : les météores proches du
 * radiant paraissent très courts, il vaut mieux le garder sur le côté du
 * champ de vision.
 */

const COMPASS_POINTS: { key: "N" | "E" | "S" | "W"; angle: number }[] = [
  { key: "N", angle: 0 },
  { key: "E", angle: 90 },
  { key: "S", angle: 180 },
  { key: "W", angle: 270 },
];

/** Boussole minimale : les quatre points et un arc vers la direction utile. */
function MiniCompass({
  azimuth,
  letters,
}: {
  azimuth: number;
  letters: Strings["compassLetters"];
}) {
  const size = 92;
  const c = size / 2;
  const r = 34;
  const rad = ((azimuth - 90) * Math.PI) / 180;
  const x = c + r * Math.cos(rad);
  const y = c + r * Math.sin(rad);
  // Secteur large : on regarde une zone du ciel, pas une cible.
  const spread = 32;
  const a1 = ((azimuth - spread - 90) * Math.PI) / 180;
  const a2 = ((azimuth + spread - 90) * Math.PI) / 180;

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="h-[92px] w-[92px] shrink-0"
      aria-hidden
    >
      <circle cx={c} cy={c} r={r} fill="none" stroke="rgba(118,135,155,0.28)" strokeWidth="1" />
      <path
        d={`M ${c} ${c} L ${c + r * Math.cos(a1)} ${c + r * Math.sin(a1)} A ${r} ${r} 0 0 1 ${c + r * Math.cos(a2)} ${c + r * Math.sin(a2)} Z`}
        fill="rgba(127,214,226,0.16)"
      />
      <line
        x1={c}
        y1={c}
        x2={x}
        y2={y}
        stroke="rgba(127,214,226,0.85)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx={x} cy={y} r="2.6" fill="#c9edf3" />
      {COMPASS_POINTS.map(({ key, angle }) => {
        const a = ((angle - 90) * Math.PI) / 180;
        return (
          <text
            key={key}
            x={c + (r + 10) * Math.cos(a)}
            y={c + (r + 10) * Math.sin(a) + 3.5}
            textAnchor="middle"
            fontSize="9"
            letterSpacing="1"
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
  const direction = t.cardinals[shower.viewingCardinal] ?? shower.viewingCardinal;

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

      {shower.belowHorizon ? (
        <p className="mt-5 border-t border-white/8 pt-4 text-[0.8rem] leading-relaxed text-muted">
          {t.radiantBelowHorizon}
        </p>
      ) : (
        <div className="mt-5 border-t border-white/8 pt-4">
          <p className="text-[0.58rem] tracking-[0.16em] text-muted/80 uppercase">
            {t.whereToLookLabel}
          </p>
          <div className="mt-2 flex items-center gap-4">
            <div className="min-w-0 flex-1">
              {/* Le texte porte l'information : le visuel ne fait que l'appuyer. */}
              <p className="text-[1.05rem] leading-snug text-accent">
                {t.lookAdvice(direction)}
              </p>
              <p className="mt-1.5 text-[0.8rem] leading-relaxed text-muted">
                {t.lookHeightHint}
              </p>
            </div>
            <MiniCompass
              // L'arc pointe la direction du regard, pas le radiant.
              azimuth={COMPASS_ANGLES[shower.viewingCardinal] ?? 45}
              letters={t.compassLetters}
            />
          </div>
          <p className="mt-3 text-[0.65rem] text-muted/70">
            {t.radiantDetail(shower.radiantAltitude)}
          </p>
        </div>
      )}

      <p className="mt-4 text-[0.65rem] leading-relaxed text-muted/70">
        {t.darkAdaptHint}
      </p>
    </section>
  );
}

/** Angle en degrés pour chaque point cardinal, pour l'aiguille. */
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
