/**
 * Modération MVP — filtre lexical minimal, honnête sur ses limites :
 * - liens, e-mails, téléphones → rejetés (un vœu n'est pas une annonce) ;
 * - insultes/slurs évidents FR/EN → mis en attente (`pending`, jamais affiché) ;
 * - tout le reste → `approved`.
 * Les vœux `pending` ne sont jamais servis au globe. Pas de boucle de revue
 * humaine à ce stade : c'est un garde-fou, pas une modération complète.
 */

const LINK_PATTERN = /(https?:\/\/|www\.|\.com|\.fr|\.net|@\w|(\+?\d[\s.-]?){8,})/i;

const BLOCKLIST = [
  // EN
  "fuck", "shit", "bitch", "cunt", "nigger", "nigga", "faggot", "retard",
  "nazi", "hitler", "rape", "kill you", "kys",
  // FR
  "pute", "salope", "connard", "connasse", "enculé", "encule", "nique",
  "pd ", " pd", "négro", "negro", "bougnoule", "youpin", "viol ",
];

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

export type ModerationStatus = "approved" | "pending" | "rejected";

export function moderateWish(text: string): ModerationStatus {
  if (LINK_PATTERN.test(text)) return "rejected";
  const normalized = ` ${normalize(text)} `;
  for (const word of BLOCKLIST) {
    if (normalized.includes(normalize(word))) return "pending";
  }
  return "approved";
}

/** Nettoyage : espaces, caractères de contrôle, longueur. */
export function sanitizeWish(raw: string, maxLength: number): string {
  return raw
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028\u2029]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}
