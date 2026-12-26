import type { RoutePoint } from "@/api/mission-routing";

export interface PointSharePayload { title: string; text: string; url: string }

/** Ignore duplicate sends and results from a dismissed/replaced share attempt. */
export function createShareAttemptFence() {
  let generation = 0;
  let busy = false;
  return {
    get busy() { return busy; },
    begin(): number | null {
      if (busy) return null;
      busy = true;
      return ++generation;
    },
    isCurrent(attempt: number): boolean { return busy && generation === attempt; },
    finish(attempt: number): void { if (generation === attempt) busy = false; },
    reset(): void { generation++; busy = false; },
  };
}

function validCoordinates(point: RoutePoint | null): { lat: string; lon: string } | null {
  if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lon) ||
    Math.abs(point.lat) > 90 || Math.abs(point.lon) > 180) return null;
  return { lat: point.lat.toFixed(5), lon: point.lon.toFixed(5) };
}

/** Share a single point as a portable OpenStreetMap marker link. */
export function pointShare(point: RoutePoint | null, title: string, text: string): PointSharePayload | null {
  const coordinates = validCoordinates(point);
  if (!coordinates) return null;
  const { lat, lon } = coordinates;
  const url = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`;
  return { title, text, url };
}

/** Share the selected destination only. Never include the user's live GPS origin. */
export function selectedPointShare(point: RoutePoint | null): PointSharePayload | null {
  return pointShare(point, "موقعیت انتخاب‌شده", "موقعیت انتخاب‌شده روی نقشه");
}

/** Share the trip origin only after the user explicitly chooses that action. */
export function originPointShare(point: RoutePoint | null): PointSharePayload | null {
  return pointShare(point, "مبدأ سفر", "مبدأ سفر روی نقشه");
}

/** Share both explicitly selected trip endpoints as a route-directions link. */
export function travelShare(origin: RoutePoint | null, destination: RoutePoint | null): PointSharePayload | null {
  const from = validCoordinates(origin), to = validCoordinates(destination);
  if (!from || !to) return null;
  const route = `${from.lat},${from.lon};${to.lat},${to.lon}`;
  return {
    title: "مسیر سفر",
    text: "مسیر سفر از مبدأ تا مقصد",
    url: `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${route}`,
  };
}
