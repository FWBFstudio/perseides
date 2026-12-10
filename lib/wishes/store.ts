/**
 * Accès aux vœux — Supabase (PostgREST) via l'API REST, clés côté serveur
 * uniquement. La route Next filtre les lectures sur le statut `approved` et
 * valide les soumissions. L'installation recommandée retire l'accès direct
 * à la table aux rôles publics (voir supabase/setup-wishes.sql).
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
const KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_ANON_KEY;

function headers(): Record<string, string> {
  if (!URL || !KEY) throw new Error("Supabase non configuré");
  return {
    apikey: KEY,
    // Les clés Supabase modernes passent par apikey. Seules les clés JWT
    // historiques sont envoyées également comme Bearer.
    ...(!KEY.startsWith("sb_") && { Authorization: `Bearer ${KEY}` }),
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
let schemaConstateA = 0;

/**
 * Un constat d'absence expire.
 *
 * La migration est appliquée à la main, donc pendant la vie d'un serveur déjà
 * démarré. Sans expiration, le premier appel antérieur à la migration fige la
 * lecture sur les colonnes de base et plus aucune traduction n'apparaît, même
 * une fois le schéma en place : il faut alors redéployer pour rien.
 */
const RECONTROLE_SCHEMA_MS = 60_000;

/** Vrai tant qu'on tient l'absence des colonnes pour acquise. */
function colonnesTenuesPourAbsentes(): boolean {
  if (translationColumnsExist !== false) return false;
  if (Date.now() - schemaConstateA > RECONTROLE_SCHEMA_MS) {
    translationColumnsExist = null;
    return false;
  }
  return true;
}

function noterAbsence(): void {
  translationColumnsExist = false;
  schemaConstateA = Date.now();
}

/**
 * Faux quand un appel récent a prouvé que les colonnes manquent. Sert à ne pas
 * dépenser du quota DeepL pour une traduction que la base rejettera.
 */
export function translationColumnsAvailable(): boolean {
  return !colonnesTenuesPourAbsentes();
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
  try {
    return await ecrireVoeu(wish);
  } catch {
    // Même règle qu'en lecture : la route traduit un `null` en refus poli.
    return null;
  }
}

async function ecrireVoeu(wish: Record<string, unknown>): Promise<StoredWish | null> {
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

  let res = colonnesTenuesPourAbsentes()
    ? await envoyer(sansTraduction())
    : await envoyer(wish);

  if (await missingTranslationColumns(res)) {
    noterAbsence();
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

/**
 * ⚠️ AUCUN INCIDENT DE BASE NE DOIT DEVENIR UNE ERREUR 500.
 *
 * Le code se protégeait d'une réponse HTTP en échec, mais pas d'un `fetch` qui
 * n'aboutit pas : projet Supabase injoignable, DNS qui ne résout plus, panne
 * réseau. L'exception remontait alors jusqu'à la route, qui répondait 500, et
 * le ciel des vœux restait bloqué sur son message d'attente.
 *
 * Constaté en production le 24 août 2026, le sous-domaine du projet ne
 * résolvant plus. Un ciel vide est un état acceptable ; une page qui attend
 * pour toujours ne l'est pas.
 */
export async function listApprovedWishes(limit = 80): Promise<StoredWish[]> {
  try {
    return await lireVoeuxApprouves(limit);
  } catch {
    return [];
  }
}

async function lireVoeuxApprouves(limit: number): Promise<StoredWish[]> {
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
  let res = colonnesTenuesPourAbsentes()
    ? await lire(BASE_COLUMNS)
    : await lire(avecTraduction);

  if (await missingTranslationColumns(res)) {
    noterAbsence();
    res = await lire(BASE_COLUMNS);
  } else if (res.ok && translationColumnsExist === null) {
    translationColumnsExist = true;
  }

  if (!res.ok) return [];
  return (await res.json()) as StoredWish[];
}
