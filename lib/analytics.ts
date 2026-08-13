/**
 * MESURE DES INTERACTIONS PRODUIT.
 *
 * Deux couches complémentaires, sans recouvrement :
 *
 * - Vercel Analytics compte les pages vues, la provenance, le pays et
 *   l'appareil. Rien de tout cela n'est réémis ici.
 * - Umami porte les événements produit, ceux qui répondent à une question
 *   qu'aucun compteur de pages ne peut trancher : combien de visiteurs lancent
 *   une analyse, combien suivent l'itinéraire, combien confient un vœu.
 *
 * CE QUI NE PART JAMAIS. La règle du projet vaut ici comme ailleurs : on
 * utilise la position, on ne la conserve pas. Aucun événement ne porte de
 * latitude, de longitude, de ville, de nom de lieu, de texte de vœu, de
 * traduction ni d'identifiant. Les seules propriétés admises sont des
 * catégories fermées, déclarées ci-dessous, qui ne peuvent désigner personne.
 *
 * L'analytics ne doit jamais casser le produit : si Umami n'est pas chargé,
 * ou si l'appel échoue, il ne se passe rien.
 */

/** Catalogue fermé. Un nom absent d'ici ne peut pas être émis. */
export const EVENTS = {
  /** Une analyse démarre réellement, jamais au chargement ni au focus. */
  spotSearchStarted: "spot_search_started",
  /** Une analyse aboutit sur « reste ici ». */
  spotResultStay: "spot_result_stay",
  /** Une analyse aboutit sur « déplace-toi ». */
  spotResultMove: "spot_result_move",
  /** Itinéraire de la recommandation principale. */
  directionsClicked: "directions_clicked",
  /** Itinéraire d'une option secondaire. */
  alternativeClicked: "alternative_clicked",
  /** Passage des résultats vers la page pédagogique. */
  howItWorksOpened: "how_it_works_opened",
  /** Ouverture délibérée du ciel des vœux depuis l'interface. */
  wishingSkyOpened: "wishing_sky_opened",
  /** Le composer s'ouvre. */
  wishComposerOpened: "wish_composer_opened",
  /** Le serveur a confirmé l'enregistrement du vœu. */
  wishSubmitted: "wish_submitted",
} as const;

export type EventName = (typeof EVENTS)[keyof typeof EVENTS];

/**
 * Rôles des options secondaires, tels que le moteur les nomme déjà. Ce sont
 * des catégories internes stables, jamais un lieu.
 */
export type AlternativeRole =
  | "balanced"
  | "local_escape"
  | "best_sky"
  | "local_setting";

/**
 * Effort du trajet recommandé, en deux classes seulement.
 *
 * Le seuil n'est pas inventé pour la mesure : `LOCAL_TRIP_MAX_MIN` distingue
 * déjà, dans l'interface, une sortie proche d'un vrai déplacement. Une durée
 * exacte serait à la fois plus précise que nécessaire et plus proche d'une
 * information de localisation.
 */
export type TripBucket = "local" | "far";

type Payload =
  | { role: AlternativeRole }
  | { trip: TripBucket }
  | Record<string, never>;

interface UmamiWindow {
  umami?: { track?: (name: string, data?: Record<string, unknown>) => void };
}

/**
 * Émet un événement. Silencieux et sans effet si Umami n'est pas là, ce qui est
 * le cas en développement, sur les déploiements de prévisualisation, et pour
 * tout visiteur dont le bloqueur de publicité arrête le script.
 */
export function trackEvent(name: EventName, data?: Payload): void {
  if (typeof window === "undefined") return;
  try {
    const track = (window as UmamiWindow).umami?.track;
    if (!track) return;
    if (data && Object.keys(data).length > 0) track(name, data);
    else track(name);
  } catch {
    // Une mesure ratée ne vaut jamais une action produit interrompue.
  }
}
