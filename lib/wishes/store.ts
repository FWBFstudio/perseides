/**
 * Accès aux vœux — Supabase (PostgREST) via l'API REST, clés côté serveur
 * uniquement. Les routes Next sont la seule porte d'entrée : la clé anon
 * n'est jamais envoyée au client, et la RLS n'expose en lecture que les vœux
 * `approved`.
 */

export interface StoredWish {
  id: string;
  text: string;
  first_name: string | null;
  city: string | null;
  country_code: string | null;
  /** Position visuelle quantifiée (~0.5°) issue de la ville publique volontaire. */
  geo_lat: number | null;
  geo_lon: number | null;
  created_at: string;
  /** Langue détectée du vœu original, jamais modifiée par la traduction. */
  source_lang?: string | null;
  translation_fr?: string | null;
  translation_en?: string | null;
}

const URL = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_ANON_KEY;

function headers(): Record<string, string> {
  if (!URL || !KEY) throw new Error("Supabase non configuré");
  return {
    apikey: KEY,
    Authorization: `Bearer ${KEY}`,
    "Content-Type": "application/json",
  };
}


/**
 * Les colonnes de traduction ont été ajoutées après coup. Tant que la
 * migration n'est pas appliquée, PostgREST répond 42703 (« column does not
 * exist ») : plus aucun vœu ne serait ni lu ni enregistré. Le code accepte
 * donc les deux formes du schéma, et retient la réponse pour ne pas retenter
 * à chaque requête.
 */
const TRANSLATION_COLUMNS = [
  "source_lang",
  "translation_fr",
  "translation_en",
  "translation_status",
] as const;

let translationColumnsExist: boolean | null = null;

/**
 * Faux une fois qu'un appel a prouvé que les colonnes manquent. Sert à ne pas
 * dépenser du quota DeepL pour une traduction que la base rejettera.
 */
export function translationColumnsAvailable(): boolean {
  return translationColumnsExist !== false;
}

async function missingTranslationColumns(res: Response): Promise<boolean> {
  if (res.status !== 400) return false;
  const body = await res.clone().text();
  return body.includes("42703") && TRANSLATION_COLUMNS.some((c) => body.includes(c));
}

export async function insertWish(wish: {
  text: string;
  first_name: string | null;
  city: string | null;
  country_code: string | null;
  geo_lat: number | null;
  geo_lon: number | null;
  status: string;
  source_lang?: string | null;
  translation_fr?: string | null;
  translation_en?: string | null;
  translation_status?: string | null;
}): Promise<StoredWish | null> {
  const envoyer = (corps: Record<string, unknown>) =>
    fetch(`${URL}/rest/v1/wishes`, {
      method: "POST",
      headers: { ...headers(), Prefer: "return=representation" },
      body: JSON.stringify(corps),
      signal: AbortSignal.timeout(6000),
    });

  const sansTraduction = () => {
    const copie: Record<string, unknown> = { ...wish };
    for (const colonne of TRANSLATION_COLUMNS) delete copie[colonne];
    return copie;
  };

  let res =
    translationColumnsExist === false
      ? await envoyer(sansTraduction())
      : await envoyer(wish);

  if (await missingTranslationColumns(res)) {
    translationColumnsExist = false;
    res = await envoyer(sansTraduction());
  } else if (res.ok && translationColumnsExist === null) {
    translationColumnsExist = true;
  }

  if (!res.ok) return null;
  const rows = (await res.json()) as StoredWish[];
  return rows[0] ?? null;
}

const BASE_COLUMNS =
  "id,text,first_name,city,country_code,geo_lat,geo_lon,created_at";

export async function listApprovedWishes(limit = 80): Promise<StoredWish[]> {
  const lire = (select: string) => {
    const params = new URLSearchParams({
      select,
      status: "eq.approved",
      order: "created_at.desc",
      limit: String(limit),
    });
    return fetch(`${URL}/rest/v1/wishes?${params}`, {
      headers: headers(),
      signal: AbortSignal.timeout(6000),
      next: { revalidate: 30 },
    });
  };

  const avecTraduction = `${BASE_COLUMNS},source_lang,translation_fr,translation_en`;
  let res =
    translationColumnsExist === false
      ? await lire(BASE_COLUMNS)
      : await lire(avecTraduction);

  if (await missingTranslationColumns(res)) {
    translationColumnsExist = false;
    res = await lire(BASE_COLUMNS);
  } else if (res.ok && translationColumnsExist === null) {
    translationColumnsExist = true;
  }

  if (!res.ok) return [];
  return (await res.json()) as StoredWish[];
}
