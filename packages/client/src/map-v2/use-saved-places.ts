import { onScopeDispose, ref, watch, type Ref } from "vue";
import { readSavedPlaces, writeSavedPlaces, validPoint, type PlaceStorage, type SavedPlace } from "./saved-places";

function browserStorage(): PlaceStorage | null {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
}
export function useSavedPlaces(owner: Ref<string | null>, storage = browserStorage()) {
  let disposed = false;
  const places = ref<SavedPlace[]>([]);
  const error = ref<string | null>(null);
  onScopeDispose(() => { disposed = true; places.value = []; error.value = null; });
  watch(owner, id => { places.value = readSavedPlaces(storage, id); error.value = null; }, { immediate: true, flush: "sync" });
  function persist(next: SavedPlace[]): boolean {
    if (disposed) return false;
    if (!writeSavedPlaces(storage, owner.value, next)) {
      error.value = "ذخیرهٔ مکان ممکن نشد؛ فضای ذخیره‌سازی یا مجوز مرورگر را بررسی کنید (حداکثر ۳۰ مکان).";
      return false;
    }
    places.value = next; error.value = null;
    return true;
  }
  function save(label: string, point: { lat: number; lon: number }, id?: string): boolean {
    const name = label.trim();
    if (disposed || !owner.value || !name || name.length > 40 || !validPoint(point)) return false;
    if (id && !places.value.some(place => place.id === id)) return false;
    const place = { id: id ?? crypto.randomUUID(), label: name, lat: point.lat, lon: point.lon };
    return persist(id ? places.value.map(old => old.id === id ? place : old) : [...places.value, place]);
  }
  return { places, error, save, remove: (id: string) => persist(places.value.filter(place => place.id !== id)) };
}
