/** Enregistre le résolveur d'alias avant le chargement des modules testés. */
import { register } from "node:module";
import { pathToFileURL } from "node:url";

register("./alias-loader.mjs", pathToFileURL(import.meta.filename));
