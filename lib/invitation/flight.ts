/**
 * LA PHYSIQUE DU VOL, séparée de son rendu.
 *
 * Deux moteurs peignent le même hyperespace : un canevas 2D et une scène
 * Three.js. Ils doivent obéir à la MÊME vitesse, sinon la comparaison ne porte
 * plus sur l'image mais sur deux mouvements différents, et le choix se fait sur
 * une illusion.
 *
 * Ce module ne dessine rien. Il ne connaît que la vitesse et sa dérive.
 */

/** Régimes du fond, du repos au plein saut. */
export type Regime = "arriving" | "held" | "leaving" | "still";

/**
 * Vitesse partagée. La carte doit vibrer AU RYTHME du fond, pas selon un
 * minuteur parallèle qui finirait par dériver. Une référence mutable suffit :
 * elle traverse les composants sans provoquer le moindre rendu.
 */
export interface Flux {
  vitesse: number;
}

/**
 * PROFIL DE L'ENVOI. La poussée n'est pas un palier, c'est une courbe : on
 * pousse, on tient, puis on retombe. Sans la retombée, l'effet se coupe net à
 * pleine vitesse et l'oeil ne referme jamais le mouvement.
 *
 * Le temps est compté depuis l'entrée dans le régime, en secondes.
 */
export function vitesseDeLEnvoi(t: number): number {
  if (t < 0.42) return 9.5; // la poussée, plein régime
  if (t < 0.72) return 6.5; // on tient, la carte est encore en vol
  return 1.6; // décélération : le tunnel se referme
}

/**
 * Le vol a deux régimes, et un seul plateau.
 *
 * On entre déjà en mouvement, puis on accélère jusqu'à une vitesse de
 * croisière, et on y reste : le fond ne se calme jamais tant que la carte est
 * là. Une version précédente retombait presque à l'arrêt une fois la carte
 * posée, ce qui coupait l'immersion au moment même où on regarde l'objet.
 */
export const VITESSE_INITIALE = 0.9;

export const REGIMES: Record<Regime, { vitesse: number; tremble: number }> = {
  // La traversée et la tenue partagent le même plateau : rien ne ralentit.
  arriving: { vitesse: 2.3, tremble: 0.72 },
  held: { vitesse: 2.3, tremble: 0.72 },
  // L'envoi : on pousse, et on tient la poussée jusqu'au bout.
  leaving: { vitesse: 7.5, tremble: 1.5 },
  still: { vitesse: 0, tremble: 0 },
};

/** État courant du vol, avancé image par image. */
export interface EtatVol {
  vitesse: number;
  tremble: number;
}

export function etatInitial(): EtatVol {
  return { vitesse: VITESSE_INITIALE, tremble: 0.5 };
}

/**
 * Avance l'état d'un pas de temps.
 *
 * Deux rythmes de montée. Vers la croisière, l'accélération doit se VOIR :
 * trop vive, on ne perçoit plus qu'une vitesse constante et le décollage
 * disparaît. Vers la poussée d'envoi, au contraire, elle doit se prendre d'un
 * coup. Le retour au calme, lui, se laisse venir.
 *
 * La convergence est exponentielle PAR SECONDE, jamais un pas fixe par image :
 * sinon le mouvement dépend de la fréquence d'affichage de l'appareil.
 */
export function avance(
  etat: EtatVol,
  regime: Regime,
  depuis: number,
  dt: number
): void {
  const cible =
    regime === "leaving" ? vitesseDeLEnvoi(depuis) : REGIMES[regime].vitesse;

  const monte = cible > etat.vitesse;
  const rapide = cible >= 6;
  const k = 1 - Math.exp(-(monte ? (rapide ? 9 : 1.5) : 2.6) * dt);
  etat.vitesse += (cible - etat.vitesse) * k;
  etat.tremble += (REGIMES[regime].tremble - etat.tremble) * k;
}

/**
 * LE GRONDEMENT. Un tremblement de quelques pixels, jamais régulier : deux
 * sinusoïdes de périodes premières entre elles suffisent à ce que l'oeil n'y
 * entende pas de boucle.
 */
export function grondement(horloge: number, tremble: number): string {
  if (tremble <= 0.01) return "";
  const ax = Math.sin(horloge * 37) * 0.9 + Math.sin(horloge * 61) * 0.5;
  const ay = Math.cos(horloge * 43) * 0.9 + Math.cos(horloge * 71) * 0.5;
  return `translate3d(${(ax * tremble).toFixed(2)}px, ${(ay * tremble).toFixed(2)}px, 0)`;
}
