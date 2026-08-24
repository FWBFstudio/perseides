/**
 * Résout l'alias « @/ » du projet pour les scripts de vérification.
 *
 * Next et TypeScript le résolvent via tsconfig, mais Node ne connaît pas cette
 * convention. Sans ce crochet, les scripts devraient dupliquer la logique
 * qu'ils sont censés vérifier, ce qui leur ferait perdre tout intérêt.
 */

import { pathToFileURL } from "node:url";
import { dirname, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";

const racine = resolvePath(dirname(fileURLToPath(import.meta.url)), "..");

export function resolve(specifier, context, nextResolve) {
  /**
   * `next/server` n'expose pas de point d'entrée que Node résout seul : le
   * bundler de Next s'en charge normalement. Un test qui appelle un handler de
   * route pour de vrai en a pourtant besoin, et pointer le fichier réel coûte
   * une ligne, là où réécrire le handler dans le test lui ferait perdre toute
   * valeur de preuve.
   */
  if (specifier === "next/server") {
    return nextResolve("next/server.js", context);
  }
  if (specifier.startsWith("@/")) {
    // Les imports du projet omettent l'extension : on ajoute .ts si besoin.
    const chemin = resolvePath(racine, specifier.slice(2));
    const avecExtension = /\.[a-z]+$/.test(chemin) ? chemin : chemin + ".ts";
    return nextResolve(pathToFileURL(avecExtension).href, context);
  }
  return nextResolve(specifier, context);
}
