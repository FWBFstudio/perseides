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

export async function insertWish(wish: {
  text: string;
  first_name: string | null;
  city: string | null;
  country_code: string | null;
  geo_lat: number | null;
  geo_lon: number | null;
  status: string;
}): Promise<StoredWish | null> {
  const res = await fetch(`${URL}/rest/v1/wishes`, {
    method: "POST",
    headers: { ...headers(), Prefer: "return=representation" },
    body: JSON.stringify(wish),
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) return null;
  const rows = (await res.json()) as StoredWish[];
  return rows[0] ?? null;
}

export async function listApprovedWishes(limit = 80): Promise<StoredWish[]> {
  const params = new URLSearchParams({
    select: "id,text,first_name,city,country_code,geo_lat,geo_lon,created_at",
    status: "eq.approved",
    order: "created_at.desc",
    limit: String(limit),
  });
  const res = await fetch(`${URL}/rest/v1/wishes?${params}`, {
    headers: headers(),
    signal: AbortSignal.timeout(6000),
    next: { revalidate: 30 },
  });
  if (!res.ok) return [];
  return (await res.json()) as StoredWish[];
}
