import type { Coordinates, NightWeather, WeatherHour } from "@/types";

/**
 * Météo : Open-Meteo (https://open-meteo.com), données de prévision horaires.
 * Un seul appel HTTP pour l'ensemble des points (l'API accepte des listes de
 * coordonnées) : couverture nuageuse totale et précipitations.
 */

export const WEATHER_SOURCE = "Open-Meteo (prévisions horaires)";

const API = "https://api.open-meteo.com/v1/forecast";

/** Bornes de la nuit observée, en heures locales du lieu analysé. */
export const NIGHT_START_HOUR = 22;
export const NIGHT_END_HOUR = 5;

/**
 * Position d'un instant dans la nuit d'observation, en minutes depuis minuit
 * la veille : le soir compte de 1320 à 1439, le matin de 1440 à 1740.
 * Renvoie `null` en pleine journée, quand la nuit décrite est celle qui vient.
 */
export function nightMinutes(hour: number, minute: number): number | null {
  if (hour > NIGHT_END_HOUR && hour < NIGHT_START_HOUR) return null;
  return (hour >= NIGHT_START_HOUR ? hour : hour + 24) * 60 + minute;
}

/** Heure locale entière dans un fuseau donné, de 0 à 23. */
export function localHour(timeZone: string, now = new Date()): number {
  return parseInt(
    new Intl.DateTimeFormat("fr-FR", {
      timeZone,
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
    10
  );
}

/**
 * NUIT D'OBSERVATION. Une nuit va de 22 h à 5 h le lendemain : elle traverse
 * minuit, et la date civile ne suffit donc pas à l'identifier.
 *
 * Tant que l'heure locale n'a pas dépassé la fin de cette plage, l'utilisateur
 * est encore dans la nuit commencée la veille. Quelqu'un qui consulte à 3 h du
 * matin est en train d'observer : lui décrire la nuit suivante n'aurait pas de
 * sens. La frontière est donc la fin de la fenêtre analysée, pas minuit.
 */
export function tonightWindow(
  timeZone: string,
  now = new Date()
): { start: string; end: string } {
  const fmt = new Intl.DateTimeFormat("fr-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  // Après minuit et avant la fin de la nuit, la soirée de référence est hier.
  const encoreDansLaNuit = localHour(timeZone, now) <= NIGHT_END_HOUR;
  const soir = new Date(
    now.getTime() - (encoreDansLaNuit ? 24 * 3600 * 1000 : 0)
  );
  const matin = new Date(soir.getTime() + 24 * 3600 * 1000);
  return {
    start: `${fmt.format(soir)}T${String(NIGHT_START_HOUR).padStart(2, "0")}:00`,
    end: `${fmt.format(matin)}T${String(NIGHT_END_HOUR).padStart(2, "0")}:00`,
  };
}

interface OpenMeteoLocation {
  timezone: string;
  utc_offset_seconds: number;
  hourly: {
    time: string[];
    cloud_cover: number[];
    precipitation: number[];
  };
}

export interface LocationNightWeather {
  summary: NightWeather;
  /** Heures locales du LIEU ANALYSÉ, avec nuages et précipitations. */
  hours: WeatherHour[];
}

/** Fuseau du lieu analysé, tel qu'Open-Meteo le résout. */
export interface LocationZone {
  /** Identifiant IANA, par exemple "America/New_York". */
  timeZone: string;
  /** Décalage par rapport à UTC, en secondes, à la date interrogée. */
  utcOffsetSeconds: number;
}

/**
 * Récupère la météo nocturne pour tous les points en une seule requête.
 * Retourne les résultats dans le même ordre que `points`.
 */
export async function getNightWeather(
  points: Coordinates[]
): Promise<{ locations: LocationNightWeather[]; zone: LocationZone }> {
  const params = new URLSearchParams({
    latitude: points.map((p) => p.lat.toFixed(4)).join(","),
    longitude: points.map((p) => p.lon.toFixed(4)).join(","),
    hourly: "cloud_cover,precipitation",
    forecast_days: "2",
    // « auto » résout le fuseau du point interrogé et renvoie les heures dans
    // ce fuseau, ainsi que son décalage. Aucun appel supplémentaire n'est donc
    // nécessaire pour connaître l'heure locale du lieu analysé.
    timezone: "auto",
  });

  const res = await fetch(`${API}?${params}`, { next: { revalidate: 1800 } });
  if (!res.ok) {
    throw new Error(`Open-Meteo a répondu ${res.status}`);
  }
  const json = (await res.json()) as OpenMeteoLocation | OpenMeteoLocation[];
  const raw = Array.isArray(json) ? json : [json];

  // Le fuseau de référence est celui de la position de l'utilisateur : les
  // candidats sont à moins de 50 km, donc dans le même fuseau en pratique.
  const zone: LocationZone = {
    timeZone: raw[0]?.timezone ?? "UTC",
    utcOffsetSeconds: raw[0]?.utc_offset_seconds ?? 0,
  };
  const { start, end } = tonightWindow(zone.timeZone);

  const locations = raw.map((loc) => {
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

  return { locations, zone };
}
