import type {
  Coordinates,
  Decision,
  Recommendation,
  RecommendationRole,
  SpotResult,
} from "@/types";
import { findDestinations, OPEN_SETTING_KINDS } from "@/lib/providers/places";
import { getRouteAccess, isReachable } from "@/lib/providers/routing";
import { skyRank } from "@/lib/sky-quality";

/**
 * Valeur du déplacement (Sprint 3.1, étendu 3.2).
 *
 * La qualité comparée est désormais la qualité de la MEILLEURE FENÊTRE de la
 * nuit (skyglow + météo horaire + lune horaire, lib/observation.ts) : on
 * compare ce qui est réellement accessible ici cette nuit avec ce qui est
 * réellement accessible là-bas — une pleine Lune haute écrase l'écart de
 * skyglow, une Lune qui se couche tôt peut re-justifier un déplacement.
 *
 * STAY signifie « aucun déplacement identifié n'apporte assez de bénéfice » —
 * pas « ton point exact est parfait » (l'atlas a une résolution d'environ
 * 900 m ; l'éclairage direct local n'est pas mesuré).
 */

export const TRIP_VALUE_HEURISTICS = {
  /** Minutes de route justifiées par point de qualité gagné, selon la qualité de départ. */
  minutesPerPoint: [
    { minQuality: 80, k: 0.6 },
    { minQuality: 65, k: 1.0 },
    { minQuality: 40, k: 1.6 },
    { minQuality: 0, k: 2.2 },
  ],
  /** Bonus (min) si le déplacement fait sauter ≥ 2 rangs de ciel vers ≥ rang 4. */
  rankJumpBonusMinutes: 15,
  /** Gain minimal (points) pour envisager un déplacement lointain / local. */
  minGainFar: 8,
  minGainLocal: 5,
  /** Trajet local : le ciel doit y être perceptiblement plus sombre (≈ ×1.45). */
  minLocalMpsasDelta: 0.4,
  /** Un trajet est « local » en dessous de ce seuil estimé. */
  localTripMinutes: 22,
  /** Estimation minutes = base + km × facteur (~55 km/h, calibré sur OSRM). */
  tripEstimate: { baseMinutes: 5, minutesPerKm: 1.1 },
  /** local_escape : au moins autant de minutes gagnées vs le compromis. */
  escapeSavingMinutes: 15,
  /**
   * Coût perçu réduit des trajets courts : sortir de la ville fait partie de
   * la sortie d'observation. Un trajet local vaut le coup dès que le gain
   * mesuré est réel (≥ minGainLocal), sans exiger une marge complète.
   */
  localCostDiscount: 0.5,
  /** best_sky : surcroît de noirceur minimal (mag/arcsec²) et tolérance de justification. */
  bestSkyMinMpsasDelta: 0.25,
  bestSkyJustifyTolerance: 0.6,
  /** Carte info en mode STAY : surcroît de noirceur minimal (≈ ratio 2×). */
  stayInfoMpsasDelta: 0.75,
  /**
   * BETTER LOCAL SETTING (mode STAY) : lieu proche au ciel régional similaire
   * mais au cadre plus adapté (espace ouvert, loin des éclairages directs).
   * Jamais présenté comme « ciel plus sombre » — la valeur est le cadre.
   */
  localSetting: {
    /** Trajet maximal estimé (min). */
    maxMinutes: 22,
    /** La zone candidate ne doit pas dégrader le ciel (mpsas ≥ actuel − 0.1). */
    maxZoneSkyLoss: 0.1,
    /** Le POI résolu ne doit pas dégrader le ciel (mpsas ≥ actuel − 0.15). */
    maxDestSkyLoss: 0.15,
    /** Nombre de zones candidates résolues (la première avec POI ouvert gagne). */
    candidates: 1,
  },
  /** Badge « ça vaut le trajet » : justification ≥ 1.4 × minutes. */
  strongWorthFactor: 1.4,
} as const;

const H = TRIP_VALUE_HEURISTICS;

function estimateMinutes(km: number): number {
  return Math.round(H.tripEstimate.baseMinutes + km * H.tripEstimate.minutesPerKm);
}

function coefficient(currentQuality: number): number {
  for (const { minQuality, k } of H.minutesPerPoint) {
    if (currentQuality >= minQuality) return k;
  }
  return H.minutesPerPoint[H.minutesPerPoint.length - 1].k;
}

interface Assessed {
  spot: SpotResult;
  gain: number;
  estMinutes: number;
  justified: number;
  /** Trajet court (≤ localTripMinutes) : coût perçu réduit. */
  isLocal: boolean;
  /** Marge de justification au coût perçu (> 0 = ça vaut le coup). */
  margin: number;
}

