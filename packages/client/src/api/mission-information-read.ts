export const MISSION_INFORMATION_DEADLINE_MS = 12_000;

/** Whole read budget: headers, auth recovery, body and validation, not just fetch setup. */
export async function readMissionInformation<T>(read: (signal: AbortSignal) => Promise<T>, signal?: AbortSignal): Promise<T> {
  if (signal?.aborted) throw new DOMException("Mission information cancelled", "AbortError");
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let rejectPending: (error: Error) => void = () => undefined;
  const onAbort = () => {
    rejectPending(new DOMException("Mission information cancelled", "AbortError"));
    controller.abort();
  };
  try {
    const deadline = new Promise<never>((_, reject) => {
      rejectPending = reject;
      signal?.addEventListener("abort", onAbort, { once: true });
      timer = setTimeout(() => {
        reject(new Error("MISSION_INFORMATION_UNAVAILABLE"));
        controller.abort();
      }, MISSION_INFORMATION_DEADLINE_MS);
    });
    if (signal?.aborted) { onAbort(); return await deadline; }
    return await Promise.race([read(controller.signal), deadline]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    rejectPending = () => undefined;
    signal?.removeEventListener("abort", onAbort);
  }
}
