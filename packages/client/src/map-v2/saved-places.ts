export interface SavedPlace { id: string; label: string; lat: number; lon: number }
export interface PlaceStorage { getItem(key: string): string | null; setItem(key: string, value: string): void }
const LIMIT = 30;
export function validPoint(point: { lat: number; lon: number }): boolean {
  return Number.isFinite(point.lat) && Math.abs(point.lat) <= 90 && Number.isFinite(point.lon) && Math.abs(point.lon) <= 180;
}
export function parseSavedPlaces(raw: string | null): SavedPlace[] {
  try {
    const value: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>();
    return value.filter((item): item is SavedPlace => {
      if (!item || typeof item !== "object" || typeof item.id !== "string" || !item.id || seen.has(item.id) ||
        typeof item.label !== "string" || !item.label.trim() || item.label.trim().length > 40 ||
        typeof item.lat !== "number" || typeof item.lon !== "number" || !validPoint(item)) return false;
      seen.add(item.id);
      return true;
    }).slice(0, LIMIT).map(item => ({ id: item.id, label: item.label.trim(), lat: item.lat, lon: item.lon }));
  } catch { return []; }
}
export function savedPlacesKey(owner: string): string { return `borobiya:saved-places:${owner}`; }
export function readSavedPlaces(storage: PlaceStorage | null, owner: string | null): SavedPlace[] {
  if (!storage || !owner) return [];
  try { return parseSavedPlaces(storage.getItem(savedPlacesKey(owner))); } catch { return []; }
}
export function writeSavedPlaces(storage: PlaceStorage | null, owner: string | null, places: SavedPlace[]): boolean {
  if (!storage || !owner || places.length > LIMIT) return false;
  try { storage.setItem(savedPlacesKey(owner), JSON.stringify(places)); return true; } catch { return false; }
}
