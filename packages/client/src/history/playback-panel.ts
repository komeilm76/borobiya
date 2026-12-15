import { historyWindowIssue, localInputToIso, type HistoryWindowIssue } from "./playback";
import { formatFaNumber } from "@/datetime/format-fa-number";

/** Check a hand-edited range before replacing the currently displayed track.
 * The composable still validates every request; this layer only preserves the
 * previous map view while the user corrects an invalid draft. */
export function historyDraftProblem(fromInput: string, toInput: string, nowMs: number):
  { issue: HistoryWindowIssue; field: "from" | "to" } | null {
  const from = localInputToIso(fromInput);
  if (!from) return { issue: "unparsable", field: "from" };
  const to = localInputToIso(toInput);
  if (!to) return { issue: "unparsable", field: "to" };
  const issue = historyWindowIssue({ from, to }, nowMs);
  return issue ? { issue, field: issue === "in_future" ? "from" : "to" } : null;
}

/** Label for one of the panel's numeric playback speed options. */
export function playbackSpeedLabel(speed: number): string {
  return `${formatFaNumber(speed)}×`;
}

/** Start compact at every width; only an explicit shared-history deep link opens the controls. */
export function historyPanelInitiallyOpen(shareQuery: unknown): boolean {
  const shareId = Array.isArray(shareQuery) ? shareQuery[0] : shareQuery;
  return typeof shareId === "string" && shareId.trim().length > 0;
}
