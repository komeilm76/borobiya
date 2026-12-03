import { SOS_PRIORITY_PALETTE } from "@/sos/severity-palette";
import {
  rescuerCancellationEventSchema,
  sosNewRequestEventSchema,
  type RescuerCancellationEvent,
  type Severity,
  type SosRequestRecord,
  type NearestResponder
} from "@shared/index";

export interface SeverityAlertPresentation {
  color: string;
  label: string;
  badgeColor: "error" | "warning" | "info";
  frequenciesHz: readonly number[];
}

export const SOS_SEVERITY_PRESENTATION: Record<Severity, SeverityAlertPresentation> = {
  high: {
    color: SOS_PRIORITY_PALETTE.high.accent,
    label: "بحرانی (فوری)",
    badgeColor: "error",
    frequenciesHz: [880, 659.25, 880]
  },
  medium: {
    color: SOS_PRIORITY_PALETTE.medium.accent,
    label: "متوسط",
    badgeColor: "warning",
    frequenciesHz: [659.25, 523.25]
  },
  low: {
    color: SOS_PRIORITY_PALETTE.low.accent,
    label: "کم‌خطر",
    badgeColor: "info",
    frequenciesHz: [523.25]
  }
};

export interface SosStatusPresentation {
  label: string;
  queueLabel: string;
  icon: string;
  badgeColor: "warning" | "info" | "success" | "error" | "secondary";
}

export const SOS_STATUS_PRESENTATION: Record<SosRequestRecord["status"], SosStatusPresentation> = {
  pending: { label: "در انتظار اعزام", queueLabel: "منتظر اعزام", icon: "mdi-timer-sand", badgeColor: "warning" },
  dispatched: { label: "در انتظار پذیرش امدادگر", queueLabel: "منتظر پذیرش", icon: "mdi-send-outline", badgeColor: "info" },
  accepted: { label: "پذیرفته‌شده در مأموریت", queueLabel: "پذیرفته شد", icon: "mdi-account-check-outline", badgeColor: "success" },
  cancelled_by_requester: { label: "لغوشده توسط امدادخواه", queueLabel: "لغو توسط امدادخواه", icon: "mdi-close-circle-outline", badgeColor: "secondary" },
  cancelled_by_rescuer: { label: "لغو توسط امدادگر (نیازمند اعزام مجدد)", queueLabel: "نیازمند اعزام جایگزین", icon: "mdi-alert-circle-outline", badgeColor: "error" },
  expired: { label: "منقضی‌شده", queueLabel: "منقضی‌شده", icon: "mdi-timer-off-outline", badgeColor: "secondary" },
  completed: { label: "تکمیل‌شده", queueLabel: "تکمیل‌شده", icon: "mdi-check-circle-outline", badgeColor: "success" }
};

export function isDispatchableSosStatus(status: SosRequestRecord["status"]): boolean {
  return status === "pending" || status === "dispatched" || status === "cancelled_by_rescuer";
}

/** Clicking the active queue row clears the selection without refocusing the map. */
export function toggleSosQueueSelection(selectedId: string | null, clickedId: string): string | null {
  return selectedId === clickedId ? null : clickedId;
}

const persianOneDecimal = new Intl.NumberFormat("fa-IR", {
  minimumFractionDigits: 1, maximumFractionDigits: 1
});

export function formatResponderDistance(metres: number): string {
  if (!Number.isFinite(metres) || metres < 0) return "نامشخص";
  // Choose the unit after rounding: 999.6 m should not render as "۱٬۰۰۰ متر".
  const wholeMetres = Math.round(metres);
  if (wholeMetres < 1000) return `${wholeMetres.toLocaleString("fa-IR")} متر`;
  return `${persianOneDecimal.format(metres / 1000)} کیلومتر`;
}

export function formatResponderRating(rating: number): string {
  return persianOneDecimal.format(rating);
}

/** The picker displays @username, but the API searches the bare account name. */
export function normalizeResponderSearch(value: string): string {
  return value.trim().replace(/^@/, "").trim();
}

export interface SosAlertGeoFeature {
  type: "Feature";
  id: string;
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
  properties: {
    id: string;
    severity: Severity;
    color: string;
    isSelected: boolean;
    isDimmed: boolean;
    isManual: boolean;
    status: SosRequestRecord["status"];
  };
}

export interface SosAlertsFeatureCollection {
  type: "FeatureCollection";
  features: SosAlertGeoFeature[];
}

