import type { CashDeskRecord } from "./types";

export interface BetweenDeskEstimate {
  minutes: number | null;
  distanceKm: number | null;
  method: "coordinate_estimate" | "unavailable";
  mapsUrl: string | null;
  note: string;
}

function validCoordinates(desk: CashDeskRecord): desk is CashDeskRecord & { latitude: number; longitude: number } {
  return Number.isFinite(desk.latitude) && Number.isFinite(desk.longitude) &&
    Math.abs(desk.latitude!) <= 90 && Math.abs(desk.longitude!) <= 180;
}

function haversineKm(a: CashDeskRecord, b: CashDeskRecord): number {
  const rad = (value: number) => value * Math.PI / 180;
  const dLat = rad(b.latitude! - a.latitude!);
  const dLon = rad(b.longitude! - a.longitude!);
  const lat1 = rad(a.latitude!);
  const lat2 = rad(b.latitude!);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** A planning estimate only: straight-line distance is adjusted for city routing,
 * then divided by a conservative public-transport average with a fixed access/wait buffer.
 * It is deliberately not represented as a live transit ETA.
 */
export function estimateBetweenDesks(from: CashDeskRecord, to: CashDeskRecord): BetweenDeskEstimate {
  if (!validCoordinates(from) || !validCoordinates(to)) {
    return {
      minutes: null, distanceKm: null, method: "unavailable", mapsUrl: null,
      note: "Нет координат одной из касс — время не рассчитано.",
    };
  }
  const distanceKm = haversineKm(from, to);
  const estimatedCityDistanceKm = distanceKm * 1.35;
  const minutes = Math.max(8, Math.ceil((estimatedCityDistanceKm / 22) * 60 + 8));
  const origin = `${from.latitude},${from.longitude}`;
  const destination = `${to.latitude},${to.longitude}`;
  const mapsUrl = `https://yandex.ru/maps/?rtext=${encodeURIComponent(origin)}~${encodeURIComponent(destination)}&rtt=mt`;
  return {
    minutes,
    distanceKm: Math.round(distanceKm * 10) / 10,
    method: "coordinate_estimate",
    mapsUrl,
    note: "Оценка по координатам и среднему темпу городского транспорта; фактическое время уточните в Яндекс Картах.",
  };
}
