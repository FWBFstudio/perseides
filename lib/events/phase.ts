/**
 * CYCLE DE VIE D'UNE PLUIE DE MÉTÉORES.
 *
 * Une pluie n'est pas un interrupteur. Elle monte, culmine, décline, s'éteint.
 * Ce module traduit les paramètres publiés par l'IMO en un état qualitatif,
 * et rien de plus : aucune courbe d'intensité n'est fabriquée, parce que le
 * calendrier n'en publie pas. Annoncer « il reste 63 % d'activité » serait une
 * précision inventée.
 *
 * L'état décrit l'ÉVÉNEMENT, pas le ciel de l'utilisateur. Savoir que les
 * Perséides sont actives ne dit pas qu'elles seront visibles ce soir depuis
 * Sydney : c'est la page de résultats qui tranche localement, à partir du
 * radiant, de l'obscurité et de la météo.
 */

import type { MeteorShowerEvent } from "./showers";
import {
  localHour,
  NIGHT_END_HOUR,
  NIGHT_START_HOUR,
} from "@/lib/providers/weather";

export type ShowerPhase =
  /** Avant la période d'activité. */
  | "upcoming"
  /** Active, avant la nuit du maximum. */
  | "rising"
  /** La nuit du maximum, au sens de l'observateur. */
  | "peak"
  /** Active, après la nuit du maximum. */
  | "fading"
  /** Période d'activité terminée. */
  | "ended";

export interface ShowerStatus {
  phase: ShowerPhase;
  /**
   * Nuits entières restant avant celle du maximum, jamais négatif et jamais
   * fabriqué : renseigné seulement en phase `rising`, où la date du maximum
   * est connue et la soustraction a un sens.
   */
  nightsToPeak: number | null;
  /** Soirée de référence de la nuit d'observation courante (AAAA-MM-JJ local). */
  night: string;
  /** Soirée de la nuit du maximum, dans le même repère. */
  peakNight: string;
}

/**
 * Décalage du fuseau à un instant donné, en millisecondes.
 * Intl est la seule source fiable ici : les règles d'heure d'été changent, une
 * table codée en dur vieillirait en silence.
 */
function offsetMs(timeZone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const p = (type: string) =>
    Number(parts.find((x) => x.type === type)?.value ?? "0");
  const commeUtc = Date.UTC(
    p("year"),
    p("month") - 1,
    p("day"),
    p("hour"),
    p("minute"),
    p("second")
  );
  return commeUtc - at.getTime();
}

/**
 * Instant absolu d'une heure murale locale.
 *
 * Deux passes : la première estime le décalage à partir d'une supposition, la
 * seconde le corrige si cette supposition tombait de l'autre côté d'un
 * changement d'heure. Sans elle, une nuit de bascule serait décalée d'une heure.
 */
export function localToUtc(
  timeZone: string,
  annee: number,
  mois: number,
  jour: number,
  heure: number
): Date {
  const naif = Date.UTC(annee, mois - 1, jour, heure);
  let instant = new Date(naif - offsetMs(timeZone, new Date(naif)));
  instant = new Date(naif - offsetMs(timeZone, instant));
  return instant;
}

