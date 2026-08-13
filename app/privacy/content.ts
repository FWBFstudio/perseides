import type { Lang } from "@/lib/i18n";

/**
 * Contenu de la page Confidentialité & sécurité. Localisé FR/EN suivant la
 * même règle que le reste de l'interface. Structuré ici plutôt que dans
 * lib/i18n.ts pour ne pas alourdir les chaînes d'interface.
 */

export interface PrivacySection {
  title: string;
  paragraphs: string[];
}

export interface PrivacyContent {
  title: string;
  intro: string;
  sections: PrivacySection[];
  back: string;
}

export const PRIVACY_CONTENT: Record<Lang, PrivacyContent> = {
  fr: {
    title: "Confidentialité & sécurité",
    intro:
      "Perseides est conçu pour utiliser le minimum de données, et pour être honnête sur ce qu'il sait et ce qu'il ne sait pas.",
    back: "Retour",
    sections: [
      {
        title: "Ce que Perseides utilise pour recommander un spot",
        paragraphs: [
          "Les recommandations combinent des prévisions météo (Open-Meteo), la pollution lumineuse (Light Pollution Atlas 2025, données satellite VIIRS), les éphémérides lunaires, des lieux publics OpenStreetMap et des temps de trajet estimés (OSRM).",
          "Ta position sert uniquement au calcul, au moment où tu la demandes. Elle n'est ni stockée ni journalisée par Perseides, et aucun historique de localisation n'existe.",
        ],
      },
      {
        title: "Ce qui est public quand tu fais un vœu",
        paragraphs: [
          "Ton prénom et ton vœu sont visibles publiquement dans le ciel des vœux. Rien d'autre n'est demandé : pas de compte, pas d'email, pas d'identité vérifiée.",
          "La ville éventuellement affichée est approximative. Elle vient soit d'une ville que tu as saisie toi-même, soit d'une position volontairement dégradée (environ 50 km de précision). Aucune position GPS précise n'est publiée ni conservée avec un vœu.",
          "Lorsqu'un vœu est écrit dans une autre langue que le français ou l'anglais, son texte est envoyé à DeepL pour en produire une traduction. Cette traduction est calculée une seule fois, à l'envoi, et conservée avec le vœu. Le texte original n'est jamais remplacé.",
        ],
      },
      {
        title: "Ce que Perseides ne garantit pas",
        paragraphs: [
          "Les recommandations sont des estimations issues de modèles. L'accès réel, l'éclairage local, le terrain, les horaires et la sécurité d'un lieu ne sont pas vérifiés.",
          "Une « zone estimée » signifie que les conditions astronomiques y semblent bonnes, pas qu'un lieu d'observation sûr y a été vérifié. Vérifie l'accès sur place, respecte les propriétés privées et les règles locales.",
        ],
      },
      {
        title: "Sources principales",
        paragraphs: [
          "Open-Meteo (météo), Light Pollution Atlas 2025 de David Lorenz sur données VIIRS/EOG (pollution lumineuse), suncalc (éphémérides lunaires), OpenStreetMap via Overpass et Nominatim (lieux), OSRM (temps de trajet), Supabase (stockage des vœux).",
        ],
      },
    ],
  },
  en: {
    title: "Privacy & safety",
    intro:
      "Perseides is built to use as little data as possible, and to be honest about what it knows and what it doesn't.",
    back: "Back",
    sections: [
      {
        title: "What Perseides uses to recommend a spot",
        paragraphs: [
          "Recommendations combine weather forecasts (Open-Meteo), light pollution (Light Pollution Atlas 2025, VIIRS satellite data), lunar ephemerides, public places from OpenStreetMap and estimated driving times (OSRM).",
          "Your position is used only for the calculation, at the moment you request it. Perseides does not store or log it, and no location history exists.",
        ],
      },
      {
        title: "What is public when you make a wish",
        paragraphs: [
          "Your first name and your wish are publicly visible in the wishing sky. Nothing else is asked: no account, no email, no verified identity.",
          "Any city shown is approximate. It comes either from a city you typed yourself, or from a deliberately coarsened position (about 50 km precision). No precise GPS position is ever published or stored with a wish.",
          "When a wish is written in a language other than French or English, its text is sent to DeepL to produce a translation. That translation is computed once, when the wish is sent, and stored alongside it. The original text is never replaced.",
        ],
      },
      {
        title: "What Perseides does not guarantee",
        paragraphs: [
          "Recommendations are model-based estimates. Actual access, local lighting, terrain, opening hours and safety of a location are not verified.",
          "An \"estimated area\" means astronomical conditions look good there, not that a safe observing location has been verified. Check access on site, respect private property and local rules.",
        ],
      },
      {
        title: "Main sources",
        paragraphs: [
          "Open-Meteo (weather), David Lorenz's Light Pollution Atlas 2025 based on VIIRS/EOG data (light pollution), suncalc (lunar ephemerides), OpenStreetMap via Overpass and Nominatim (places), OSRM (driving times), Supabase (wish storage).",
        ],
      },
    ],
  },
};
