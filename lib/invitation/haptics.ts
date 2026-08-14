/**
 * RETOUR HAPTIQUE. Le grondement dans la main.
 *
 * ⚠️ `navigator.vibrate` n'existe pas sur Safari iOS. C'est une décision
 * d'Apple, pas un manque de la spécification : aucune API web ne permet
 * aujourd'hui de faire vibrer un iPhone depuis un site. Android Chrome et
 * Firefox l'implémentent depuis longtemps.
 *
 * Le code ci-dessous est donc réel et utile, mais il ne fera rien sur un
 * iPhone. Il ne lève pas d'erreur pour autant : l'absence d'API est traitée
 * comme un appareil silencieux, ce qu'elle est.
 *
 * Les motifs restent courts et rares. Une vibration continue pendant qu'on
 * regarde un objet serait une nuisance, pas une immersion.
 */

/** Vrai seulement là où l'API existe réellement. */
export function hapticsAvailable(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
}

function jouer(motif: number | number[]): void {
  if (!hapticsAvailable()) return;
  try {
    navigator.vibrate(motif);
  } catch {
    // Certains navigateurs refusent hors geste utilisateur : sans conséquence.
  }
}

/**
 * ARRIVÉE. Une montée : des impulsions de plus en plus longues, de plus en
 * plus rapprochées, qui accompagnent la traversée et se taisent quand la
 * carte se pose.
 */
export function hapticArrival(): void {
  jouer([5, 45, 7, 38, 10, 30, 14, 24, 20, 18, 34]);
}

/** ENVOI. Une seule poussée franche, au moment où la carte part. */
export function hapticSend(): void {
  jouer([12, 26, 46]);
}

/** Le retournement mérite un accusé de réception, rien de plus. */
export function hapticFlip(): void {
  jouer(9);
}

/** Fermeture sans envoi : rien. On n'a rien envoyé, la main ne doit rien sentir. */
export function hapticStop(): void {
  jouer(0);
}