function assess(spot: SpotResult, current: SpotResult): Assessed {
  const gain = spot.scoring.quality - current.scoring.quality;
  const estMinutes = estimateMinutes(spot.distanceKm);
  const isLocal = estMinutes <= H.localTripMinutes;
  const currentRank = skyRank(current.light.mpsas > 0 ? current.light : null);
  const candidateRank = skyRank(spot.light.mpsas > 0 ? spot.light : null);
  let justified = Math.max(0, gain) * coefficient(current.scoring.quality);
  if (candidateRank >= 4 && candidateRank - currentRank >= 2) {
    justified += H.rankJumpBonusMinutes;
  }
  const perceivedCost = estMinutes * (isLocal ? H.localCostDiscount : 1);
  return { spot, gain, estMinutes, justified, isLocal, margin: justified - perceivedCost };
}

function haversineKm(a: Coordinates, b: Coordinates): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function samePlace(a: SpotResult, b: SpotResult): boolean {
  return haversineKm(a, b) < 3;
}

/** Élimination des dominés : un spot aussi loin ou plus mais pas meilleur. */
function paretoFront(assessed: Assessed[]): Assessed[] {
  return assessed.filter(
    (a) =>
      !assessed.some(
        (b) =>
          b !== a &&
          b.estMinutes <= a.estMinutes &&
          b.spot.scoring.quality >= a.spot.scoring.quality &&
          (b.estMinutes < a.estMinutes ||
            b.spot.scoring.quality > a.spot.scoring.quality)
      )
  );
}


/**
 * AUDIT UNIQUEMENT. Expose l'évaluation de chaque candidat telle que `decide()`
 * la calcule, sans rien changer au comportement : mêmes `assess` et
 * `paretoFront`, simplement rendus observables. Sert au mode diagnostic pour
 * reconstruire les fronts de Pareto et le rendement marginal du trajet.
 */
export function auditCandidates(
  candidates: SpotResult[],
  current: SpotResult
): {
  lat: number;
  lon: number;
  quality: number;
  mpsas: number;
  distanceKm: number;
  gain: number;
  estMinutes: number;
  justified: number;
  margin: number;
  isLocal: boolean;
  onParetoFront: boolean;
}[] {
  const assessed = candidates.map((spot) => assess(spot, current));
  const front = new Set(paretoFront(assessed));
  return assessed.map((a) => ({
    lat: a.spot.lat,
    lon: a.spot.lon,
    quality: a.spot.scoring.quality,
    mpsas: a.spot.light.mpsas,
    distanceKm: Math.round(haversineKm(current, a.spot)),
    gain: +a.gain.toFixed(1),
    estMinutes: a.estMinutes,
    justified: +a.justified.toFixed(2),
    margin: +a.margin.toFixed(2),
    isLocal: a.isLocal,
    onParetoFront: front.has(a),
  }));
}

export interface Selection {
  decision: Decision;
  picks: { role: RecommendationRole; assessed: Assessed }[];
}

export function decide(candidates: SpotResult[], current: SpotResult): Selection {
  const front = paretoFront(candidates.map((spot) => assess(spot, current)));
  const worth = front
    .filter((a) => {
      if (a.margin < 0) return false;
      if (!a.isLocal) return a.gain >= H.minGainFar;
      // Local : gain mesurable ET noirceur perceptiblement meilleure — on
      // n'envoie pas quelqu'un à 10 min pour un ciel quasi identique.
      return (
        a.gain >= H.minGainLocal &&
        (a.spot.light.mpsas <= 0 ||
          current.light.mpsas <= 0 ||
          a.spot.light.mpsas - current.light.mpsas >= H.minLocalMpsasDelta)
      );
    })
    .sort((a, b) => b.margin - a.margin);

  if (worth.length === 0) {
    const picks: Selection["picks"] = [];

    // BETTER LOCAL SETTING : zones proches au ciel similaire ou meilleur —
    // la résolution POI décidera si un vrai cadre ouvert existe (sinon drop).
    const localZones = front
      .filter(
        (a) =>
          a.estMinutes <= H.localSetting.maxMinutes &&
          a.spot.light.mpsas > 0 &&
          current.light.mpsas > 0 &&
          a.spot.light.mpsas >= current.light.mpsas - H.localSetting.maxZoneSkyLoss
      )
      .sort(
        (a, b) =>
          a.estMinutes - b.estMinutes || b.spot.light.mpsas - a.spot.light.mpsas
      )
      .slice(0, H.localSetting.candidates);
    for (const zone of localZones) {
      picks.push({ role: "local_setting", assessed: zone });
    }

    // À titre d'information : le meilleur ciel atteignable, si nettement plus sombre.
    const darkest = [...front]
      .filter((a) => a.spot.light.mpsas >= current.light.mpsas + H.stayInfoMpsasDelta)
      .sort((a, b) => b.spot.light.mpsas - a.spot.light.mpsas)[0];
    if (darkest) picks.push({ role: "best_sky", assessed: darkest });

    return { decision: "stay", picks };
  }

  const picks: { role: RecommendationRole; assessed: Assessed }[] = [];
  const balanced = worth[0];
  picks.push({ role: "balanced", assessed: balanced });

  // Sortie locale : nettement moins de route pour un gain réel.
  const escape = worth
    .filter(
      (a) =>
        !samePlace(a.spot, balanced.spot) &&
        a.estMinutes <= balanced.estMinutes - H.escapeSavingMinutes
    )
    .sort((a, b) => a.estMinutes - b.estMinutes)[0];
  if (escape) picks.push({ role: "local_escape", assessed: escape });

  // Meilleur ciel : nettement plus sombre que le compromis, tolérance assumée.
  const bestSky = front
    .filter(
      (a) =>
        a.spot.light.mpsas >= balanced.spot.light.mpsas + H.bestSkyMinMpsasDelta &&
        a.gain >= H.minGainFar &&
        a.justified >= H.bestSkyJustifyTolerance * a.estMinutes &&
        picks.every((p) => !samePlace(p.assessed.spot, a.spot))
    )
    .sort((a, b) => b.spot.light.mpsas - a.spot.light.mpsas)[0];
  if (bestSky) picks.push({ role: "best_sky", assessed: bestSky });

  return { decision: "move", picks };
}

