import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { shareCreatedMessage } from "./share-feedback";

// Components are source-pinned here by the client test convention; the formatter is exercised directly.
const page = readFileSync(new URL("../views/_user/UserLocationSharesView.vue", import.meta.url), "utf8");

describe("sharing page after a confirmed grant", () => {
  it("announces whether the actual write created, extended, or mixed recipients", () => {
    expect(shareCreatedMessage({ mode: "timed", created: 1, reused: 0 })).toContain("ثبت شد");
    expect(shareCreatedMessage({ mode: "permanent", created: 0, reused: 1 })).toContain("تمدید شد");
    expect(shareCreatedMessage({ mode: "history", created: 1, reused: 1 })).toContain("ثبت و تمدید شد");
  });

  it("closes the filled form on success instead of allowing a repeat tap to extend the grant", () => {
    const handler = page.split("function onShared(result: ShareCreatedResult): void {")[1]?.split("\nwatch(shareOpen,")[0];
    expect(handler).toBeDefined();
    expect(handler).toContain("if (!shareOpen.value) return;");
    expect(handler).toContain("shareSuccess.value = shareCreatedMessage(result);");
    expect(handler).toContain("shareOpen.value = false;");
    expect(handler).toContain('void shareLists.value?.refresh();');
    expect(handler).toContain('void deviceSettings.refresh();');
    expect(handler).toContain('void broadcast.refreshPriority();');
  });

  it("keeps the confirmation visible and reachable after the phone/desktop dialog closes", () => {
    expect(page).toContain('v-if="shareSuccess && !shareOpen"');
    expect(page).toContain('role="status" aria-live="polite" tabindex="-1" closable');
    expect(page).toContain('document.getElementById("shares-create-success")?.focus({ preventScroll: true })');
    expect(page).toContain('watch(shareOpen, (open) => { if (open) shareSuccess.value = null; });');
    expect(page).toContain('watch(() => shareSessionKey(auth.user?.id ?? null, auth.accessToken), () => { shareSuccess.value = null; }, { flush: "sync" });');
  });
});