/** Date civile locale (AAAA-MM-JJ) d'un instant. */
function localDate(timeZone: string, at: Date): string {
  return new Intl.DateTimeFormat("fr-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

function decoupe(date: string): [number, number, number] {
  const [a, m, j] = date.split("-").map(Number);
  return [a, m, j];
}

/** Bornes absolues de la nuit dont la soirée tombe à cette date locale. */
function bornesDeLaNuit(
  timeZone: string,
  soiree: string
): { start: Date; end: Date } {
  const [a, m, j] = decoupe(soiree);
  const start = localToUtc(timeZone, a, m, j, NIGHT_START_HOUR);
  const lendemain = new Date(Date.UTC(a, m - 1, j) + 24 * 3600 * 1000);
  return {
    start,
    end: localToUtc(
      timeZone,
      lendemain.getUTCFullYear(),
      lendemain.getUTCMonth() + 1,
      lendemain.getUTCDate(),
      NIGHT_END_HOUR
    ),
  };
}

/**
 * Soirée de référence de la nuit en cours.
 *
 * Reprise du Sprint 8.3 : une nuit va de 22 h à 5 h et traverse minuit, donc la
 * date civile ne l'identifie pas. Consulté à 3 h du matin, on est encore dans
 * la nuit commencée la veille.
 */
function soireeCourante(timeZone: string, now: Date): string {
  // localHour vient de weather.ts et reste la seule définition de l'heure
  // locale : `fr-FR` rend « 03 h », que Number() transforme en NaN.
  const encoreDansLaNuit = localHour(timeZone, now) <= NIGHT_END_HOUR;
  return localDate(
    timeZone,
    new Date(now.getTime() - (encoreDansLaNuit ? 24 * 3600 * 1000 : 0))
  );
}

/** Nombre de nuits entières entre deux soirées de référence. */
function ecartEnNuits(de: string, a: string): number {
  const [a1, m1, j1] = decoupe(de);
  const [a2, m2, j2] = decoupe(a);
  return Math.round(
    (Date.UTC(a2, m2 - 1, j2) - Date.UTC(a1, m1 - 1, j1)) / (24 * 3600 * 1000)
  );
}

/**
 * NUIT DU MAXIMUM. La question n'est pas « quand tombe l'instant du maximum »
 * mais « quel soir faut-il sortir ».
 *
 * Le maximum 2026 est daté du 13 août 02 h à 04 h UT, avec un maximum large
 * publié du 12 août 21 h UT au 13 août 09 h UT. Deux nuits locales encadrent
 * cet intervalle : celle qui commence la veille du maximum et celle qui
 * commence le jour même. On retient celle qui recoupe le maximum large, et la
 * plus longuement quand les deux le recoupent.
 *
 * Là où le maximum tombe en plein jour, aucune des deux ne le recoupe : à
 * Tokyo, 03 h UT est midi passé. On retient alors la nuit dont le milieu est le
 * plus proche du maximum. Cette convention est ce qui évite d'annoncer un pic
 * un soir où il est déjà loin, ou de ne jamais l'annoncer du tout.
 */
function nuitDuMaximum(shower: MeteorShowerEvent, timeZone: string): string {
  const peak = new Date(shower.peak);
  const debutLarge = new Date(shower.peakFrom ?? shower.peak);
  const finLarge = new Date(shower.peakTo ?? shower.peak);

  const jourDuMax = localDate(timeZone, peak);
  const [a, m, j] = decoupe(jourDuMax);
  const veille = localDate(
    timeZone,
    new Date(Date.UTC(a, m - 1, j) - 12 * 3600 * 1000)
  );

  const candidates = [veille, jourDuMax].map((soiree) => {
    const { start, end } = bornesDeLaNuit(timeZone, soiree);
    const recouvrement =
      Math.min(end.getTime(), finLarge.getTime()) -
      Math.max(start.getTime(), debutLarge.getTime());
    const milieu = (start.getTime() + end.getTime()) / 2;
    return {
      soiree,
      recouvrement: Math.max(0, recouvrement),
      distance: Math.abs(milieu - peak.getTime()),
    };
  });

  const [meilleure] = candidates.sort(
    (x, y) =>
      y.recouvrement - x.recouvrement || x.distance - y.distance
  );
  return meilleure.soiree;
}

/**
 * Jour d'une date ISO, écrit en toutes lettres. Les dates de l'événement sont
 * publiées en UTC et se lisent comme des jours de calendrier : elles sont donc
 * formatées en UTC, sans quoi un serveur à l'ouest afficherait la veille.
 */
export function formatDay(iso: string, lang: "fr" | "en"): string {
  const d = new Date(iso);
  const jour = d.getUTCDate();
  const mois = new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", {
    timeZone: "UTC",
    month: "long",
  }).format(d);
  // « 1er août » en français, « 1 August » en anglais.
  const numero = lang === "fr" && jour === 1 ? "1er" : String(jour);
  return `${numero} ${mois}`;
}

/**
 * Nuit du maximum, telle qu'on la nomme : « dans la nuit du 12 au 13 août ».
 * Une nuit porte deux dates, et n'en donner qu'une laisse le lecteur deviner
 * s'il doit sortir ce soir ou le lendemain.
 */
export function formatNight(soiree: string, lang: "fr" | "en"): string {
  const [a, m, j] = decoupe(soiree);
  const veille = new Date(Date.UTC(a, m - 1, j));
  const lendemain = new Date(veille.getTime() + 24 * 3600 * 1000);
  const memeMois = veille.getUTCMonth() === lendemain.getUTCMonth();
  const premier = lang === "fr" && j === 1 ? "1er" : String(j);

  if (lang === "fr") {
    const debut = memeMois
      ? premier
      : formatDay(veille.toISOString(), "fr");
    return `dans la nuit du ${debut} au ${formatDay(lendemain.toISOString(), "fr")}`;
  }
  const debut = memeMois ? String(j) : formatDay(veille.toISOString(), "en");
  return `on the night of ${debut} to ${formatDay(lendemain.toISOString(), "en")}`;
}

/**
 * État de l'événement pour un fuseau donné.
 *
 * Le fuseau ne sert qu'à situer la nuit d'observation : c'est ce qui évite de
 * dire « le pic est passé » à quelqu'un encore dehors dans la nuit du maximum.
 * L'état reste celui de l'événement, pas un pronostic local.
 */
export function showerStatus(
  shower: MeteorShowerEvent,
  timeZone: string,
  now = new Date()
): ShowerStatus {
  const night = soireeCourante(timeZone, now);
  const peakNight = nuitDuMaximum(shower, timeZone);

  /**
   * La période d'activité est publiée en jours de calendrier, pas en instants :
   * « du 17 juillet au 24 août ». Une nuit appartient donc à la période quand
   * sa soirée y tombe. Comparer des instants ferait basculer la nuit du 16 au
   * 17 juillet du côté actif, parce qu'elle déborde de quelques heures sur le
   * 17, alors que personne ne dirait que les Perséides commencent le 16.
   */
  const premierSoir = shower.activeFrom.slice(0, 10);
  const dernierSoir = shower.activeTo.slice(0, 10);

  let phase: ShowerPhase;
  if (night < premierSoir) phase = "upcoming";
  else if (night > dernierSoir) phase = "ended";
  else {
    const ecart = ecartEnNuits(night, peakNight);
    phase = ecart > 0 ? "rising" : ecart < 0 ? "fading" : "peak";
  }

  return {
    phase,
    nightsToPeak: phase === "rising" ? ecartEnNuits(night, peakNight) : null,
    night,
    peakNight,
  };
}
