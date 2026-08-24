/**
 * SAISON DES PERSÉIDES : la source de vérité qui AUTORISE.
 *
 * Deux questions distinctes se posent sur la même période, et les confondre a
 * déjà produit un défaut : on pouvait encore déposer un vœu le lendemain de la
 * fin de la saison.
 *
 *   - « Que raconte-t-on à cet utilisateur ? » relève de `showerStatus`, qui
 *     dépend du fuseau du lecteur pour ne pas lui annoncer un maximum passé
 *     alors qu'il est encore dehors. C'est une décision ÉDITORIALE.
 *   - « Qu'a-t-on le droit de faire ? » relève de ce module. C'est une
 *     décision D'ACCÈS, elle est prise côté serveur et ne peut dépendre
 *     d'aucune valeur envoyée par le client, qui la falsifierait.
 *
 * Les deux lisent les MÊMES dates, celles de `CURRENT_SHOWER`. Aucune borne
 * n'est réécrite ici, et aucune ne doit l'être ailleurs.
 *
 * ⚠️ CE MODULE NE CONNAÎT QUE LES PERSÉIDES. Ce n'est pas un moteur de cycle de
 * vie multi-événements, et il ne doit pas le devenir dans ce sprint.
 */

import { CURRENT_SHOWER, type MeteorShowerEvent } from "@/lib/events/showers";
import { showerStatus } from "@/lib/events/phase";

export type SeasonState = "upcoming" | "active" | "ended";

/**
 * CONVENTION DE BORNES.
 *
 * L'IMO publie une période en JOURS DE CALENDRIER, « du 17 juillet au 24 août »,
 * pas en instants. `showerStatus` en tire la règle du projet : une nuit
 * appartient à la période quand sa SOIRÉE de référence y tombe, une nuit allant
 * de 22 h à 5 h et traversant donc minuit.
 *
 * Reste à choisir dans quel fuseau lire cette soirée, puisque le serveur n'en a
 * pas. La règle retenue :
 *
 *   la saison est ouverte tant qu'il existe AU MOINS UN endroit du monde où
 *   elle l'est.
 *
 * Les fuseaux habités s'étendent de UTC-12 à UTC+14. Il suffit donc d'interroger
 * les deux extrêmes : le plus en avance ouvre la saison, le plus en retard la
 * ferme. En pratique, la fenêtre de dépôt déborde de quatorze heures avant et de
 * douze heures après ce que voit un lecteur à Greenwich.
 *
 * Ce choix est délibérément GÉNÉREUX, et le sens de la générosité compte :
 * refuser un vœu à quelqu'un dont la nuit est encore en cours serait un vrai
 * défaut, alors qu'accepter un vœu douze heures après la dernière nuit du monde
 * n'en est pas un. Il garantit surtout un invariant, vérifié par les tests :
 *
 *   si l'interface d'un utilisateur, dans SON fuseau, dit que la saison est
 *   active, alors le serveur l'accepte.
 *
 * L'inverse serait le vrai défaut : une interface qui propose un geste que
 * l'API refuse.
 */
const PLUS_EN_AVANCE = "Etc/GMT-14"; // UTC+14. Les signes POSIX sont inversés.
const PLUS_EN_RETARD = "Etc/GMT+12"; // UTC-12.

export function seasonState(
  now = new Date(),
  shower: MeteorShowerEvent = CURRENT_SHOWER
): SeasonState {
  if (showerStatus(shower, PLUS_EN_RETARD, now).phase === "ended") return "ended";
  if (showerStatus(shower, PLUS_EN_AVANCE, now).phase === "upcoming") {
    return "upcoming";
  }
  return "active";
}

/**
 * Un vœu ne se dépose que pendant la saison.
 *
 * Règle produit, pas règle technique : le vœu appartient aux Perséides et ne
 * doit pas devenir un geste générique. Voir PRODUCT_DOCTRINE.md.
 */
export function wishSubmissionOpen(
  now = new Date(),
  shower: MeteorShowerEvent = CURRENT_SHOWER
): boolean {
  return seasonState(now, shower) === "active";
}

/**
 * Millésime de la saison, lu sur la date de fin plutôt qu'écrit à la main.
 * « Les vœux de 2026 » doit suivre les données, sans quoi le texte mentira dès
 * que les dates changeront.
 */
export function seasonYear(shower: MeteorShowerEvent = CURRENT_SHOWER): number {
  return Number(shower.activeTo.slice(0, 4));
}

/** Saison suivante, pour l'invitation à revenir. */
export function nextSeasonYear(
  shower: MeteorShowerEvent = CURRENT_SHOWER
): number {
  return seasonYear(shower) + 1;
}
