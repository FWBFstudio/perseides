import type { Coordinates, NightWeather, WeatherHour } from "@/types";

/**
 * Météo : Open-Meteo (https://open-meteo.com), données de prévision horaires.
 * Un seul appel HTTP pour l'ensemble des points (l'API accepte des listes de
 * coordonnées) : couverture nuageuse totale et précipitations.
 */

export const WEATHER_SOURCE = "Open-Meteo (prévisions horaires)";

const API = "https://api.open-meteo.com/v1/forecast";
const TIMEZONE = "Europe/Paris";

/** Fenêtre nocturne d'observation : de 22 h ce soir à 5 h demain matin. */
export function tonightWindow(now = new Date()): { start: string; end: string } {
  const fmt = new Intl.DateTimeFormat("fr-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const today = fmt.format(now);
  const tomorrow = fmt.format(new Date(now.getTime() + 24 * 3600 * 1000));
  return { start: `${today}T22:00`, end: `${tomorrow}T05:00` };
}

interface OpenMeteoLocation {
  hourly: {
    time: string[];
    cloud_cover: number[];
    precipitation: number[];
  };
}

export interface LocationNightWeather {
  summary: NightWeather;
  /** Heures locales de la fenêtre nocturne, avec nuages et précipitations. */
  hours: WeatherHour[];
}

/**
 * Récupère la météo nocturne pour tous les points en une seule requête.
 * Retourne les résultats dans le même ordre que `points`.
 */
export async function getNightWeather(
  points: Coordinates[]
): Promise<LocationNightWeather[]> {
  const { start, end } = tonightWindow();
  const params = new URLSearchParams({
    latitude: points.map((p) => p.lat.toFixed(4)).join(","),
    longitude: points.map((p) => p.lon.toFixed(4)).join(","),
    hourly: "cloud_cover,precipitation",
    forecast_days: "2",
    timezone: TIMEZONE,
  });

  const res = await fetch(`${API}?${params}`, { next: { revalidate: 1800 } });
  if (!res.ok) {
    throw new Error(`Open-Meteo a répondu ${res.status}`);
  }
  const json = (await res.json()) as OpenMeteoLocation | OpenMeteoLocation[];
  const locations = Array.isArray(json) ? json : [json];

  return locations.map((loc) => {
    const { time, cloud_cover, precipitation } = loc.hourly;
    const hours: WeatherHour[] = [];
    for (let i = 0; i < time.length; i++) {
      if (time[i] >= start && time[i] <= end) {
        hours.push({
          time: time[i],
          cloudCover: cloud_cover[i] ?? 0,
          precipitation: precipitation[i] ?? 0,
        });
      }
    }
    const cloudSum = hours.reduce((a, h) => a + h.cloudCover, 0);
    return {
      summary: {
        meanCloudCover: hours.length > 0 ? cloudSum / hours.length : 100,
        totalPrecipitation: hours.reduce((a, h) => a + h.precipitation, 0),
      },
      hours,
    };
  });
}
