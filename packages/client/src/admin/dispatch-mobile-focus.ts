/** Focus destination after a mobile replacement alert action. The details
 * panel is the active task when expanded; otherwise the sheet owns focus. */
export function mobileDispatchStepTarget(hasSelection: boolean, hasRequest: boolean, incidentExpanded: boolean): string {
  if (hasRequest && incidentExpanded) return "dispatch-incident-toggle";
  if (hasRequest) return "dispatch-responders";
  return hasSelection ? "dispatch-action-30" : "dispatch-queue";
}

/** After a chip is removed, keep keyboard focus near its former position. */
export function nextHiddenResponderFocusId(ids: readonly string[], removedId: string): string | null {
  const index = ids.indexOf(removedId);
  if (index < 0) return null;
  return ids[index + 1] ?? ids[index - 1] ?? null;
}
