/**
 * Pluies de météores.
 *
 * Source primaire : International Meteor Organization, 2026 Meteor Shower
 * Calendar (IMO INFO 3-25), fiche « Perseids 007PER » :
 *   Active: July 17 to August 24
 *   Maximum: August 13, 02h to 04h UT (node at solar longitude 140.0 to 140.1)
 *   ZHR = 100 ; Radiant: alpha = 48 deg, delta = +58 deg
 *   V-infinity = 59 km/s ; population index r = 2.2
 * Le calendrier note aussi que le maximum large observé historiquement
 * s'étend, pour 2026, du 12 août 21h UT au 13 août 09h UT.
 *
 * La dérive du radiant est publiée par l'IMO en table 6. Les valeurs
 * retenues ici sont les valeurs usuelles pour les Perséides et restent une
 * approximation : sur une nuit autour du maximum, leur effet sur la hauteur
 * du radiant est inférieur au degré, donc négligeable devant l'incertitude
 * du modèle. La structure existe pour accueillir des valeurs précises et
 * d'autres pluies plus tard.
 */

export interface MeteorShowerEvent {
  id: string;
  /** Ascension droite du radiant au maximum, en degrés (J2000). */
  radiantRa: number;
  /** Déclinaison du radiant au maximum, en degrés (J2000). */
  radiantDec: number;
  /** Dérive quotidienne du radiant, en degrés par jour. */
  radiantDrift: { ra: number; dec: number };
  /** Instant de référence du maximum (UTC). */
  peak: string;
  /**
   * Maximum large publié par l'IMO (UTC), quand le calendrier en donne un.
   * Sert à décider quelle nuit locale mérite d'être appelée « la nuit du
   * maximum » : l'instant seul ne suffit pas, une nuit dure sept heures.
   */
  peakFrom?: string;
  peakTo?: string;
  /** Période d'activité (UTC). */
  activeFrom: string;
  activeTo: string;
  /** Taux horaire zénithal au maximum, à titre documentaire. */
  zhr: number;
  /** Indice de population, à titre documentaire. */
  populationIndex: number;
  source: string;
}

export const METEOR_SHOWERS: Record<string, MeteorShowerEvent> = {
  perseids: {
    id: "perseids",
    radiantRa: 48,
    radiantDec: 58,
    radiantDrift: { ra: 1.4, dec: 0.25 },
    peak: "2026-08-13T03:00:00Z",
    peakFrom: "2026-08-12T21:00:00Z",
    peakTo: "2026-08-13T09:00:00Z",
    activeFrom: "2026-07-17T00:00:00Z",
    activeTo: "2026-08-24T23:59:00Z",
    zhr: 100,
    populationIndex: 2.2,
    source: "IMO 2026 Meteor Shower Calendar (007PER)",
  },
};

/** Événement courant. Un seul pour l'instant, par décision de périmètre. */
export const CURRENT_SHOWER = METEOR_SHOWERS.perseids;

/** Position du radiant à une date donnée, dérive appliquée depuis le maximum. */
export function radiantAt(
  shower: MeteorShowerEvent,
  date: Date
): { ra: number; dec: number } {
  const days =
    (date.getTime() - new Date(shower.peak).getTime()) / (24 * 3600 * 1000);
  return {
    ra: shower.radiantRa + shower.radiantDrift.ra * days,
    dec: shower.radiantDec + shower.radiantDrift.dec * days,
  };
}
