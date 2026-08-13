/**
 * URL canonique publique, centralisée pour être remplacée en une ligne le jour
 * où un domaine définitif existe. Jamais de localhost ni d'URL de preview ici.
 */
export const SITE_URL = "https://perseides-snowy.vercel.app";

export const SITE_NAME = "Perseides";

/**
 * Blocs de partage complets, à redonner en entier dans chaque page.
 *
 * Next.js REMPLACE `openGraph` et `twitter` quand une page les redéclare, il ne
 * les fusionne pas champ par champ. Une page qui ne fournissait que sa
 * description perdait donc en silence `og:type`, `og:locale` et surtout
 * `twitter:card`, qui retombait de la grande image à la vignette. Passer par
 * ces deux fonctions rend l'oubli impossible.
 */
export function openGraphFor(opts: {
  title: string;
  description: string;
  url: string;
  lang: "fr" | "en";
}) {
  return {
    type: "website" as const,
    siteName: SITE_NAME,
    title: opts.title,
    description: opts.description,
    url: opts.url,
    locale: opts.lang === "fr" ? "fr_FR" : "en_US",
  };
}

export function twitterFor(opts: { title: string; description: string }) {
  return {
    card: "summary_large_image" as const,
    title: opts.title,
    description: opts.description,
  };
}