export interface AudioOscillatorLike {
  type: OscillatorType;
  frequency: { setValueAtTime(value: number, startTime: number): void };
  connect(destination: unknown): void;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface AudioGainLike {
  gain: {
    setValueAtTime(value: number, startTime: number): void;
    linearRampToValueAtTime(value: number, endTime: number): void;
    exponentialRampToValueAtTime(value: number, endTime: number): void;
  };
  connect(destination: unknown): void;
}

export interface AlertAudioContextLike {
  readonly currentTime: number;
  readonly state?: string;
  readonly destination: unknown;
  createOscillator(): AudioOscillatorLike;
  createGain(): AudioGainLike;
  resume?(): Promise<void>;
  close?(): Promise<void>;
}

/** Validates an incoming `sos:new-request` Socket.IO payload before mutating admin state. */
export function parseSosNewRequestPayload(payload: unknown): SosRequestRecord | null {
  const parsed = sosNewRequestEventSchema.safeParse(payload);
  return parsed.success ? parsed.data.sosRequest : null;
}

/** Reject participant-scoped or malformed cancellation events before displaying admin-only fields. */
export type AdminRescuerCancellationAlert = RescuerCancellationEvent & {
  rescuerLocation: { lat: number; lon: number } | null;
  reviewRequired: boolean;
};

export function parseAdminRescuerCancellationPayload(payload: unknown): AdminRescuerCancellationAlert | null {
  const parsed = rescuerCancellationEventSchema.safeParse(payload);
  if (!parsed.success || parsed.data.rescuerLocation === undefined ||
      typeof parsed.data.reviewRequired !== "boolean") return null;
  return parsed.data as AdminRescuerCancellationAlert;
}

/** Deterministic newest-first ordering (`createdAt DESC`, `id ASC` tie-breaker). */
export function sortSosRequests(items: readonly SosRequestRecord[]): SosRequestRecord[] {
  return [...items].sort((left, right) => {
    const timeDelta = Date.parse(right.createdAt) - Date.parse(left.createdAt);
    if (timeDelta !== 0 && !Number.isNaN(timeDelta)) return timeDelta;
    return left.id.localeCompare(right.id);
  });
}

function mergeSingleSosRecord(existing: SosRequestRecord, incoming: SosRequestRecord): SosRequestRecord {
  return {
    ...existing,
    ...incoming,
    photoUrl: incoming.photoUrl ?? existing.photoUrl
  };
}

/**
 * Inserts or updates a live SOS request record.
 *
 * `isNew` is `true` strictly on the first sighting of `incoming.id` so follow-up broadcasts for the
 * same request (such as photo evidence attachment right after creation) update `photoUrl` in place
 * without re-triggering the audible siren chime.
 */
export function upsertSosAlert(
  current: readonly SosRequestRecord[],
  incoming: SosRequestRecord
): { items: SosRequestRecord[]; isNew: boolean; record: SosRequestRecord } {
  const existingIndex = current.findIndex((item) => item.id === incoming.id);
  if (existingIndex === -1) {
    return {
      items: sortSosRequests([incoming, ...current]),
      isNew: true,
      record: incoming
    };
  }

  const merged = mergeSingleSosRecord(current[existingIndex]!, incoming);
  const next = current.map((item, idx) => (idx === existingIndex ? merged : item));
  return {
    items: sortSosRequests(next),
    isNew: false,
    record: merged
  };
}

/**
 * Merges a paginated REST snapshot without discarding newer socket events that arrived while the
 * HTTP fetch was in flight.
 */
export function mergeSosAlertSnapshot(
  current: readonly SosRequestRecord[],
  snapshot: readonly SosRequestRecord[],
  options: { replaceAll?: boolean } = {}
): SosRequestRecord[] {
  const byId = new Map<string, SosRequestRecord>();
  if (!options.replaceAll) {
    for (const item of current) {
      byId.set(item.id, item);
    }
  }
  for (const item of snapshot) {
    const prior = byId.get(item.id);
    byId.set(item.id, prior ? mergeSingleSosRecord(prior, item) : item);
  }
  return sortSosRequests([...byId.values()]);
}

// White exclamation marks stay legible on the same priority accents as the list and form.
export const SOS_MAP_MARKER_COLORS: Record<Severity, string> = {
  high: SOS_PRIORITY_PALETTE.high.accent,
  medium: SOS_PRIORITY_PALETTE.medium.accent,
  low: SOS_PRIORITY_PALETTE.low.accent
};
// Other incidents stay recognizable and clickable while a selected SOS and
// its nearby responders stand out. Never use opacity 0 (MapLibre hit-testing).
export const SOS_DIMMED_OPACITY = 0.48;

/** A rescuer cancellation needs immediate redispatch; otherwise both selected
 * and unselected map symbols must keep the incident's actual priority hue. */
export function sosMapPriority(status: string, severity: Severity): Severity {
  return status === "cancelled_by_rescuer" ? "high" : severity;
}

/** Keep the operator's currently selected incident on the map during follow-up,
 * even if a status change removes it from the active queue filter. Never add it
 * back to that queue or duplicate a marker already present in the map set. */
export function dispatchMapRequests(visible: readonly SosRequestRecord[], selected: SosRequestRecord | null): readonly SosRequestRecord[] {
  return selected && !visible.some((item) => item.id === selected.id) ? [...visible, selected] : visible;
}

/** Builds the MapLibre GeoJSON feature collection for pulsing severity-colored SOS markers. */
export function buildSosAlertsGeoJson(
  requests: readonly SosRequestRecord[],
  selectedId: string | null
): SosAlertsFeatureCollection {
  // An unresolved deep link is not yet a visible selection: keep all pins bright.
  const hasSelected = selectedId !== null && requests.some((req) => req.id === selectedId);
  return {
    type: "FeatureCollection",
    features: requests.map((req) => ({
      type: "Feature",
      id: req.id,
      geometry: {
        type: "Point",
        coordinates: [req.location.lon, req.location.lat]
      },
      properties: {
        id: req.id,
        severity: req.severity,
        color: SOS_MAP_MARKER_COLORS[sosMapPriority(req.status, req.severity)],
        isSelected: req.id === selectedId,
        isDimmed: hasSelected && req.id !== selectedId,
        isManual: req.location.isManual,
        status: req.status
      }
    }))
  };
}

/** Only qualified nearest suggestions with a recorded point belong on the
 * dispatch map. A manual username search must never turn into a GPS lookup. */
export function buildEligibleResponderGeoJson(responders: readonly NearestResponder[], selectedIds: readonly string[] = []) {
  const selected = new Set(selectedIds);
  return {
    type: "FeatureCollection" as const,
    features: responders.filter((row) => row.distance !== null && row.categoryName !== null &&
      row.position && Number.isFinite(row.position.lat) && Number.isFinite(row.position.lon) &&
      Math.abs(row.position.lat) <= 90 && Math.abs(row.position.lon) <= 180)
      .map((row) => ({
        type: "Feature" as const,
        id: row.userId,
        geometry: { type: "Point" as const, coordinates: [row.position!.lon, row.position!.lat] as [number, number] },
        properties: { id: row.userId, username: row.username, distance: row.distance, isSelected: selected.has(row.userId) }
      }))
  };
}

function defaultAudioContextFactory(): AlertAudioContextLike | null {
  if (typeof globalThis === "undefined") return null;
  const Ctor = (
    globalThis as unknown as {
      AudioContext?: new () => AlertAudioContextLike;
      webkitAudioContext?: new () => AlertAudioContextLike;
    }
  ).AudioContext ?? (
    globalThis as unknown as {
      webkitAudioContext?: new () => AlertAudioContextLike;
    }
  ).webkitAudioContext;
  return Ctor ? new Ctor() : null;
}

/**
 * Plays a short severity-graded emergency chime via Web Audio API and closes the `AudioContext`
 * afterwards so repeated alerts never hit browser `AudioContext` instance limits.
 */
export async function playSosAlertSound(
  severity: Severity,
  options: {
    muted?: boolean;
    createContext?: () => AlertAudioContextLike | null;
    scheduleClose?: (fn: () => void, delayMs: number) => void;
  } = {}
): Promise<boolean> {
  if (options.muted) return false;

  let context: AlertAudioContextLike | null = null;
  try {
    context = (options.createContext ?? defaultAudioContextFactory)();
    if (!context) return false;
    const activeContext = context;

    if (activeContext.state === "suspended" && activeContext.resume) {
      await activeContext.resume();
    }

    const notes = SOS_SEVERITY_PRESENTATION[severity].frequenciesHz;
    const stepSeconds = 0.16;
    const noteDuration = 0.13;
    const baseTime = activeContext.currentTime + 0.01;

    notes.forEach((hz, index) => {
      const start = baseTime + index * stepSeconds;
      const stop = start + noteDuration;
      const osc = activeContext.createOscillator();
      const gain = activeContext.createGain();
      osc.type = severity === "high" ? "triangle" : "sine";
      osc.frequency.setValueAtTime(hz, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.22, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, stop);
      osc.connect(gain);
      gain.connect(activeContext.destination);
      osc.start(start);
      osc.stop(stop + 0.01);
    });

    const totalMs = Math.ceil((notes.length * stepSeconds + 0.2) * 1000);
    const schedule = options.scheduleClose ?? ((fn, ms) => setTimeout(fn, ms));
    schedule(() => {
      void activeContext.close?.().catch(() => {});
    }, totalMs);

    return true;
  } catch {
    // Autoplay policies block ungestured audio until first click; close any
    // created context so repeated failures never exhaust AudioContext limits.
    void context?.close?.().catch(() => {});
    return false;
  }
}
