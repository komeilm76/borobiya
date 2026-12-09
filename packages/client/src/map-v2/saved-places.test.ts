import { effectScope, ref } from "vue";
import { describe, expect, it, vi } from "vitest";
import { parseSavedPlaces, readSavedPlaces, savedPlacesKey, validPoint, writeSavedPlaces, type SavedPlace } from "./saved-places";
import { useSavedPlaces } from "./use-saved-places";
const place: SavedPlace = { id: "home", label: "خانه", lat: 35.7, lon: 51.4 };
describe("V2 saved-place persistence", () => {
  it("reads existing V1 keys and strips unknown fields", () => {
    expect(savedPlacesKey("one")).toBe("borobiya:saved-places:one");
    expect(parseSavedPlaces(JSON.stringify([{ ...place, label: "  خانه  ", secret: true }]))).toEqual([place]);
  });
  it("rejects corrupt, duplicate, out-of-range and oversized data", () => {
    expect(parseSavedPlaces("{" )).toEqual([]);
    expect(parseSavedPlaces("{}" )).toEqual([]);
    expect(parseSavedPlaces(JSON.stringify([null, place, place, { ...place, id: "bad", lat: 91 }, { ...place, id: "blank", label: " " }, { ...place, id: "long", label: "x".repeat(41) }]))).toEqual([place]);
    expect(validPoint({ lat: NaN, lon: 0 })).toBe(false);
    expect(validPoint({ lat: 0, lon: Infinity })).toBe(false);
  });
  it("does not access storage for a missing owner and handles denied storage", () => {
    const denied = { getItem: () => { throw Error(); }, setItem: () => { throw Error(); } };
    expect(readSavedPlaces(denied, "one")).toEqual([]);
    expect(readSavedPlaces(denied, null)).toEqual([]);
    expect(writeSavedPlaces(denied, "one", [])).toBe(false);
    expect(writeSavedPlaces(null, "one", [])).toBe(false);
  });
  it("caps stored input to 30 validated places", () => {
    const places = Array.from({ length: 40 }, (_, id) => ({ ...place, id: String(id) }));
    expect(parseSavedPlaces(JSON.stringify(places))).toHaveLength(30);
    expect(writeSavedPlaces({ getItem: () => null, setItem: () => undefined }, "one", places)).toBe(false);
  });
  it("isolates accounts, supports CRUD and does not mutate UI on a failed write", () => {
    const values = new Map<string, string>(); let denied = false;
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => {
      if (denied) throw Error("quota"); values.set(key, value);
    } };
    const scope = effectScope(); const owner = ref<string | null>("one");
    const saved = scope.run(() => useSavedPlaces(owner, storage))!;
    expect(saved.save("خانه", place)).toBe(true);
    const id = saved.places.value[0]!.id;
    expect(saved.save("کار", place, id)).toBe(true);
    owner.value = "two"; expect(saved.places.value).toEqual([]);
    owner.value = "one"; expect(saved.places.value[0]!.label).toBe("کار");
    denied = true; expect(saved.remove(id)).toBe(false); expect(saved.places.value).toHaveLength(1);
    expect(saved.error.value).not.toBeNull(); denied = false;
    expect(saved.remove(id)).toBe(true); expect(saved.places.value).toEqual([]);
    scope.stop();
  });
  it("rejects retained persistence callbacks after scope disposal", () => {
    const storage = { getItem: () => JSON.stringify([place]), setItem: vi.fn() };
    const scope = effectScope(), owner = ref<string | null>("one");
    const saved = scope.run(() => useSavedPlaces(owner, storage))!; scope.stop();
    expect(saved.save("کار", place, place.id)).toBe(false);
    expect(saved.remove(place.id)).toBe(false); expect(storage.setItem).not.toHaveBeenCalled();
  });

});
