import {
  azimuthToCardinal,
  equatorialToHorizontal,
  type CardinalPoint,
} from "@/lib/astro/horizontal";
import { radiantAt, type MeteorShowerEvent } from "@/lib/events/showers";

/**
 * Visibilité d'une pluie de météores en fonction de la hauteur de son radiant.
 *
 * L'IMO calcule le taux zénithal horaire par
 *   ZHR = (cF · N · r^(6.5 − LM)) / (T · sin hR)
 * où hR est la hauteur du radiant. Le taux réellement observé N est donc
 * proportionnel à sin(hR) : c'est cette relation, et non un palier arbitraire,
 * qui est utilisée ici. Sous l'horizon, aucun météore de la pluie n'est
 * observable. L'IMO écarte par ailleurs en pratique les observations dont le
 * radiant est sous 20 degrés environ, seuil retenu ici pour qualifier une
 * période de peu favorable (sans jamais annuler brutalement le facteur).
 *
 * Ce facteur ne dit rien du nombre absolu de météores : il exprime la part de
 * l'activité géométriquement accessible à un instant donné.
 *
 * SPRINT 7.1 — une direction de regard calculée a été retirée d'ici.
 * Elle ajoutait 40 degrés à l'AZIMUT du radiant pour en déduire un point
 * cardinal impératif. Deux erreurs :
 *
 * 1. Un décalage d'azimut n'est pas un écart angulaire. Entre deux directions
 *    de hauteurs h1 et h2, l'écart vrai vaut
 *      cos θ = sin h1 · sin h2 + cos h1 · cos h2 · cos Δaz
 *    Depuis le Nord de la France, ces 40 degrés d'azimut donnaient un écart
 *    réel allant de 39,6° à 22 h à 27,7° à 4 h : la consigne dérivait avec la
 *    hauteur du radiant, sans que rien ne la contrôle.
 * 2. Aucune source ne prescrit une direction cardinale unique. L'IMO conseille
 *    de placer le radiant en bord de champ, à 20 à 40 degrés, et de centrer le
 *    regard entre 50 et 70 degrés de hauteur ; l'AMS parle d'environ 30 degrés
 *    du radiant et 45 degrés de hauteur, et rappelle que les météores peuvent
 *    apparaître partout, l'essentiel étant un ciel sombre et dégagé.
 *
 * Le radiant reste calculé : il décide du meilleur créneau et se rapporte à
 * l'utilisateur comme origine apparente, jamais comme cible de visée.
 */

export const RADIANT_MODEL = {
  /** En dessous, l'observation est considérée comme peu favorable (usage IMO). */
  lowAltitudeDeg: 20,
} as const;

export interface RadiantState {
  altitude: number;
  azimuth: number;
  cardinal: CardinalPoint;
  /** Part de l'activité géométriquement accessible, 0 à 1. */
  factor: number;
  /** Radiant sous l'horizon : la pluie n'est pas observable. */
  belowHorizon: boolean;
  /** Radiant bas : observable, mais nettement moins favorable. */
  low: boolean;
}

export function radiantState(
  shower: MeteorShowerEvent,
  lat: number,
  lon: number,
  date: Date
): RadiantState {
  const { ra, dec } = radiantAt(shower, date);
  const { altitude, azimuth } = equatorialToHorizontal(ra, dec, lat, lon, date);
  const factor = altitude <= 0 ? 0 : Math.sin((altitude * Math.PI) / 180);
  return {
    altitude,
    azimuth,
    cardinal: azimuthToCardinal(azimuth),
    factor,
    belowHorizon: altitude <= 0,
    low: altitude > 0 && altitude < RADIANT_MODEL.lowAltitudeDeg,
  };
}
