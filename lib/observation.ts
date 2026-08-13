import type { WeatherHour } from "@/types";

/**
 * Qualité d'observation horaire — le cœur du « où ET quand ».
 *
 * Modèle : le fond de ciel EFFECTIF d'une heure est l'addition physique des
 * luminances (échelle mpsas logarithmique) :
 *   L_total(h) = L_skyglow(site) + moonImpact(h) × L_lune_pleine_zénith
 *   mpsas_eff(h) = −2.5 · log10(L_total)
 * avec L(m) = 10^(−0.4·m) et un fond « pleine lune au zénith » ≈ 18.0 mpsas.
 * Conséquence correcte : une pleine Lune haute écrase le contraste entre un
 * ciel urbain et un ciel rural (le déplacement perd de la valeur) ; une Lune
 * couchée n'a aucun effet. La valeur mpsas AFFICHÉE reste celle de l'atlas,
 * jamais modifiée (voir la distinction dans l'UI).
 *
 *   quality(h) = 100 × (0.65 · lightScore(mpsas_eff) + 0.35 · météo(h))
 *
 * La « meilleure fenêtre » est la plage contiguë autour de la meilleure heure
 * dont la qualité reste à ≤ 8 points du pic. La qualité de nuit d'un lieu est
 * la moyenne de sa meilleure fenêtre : c'est elle qui alimente la décision de
 * déplacement (on compare ce qui est réellement accessible cette nuit).
 *
 * Depuis le sprint 5, le CHOIX des heures tient aussi compte de la hauteur du
 * radiant (lib/astro/radiant.ts). La qualité RETOURNÉE reste celle du lieu
 * (skyglow + météo + lune) : le radiant est identique pour tous les spots à
 * cette échelle, il détermine le moment, pas l'endroit où aller.
 */

export const OBSERVATION_WEIGHTS = {
  skyBackground: 0.65,
  weather: 0.35,
} as const;

/** Fond de ciel imposé par une pleine Lune au zénith (mpsas). */
const MOON_FULL_ZENITH_MPSAS = 18.0;
/** Bornes de normalisation du fond de ciel (identiques à scoring.ts). */
const MPSAS_WORST = 17.5;
const MPSAS_BEST = 22.0;
/** mpsas supposé quand l'atlas n'a pas de donnée (ciel médiocre). */
const MPSAS_FALLBACK = 19.0;
/**
 * FENÊTRE UTILE. Une heure en fait partie si son classement atteint cette
 * fraction du meilleur de la nuit.
 *
 * Ce seuil était auparavant une tolérance absolue de 8 points, calibrée quand
 * elle s'appliquait à la qualité seule, dont l'amplitude nocturne dépasse
 * rarement 10 points. Depuis que le classement intègre la hauteur du radiant,
 * son amplitude atteint 45 à 63 points : la tolérance absolue découpait alors
 * des fenêtres ne captant qu'une médiane de 57 % de l'activité observable de
 * la nuit. Exprimée en fraction du pic, elle en capte 90 %.
 */
const USEFUL_WINDOW_RATIO = 0.6;
/**
 * PLATEAU. Les heures dont le classement reste à cette fraction du pic sont
 * pratiquement équivalentes : annoncer une heure unique serait une fausse
 * précision, on annonce alors une plage.
 */
const PEAK_PLATEAU_RATIO = 0.95;
/** Pénalité météo si pluie sur l'heure (> 0.1 mm). */
const RAIN_PENALTY = 0.4;

