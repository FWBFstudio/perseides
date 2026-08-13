/**
 * Le ciel des vœux partage l'affiche de la racine.
 *
 * Next.js n'hérite pas l'image Open Graph d'un segment parent : sans ce
 * fichier, un lien vers `/sky` se partageait sans aucune image, avec le seul
 * titre. Réexporter évite d'entretenir deux compositions.
 */
export { default, alt, size, contentType } from "../opengraph-image";
