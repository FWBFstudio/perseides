/**
 * Traduction des vœux — DeepL, côté serveur uniquement.
 *
 * Le vœu original reste la source de vérité : il n'est jamais remplacé. Les
 * traductions sont une aide à la compréhension, produites une seule fois à
 * l'envoi et stockées avec le vœu.
 *
 * La clé n'est lue que depuis l'environnement serveur. En son absence, la
 * fonction renvoie simplement « pas de traduction » : le vœu s'enregistre
 * quand même, sans que l'utilisateur voie la moindre erreur.
 */

const FREE_HOST = "https://api-free.deepl.com/v2/translate";
const PRO_HOST = "https://api.deepl.com/v2/translate";

/** Une seule tentative, brève : la traduction ne doit jamais retarder un vœu. */
const TIMEOUT_MS = 4000;

export type TranslationStatus =
  /** Traductions produites. */
  | "done"
  /** Le vœu est déjà dans les deux langues d'interface, rien à traduire. */
  | "not_needed"
  /** DeepL indisponible, langue non prise en charge, ou clé absente. */
  | "failed";

export interface WishTranslation {
  /** Langue détectée par DeepL, code ISO majuscule ("JA", "AR", "FR"…). */
  sourceLang: string | null;
  translationFr: string | null;
  translationEn: string | null;
  status: TranslationStatus;
}

const ABSENT: WishTranslation = {
  sourceLang: null,
  translationFr: null,
  translationEn: null,
  status: "failed",
};

/** Les clés de l'offre gratuite se terminent par « :fx ». */
function endpoint(key: string): string {
  return key.endsWith(":fx") ? FREE_HOST : PRO_HOST;
}

async function translateOnce(
  key: string,
  text: string,
  target: "FR" | "EN-GB"
): Promise<{ text: string; detected: string } | null> {
  try {
    const res = await fetch(endpoint(key), {
      method: "POST",
      headers: {
        Authorization: `DeepL-Auth-Key ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text: [text], target_lang: target }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      // Ni la clé ni le corps de la réponse ne sont journalisés.
      console.warn(`[wishes] DeepL a répondu ${res.status}`);
      return null;
    }
    const json = (await res.json()) as {
      translations?: { text: string; detected_source_language: string }[];
    };
    const first = json.translations?.[0];
    if (!first) return null;
    return {
      text: first.text,
      detected: first.detected_source_language.toUpperCase(),
    };
  } catch {
    console.warn("[wishes] DeepL indisponible");
    return null;
  }
}

/**
 * Traduit un vœu vers les deux langues de l'interface.
 *
 * Un premier appel vise l'anglais et révèle la langue source au passage : la
 * plupart des vœux étant écrits en français, ce seul appel suffit alors. Deux
 * appels au maximum, jamais de nouvelle tentative.
 */
export async function translateWish(text: string): Promise<WishTranslation> {
  const key = process.env.DEEPL_API_KEY;
  if (!key) return ABSENT;

  const versEn = await translateOnce(key, text, "EN-GB");
  if (!versEn) return ABSENT;

  const source = versEn.detected;
  if (source === "FR") {
    // Écrit en français : seule la version anglaise manquait.
    return {
      sourceLang: "FR",
      translationFr: null,
      translationEn: versEn.text,
      status: "done",
    };
  }

  const versFr = await translateOnce(key, text, "FR");
  if (!versFr) {
    // L'anglais est acquis, le français a échoué : on garde ce qu'on a.
    return {
      sourceLang: source,
      translationFr: null,
      translationEn: source === "EN" ? null : versEn.text,
      status: source === "EN" ? "failed" : "done",
    };
  }

  return {
    sourceLang: source,
    translationFr: versFr.text,
    // Écrit en anglais : la version anglaise n'apporte rien.
    translationEn: source === "EN" ? null : versEn.text,
    status: "done",
  };
}

/**
 * Traduction à montrer dans une langue d'interface donnée, ou `null` quand le
 * vœu est déjà dans cette langue ou qu'aucune traduction n'existe.
 */
export function translationFor(
  lang: "fr" | "en",
  wish: {
    source_lang?: string | null;
    translation_fr?: string | null;
    translation_en?: string | null;
  }
): string | null {
  const source = wish.source_lang?.toUpperCase() ?? null;
  if (lang === "fr") {
    return source === "FR" ? null : (wish.translation_fr ?? null);
  }
  // DeepL renvoie « EN-GB » ou « EN-US » en cible, mais « EN » en détection.
  return source?.startsWith("EN") ? null : (wish.translation_en ?? null);
}