/**
 * Rapport de luminance du fond de ciel vs position actuelle : l'écart de
 * mpsas est logarithmique, 10^(0.4·Δ) donne le vrai rapport. Retourné
 * uniquement à partir de ×1.5 (en dessous, pas parlant).
 */
export function improvementRatio(
  destMpsas: number | null,
  currentMpsas: number
): number | null {
  if (destMpsas === null || destMpsas <= 0 || currentMpsas <= 0) return null;
  const ratio = Math.pow(10, 0.4 * (destMpsas - currentMpsas));
  if (ratio < 1.5) return null;
  return ratio >= 3 ? Math.round(ratio) : Math.round(ratio * 10) / 10;
}

/** Construit les recommandations finales : destinations réelles + trajets. */
export async function buildRecommendations(
  user: Coordinates,
  selection: Selection,
  current: SpotResult
): Promise<Recommendation[]> {
  const { picks } = selection;
  if (picks.length === 0) return [];

  const destinations = await findDestinations(
    picks.map(({ role, assessed }) => ({
      zone: { lat: assessed.spot.lat, lon: assessed.spot.lon },
      zoneMpsas: assessed.spot.light.mpsas > 0 ? assessed.spot.light.mpsas : null,
      wantOpen: role === "local_setting",
    }))
  );

  // Le lieu résolu n'est pas le centre de la zone : un POI peut se trouver à
  // plusieurs kilomètres. Il repasse donc le garde-fou d'accessibilité, sinon
  // on aurait validé une zone pour proposer un point jamais vérifié.
  const { access } = await getRouteAccess(user, destinations);
  const drivingMinutes = access.map((a) => a.minutes);

  const built = picks.map(({ role, assessed }, i) => {
    const destination = destinations[i];
    const { spot } = assessed;
    // Le ciel affiché est celui du lieu exact quand on le connaît.
    const light =
      destination.mpsas !== null
        ? { ...spot.light, mpsas: destination.mpsas }
        : spot.light;
    const reco: Recommendation = {
      role,
      destination,
      distanceKm: Math.round(haversineKm(user, destination)),
      drivingMinutes: drivingMinutes[i],
      weather: spot.weather,
      light,
      skyRank: skyRank(light.mpsas > 0 ? light : null),
      quality: spot.scoring.quality,
      worthiness:
        assessed.justified >= H.strongWorthFactor * assessed.estMinutes
          ? "strong"
          : "fair",
      window: spot.window,
      improvementRatio: improvementRatio(
        light.mpsas > 0 ? light.mpsas : null,
        current.light.mpsas
      ),
    };
    if (role === "local_setting") {
      reco.settingConfidence = OPEN_SETTING_KINDS.has(destination.kind)
        ? "high"
        : "medium";
    }
    return reco;
  });

  // BETTER LOCAL SETTING : ne garder que le premier lieu réellement probant —
  // un POI identifié (jamais une zone estimée), sans dégradation du ciel, et
  // pour un simple parking (confiance medium) un ciel au moins équivalent.
  const isValidSetting = (r: Recommendation): boolean => {
    if (r.destination.confidence !== "poi") return false;
    if (r.light.mpsas <= 0 || current.light.mpsas <= 0) return false;
    const minMpsas =
      r.settingConfidence === "high"
        ? current.light.mpsas - H.localSetting.maxDestSkyLoss
        : current.light.mpsas;
    return r.light.mpsas >= minMpsas;
  };
  let settingKept = false;
  return built.filter((r, i) => {
    // Aucun « Y aller » vers un point que la route n'atteint pas.
    if (!isReachable(access[i])) return false;
    if (r.role !== "local_setting") return true;
    if (settingKept || !isValidSetting(r)) return false;
    settingKept = true;
    return true;
  });
}
