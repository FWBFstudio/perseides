/**
 * AIDES AU DÉVELOPPEMENT ET PRODUCTION.
 *
 * Plusieurs paramètres d'URL forcent un état pour pouvoir le relire sans
 * attendre les conditions réelles : `?preview=` sur l'accueil, `?wishDebug=`
 * dans le ciel des vœux, `?pos=` dans le chercheur de spot. Utiles pendant le
 * développement, ils n'ont rien à faire en production, où ils permettraient à
 * n'importe qui de faire dire à la page autre chose que la vérité.
 *
 * `VERCEL_ENV` distingue les trois environnements de Vercel, là où `NODE_ENV`
 * vaut « production » y compris sur un déploiement de prévisualisation. Les
 * previews gardent donc les outils, la production seule les perd.
 *
 * Le calcul se fait sur le serveur et le résultat descend en props : le client
 * ne devine rien, et le comportement reste testable sans navigateur.
 */

export function debugSurfacesEnabled(): boolean {
  const vercel = process.env.VERCEL_ENV;
  if (vercel) return vercel !== "production";
  return process.env.NODE_ENV !== "production";
}

/**
 * MESURE : l'inverse exact de la règle ci-dessus.
 *
 * Les aides au développement vivent partout SAUF en production ; la mesure ne
 * vit QU'EN production. Confondre les deux polluerait les données avec les
 * essais de développement et les captures de recette. Les deux fonctions sont
 * donc écrites séparément plutôt que l'une déduite de l'autre, pour qu'aucune
 * relecture rapide ne les prenne l'une pour l'autre.
 */
export function analyticsEnabled(): boolean {
  return process.env.VERCEL_ENV === "production";
}
