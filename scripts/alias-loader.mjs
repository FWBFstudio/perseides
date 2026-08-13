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
  if (specifier.startsWith("@/")) {
    // Les imports du projet omettent l'extension : on ajoute .ts si besoin.
    const chemin = resolvePath(racine, specifier.slice(2));
    const avecExtension = /\.[a-z]+$/.test(chemin) ? chemin : chemin + ".ts";
    return nextResolve(pathToFileURL(avecExtension).href, context);
  }
  return nextResolve(specifier, context);
}