export interface ObservationWindow {
  /** "HH:MM" locales. La fin est exclusive (fin de la dernière bonne heure). */
  start: string;
  end: string;
  /** Qualité moyenne 0–100 sur la fenêtre. */
  quality: number;
  /** Couverture nuageuse moyenne (%) sur la fenêtre. */
  meanCloudCover: number;
  /** La fenêtre couvre-t-elle (presque) toute la nuit analysée ? */
  wholeNight: boolean;
  /** Heure locale du meilleur moment ("HH:MM"), au sein de la fenêtre. */
  peak: string;
  /**
   * Fin du plateau du pic quand plusieurs heures sont équivalentes, sinon
   * identique à `peak`. Évite d'annoncer une heure précise sans fondement.
   */
  peakEnd: string;
  /** Aucune heure n'atteint l'obscurité astronomique requise. */
  noAstronomicalNight: boolean;
  /** Ce qui explique l'amélioration entre le début de la fenêtre et le pic. */
  improvement: "radiant" | "conditions" | "mixed" | "none";
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

function effectiveMpsas(siteMpsas: number, moonImpact: number): number {
  const lSite = Math.pow(10, -0.4 * siteMpsas);
  const lMoon = moonImpact * Math.pow(10, -0.4 * MOON_FULL_ZENITH_MPSAS);
  return -2.5 * Math.log10(lSite + lMoon);
}

function hourQuality(
  siteMpsas: number,
  hour: WeatherHour,
  moonImpact: number
): number {
  const eff = effectiveMpsas(siteMpsas, moonImpact);
  const lightScore = clamp01((eff - MPSAS_WORST) / (MPSAS_BEST - MPSAS_WORST));
  const weatherScore = clamp01(
    1 - hour.cloudCover / 100 - (hour.precipitation > 0.1 ? RAIN_PENALTY : 0)
  );
  return (
    100 *
    (OBSERVATION_WEIGHTS.skyBackground * lightScore +
      OBSERVATION_WEIGHTS.weather * weatherScore)
  );
}

function hhmm(isoLocal: string): string {
  return isoLocal.slice(11, 16);
}

function endOfHour(isoLocal: string): string {
  const h = (parseInt(isoLocal.slice(11, 13), 10) + 1) % 24;
  return `${String(h).padStart(2, "0")}:00`;
}

/**
 * AUDIT UNIQUEMENT. Recalcule les mêmes valeurs horaires que
 * `bestObservingWindow`, pour les rendre observables sans toucher au résultat.
 */
export function auditHours(
  siteMpsas: number | null,
  hours: WeatherHour[],
  moonImpacts: number[],
  radiantFactors?: number[]
): {
  time: string;
  quality: number;
  ranked: number;
  cloudCover: number;
  precipitation: number;
  moonImpact: number;
  radiantFactor: number;
}[] {
  const mpsas = siteMpsas !== null && siteMpsas > 0 ? siteMpsas : MPSAS_FALLBACK;
  return hours.map((hour, i) => {
    const q = hourQuality(mpsas, hour, moonImpacts[i] ?? 0);
    const rf = radiantFactors?.[i] ?? 1;
    return {
      time: hhmm(hour.time),
      quality: +q.toFixed(1),
      ranked: +(q * (0.25 + 0.75 * rf)).toFixed(1),
      cloudCover: hour.cloudCover,
      precipitation: hour.precipitation,
      moonImpact: +(moonImpacts[i] ?? 0).toFixed(3),
      radiantFactor: +rf.toFixed(3),
    };
  });
}

/**
 * Calcule la meilleure fenêtre d'observation d'un lieu pour la nuit.
 * `hours` et `moonImpacts` sont alignés (mêmes indices, heures locales).
 */
export function bestObservingWindow(
  siteMpsas: number | null,
  hours: WeatherHour[],
  moonImpacts: number[],
  /** Part de l'activité accessible par heure (hauteur du radiant), 0 à 1. */
  radiantFactors?: number[],
  /**
   * Obscurité astronomique par heure, séparée du radiant : un radiant sous
   * l'horizon et une nuit qui ne tombe jamais sont deux situations
   * différentes, qui appellent deux messages différents.
   */
  darknessFactors?: number[]
): ObservationWindow {
  if (hours.length === 0) {
    return {
      start: "22:00",
      end: "05:00",
      quality: 0,
      meanCloudCover: 100,
      wholeNight: true,
      peak: "02:00",
      peakEnd: "02:00",
      noAstronomicalNight: false,
      improvement: "none",
    };
  }
  const mpsas = siteMpsas !== null && siteMpsas > 0 ? siteMpsas : MPSAS_FALLBACK;

  const qualities = hours.map((hour, i) =>
    hourQuality(mpsas, hour, moonImpacts[i] ?? 0)
  );
  // Classement des heures : la qualité du ciel pondérée par la part de
  // l'activité réellement accessible. Une heure au radiant sous l'horizon
  // ne peut pas être la meilleure, même sous un ciel parfait.
  const ranked = radiantFactors
    ? qualities.map((q, i) => q * (0.25 + 0.75 * (radiantFactors[i] ?? 1)))
    : qualities;
  let peak = 0;
  for (let i = 1; i < ranked.length; i++) {
    if (ranked[i] > ranked[peak]) peak = i;
  }

  // Aucune heure assez sombre : il n'y a pas de nuit astronomique, et donc
  // aucune fenêtre à recommander (hautes latitudes en été). À ne pas confondre
  // avec un radiant sous l'horizon, qui se lit sur le facteur radiant.
  const darkEnough = darknessFactors
    ? darknessFactors.some((f) => (f ?? 0) > 0)
    : true;

  const seuil = ranked[peak] * USEFUL_WINDOW_RATIO;
  let start = peak;
  let end = peak;
  while (start > 0 && ranked[start - 1] >= seuil) start--;
  while (end < ranked.length - 1 && ranked[end + 1] >= seuil) end++;

  const slice = qualities.slice(start, end + 1);
  const cloudSlice = hours.slice(start, end + 1);

  // Plateau du pic : les heures suivantes qui restent pratiquement aussi bonnes.
  let peakEnd = peak;
  while (
    peakEnd < ranked.length - 1 &&
    ranked[peakEnd + 1] >= ranked[peak] * PEAK_PLATEAU_RATIO
  ) {
    peakEnd++;
  }

  // Ce qui explique l'amélioration entre le début de la fenêtre et le pic :
  // la géométrie de la pluie, ou les conditions du ciel. Dire « les conditions
  // s'améliorent » quand seul le radiant monte serait faux.
  const gainQualite = qualities[peak] - qualities[start];
  const gainFacteur = radiantFactors
    ? (radiantFactors[peak] ?? 1) - (radiantFactors[start] ?? 1)
    : 0;
  let improvement: ObservationWindow["improvement"] = "none";
  if (peak > start) {
    const parQualite = Math.abs(gainQualite) >= 4;
    const parFacteur = gainFacteur >= 0.15;
    if (parQualite && parFacteur) improvement = "mixed";
    else if (parFacteur) improvement = "radiant";
    else if (parQualite && gainQualite > 0) improvement = "conditions";
  }

  return {
    start: hhmm(hours[start].time),
    end: endOfHour(hours[end].time),
    quality: Math.round(slice.reduce((a, b) => a + b, 0) / slice.length),
    meanCloudCover: Math.round(
      cloudSlice.reduce((a, h) => a + h.cloudCover, 0) / cloudSlice.length
    ),
    wholeNight: end - start >= hours.length - 2,
    peak: hhmm(hours[peak].time),
    peakEnd: hhmm(hours[peakEnd].time),
    noAstronomicalNight: darkEnough === false,
    improvement,
  };
}
