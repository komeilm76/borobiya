import { mapModeAvailability, type MapMode } from "@/map/map-mode-policy";

export const workspaceSections = [
  { id: "trips", label: "سفرها", icon: "mdi-routes" },
  { id: "missions", label: "مأموریت‌ها", icon: "mdi-lifebuoy" },
  { id: "sharing", label: "همراهان", icon: "mdi-account-group-outline" },
  { id: "history", label: "تاریخچه", icon: "mdi-map-clock-outline" }
] as const;

export interface WorkspaceState {
  role: string | undefined;
  missionActive: boolean;
  assignmentVerified: boolean;
  tripActive: boolean;
}

export function sectionAvailability(state: WorkspaceState) {
  return { ...mapModeAvailability(state.tripActive, state.missionActive, state.assignmentVerified),
    missions: state.role === "user" && (state.missionActive || !state.tripActive) };
}

export function resolveSection(requested: unknown, state: WorkspaceState): MapMode {
  const allowed = sectionAvailability(state);
  const candidate = workspaceSections.find(section => section.id === requested)?.id;
  if (candidate && allowed[candidate]) return candidate;
  if (state.missionActive && allowed.missions) return "missions";
  if (allowed.trips) return "trips";
  return "sharing";
}

export function sectionReason(section: MapMode, state: WorkspaceState): string {
  const label = workspaceSections.find(item => item.id === section)!.label;
  if (section === "missions" && state.role !== "user") return `${label}؛ ویژهٔ امدادگر`;
  if (sectionAvailability(state)[section]) return label;
  if (state.missionActive) return `${label}؛ تا پایان مأموریت در دسترس نیست`;
  if (state.tripActive) return `${label}؛ ابتدا راهبری سفر را پایان دهید`;
  return `${label}؛ در انتظار تأیید وضعیت مأموریت`;
}

export function canPlanTrip(state: WorkspaceState): boolean {
  return (state.role === "user" || state.role === "admin") && !state.missionActive && !state.tripActive && (state.role !== "user" || state.assignmentVerified);
}
