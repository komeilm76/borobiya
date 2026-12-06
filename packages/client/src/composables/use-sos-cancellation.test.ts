import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { effectScope, ref } from "vue";
import type { CancellationReason } from "@shared/index";
import { useSosCancellation } from "./use-sos-cancellation";
import { cancelSosRequest, listSosCancellationReasons } from "../api/sos";
import { ApiError } from "../api/http";

vi.mock("../api/sos", () => ({
  cancelSosRequest: vi.fn(),
  listSosCancellationReasons: vi.fn()
}));

const requesterId = "c0000000-0000-4000-8000-000000000001";
const reasons: CancellationReason[] = [
  { id: "c0000000-0000-4000-8000-000000000002", type: "requester", key: "resolved",
    label: "Resolved", labelFa: "رفع شد", requiresCustomText: false, isActive: true },
  { id: "c0000000-0000-4000-8000-000000000003", type: "requester", key: "other",
    label: "Other", labelFa: "سایر", requiresCustomText: true, isActive: true }
];
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (cause: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(listSosCancellationReasons).mockResolvedValue(reasons);
  vi.mocked(cancelSosRequest).mockResolvedValue();
});

describe("requester SOS cancellation confirmation", () => {
  it("keeps the reason selector and explicit confirmation in the post-submit sheet", () => {
    const sheet = readFileSync(new URL("../components/sos/SosRequestSheet.vue", import.meta.url), "utf8");
    expect(sheet).toContain('v-if="cancellation.cancelled.value"');
    expect(sheet).toContain('<SosCancellationDialog :managed-back="managedBack" :cancellation="cancellation" @after-leave="restoreCancellationFocus" />');
    const dialog = readFileSync(new URL("../components/sos/SosCancellationDialog.vue", import.meta.url), "utf8");
    expect(dialog).toContain('v-radio-group v-if="cancellation.reasons.value.length"');
    expect(dialog).toContain(':disabled="!cancellation.canConfirm.value"');
    expect(dialog).toContain('cancellation.selected.value?.requiresCustomText');
    expect(dialog).toContain('cancellation.confirm()');
    expect(dialog).toContain('cancellation.error.value');
  });

  it("keeps the SOS cancel confirmation reachable on narrow and short screens", () => {
    const dialog = readFileSync(new URL("../components/sos/SosCancellationDialog.vue", import.meta.url), "utf8");
    expect(dialog).toContain('max-width="500" scrollable');
    expect(dialog).toContain('<v-card-actions class="sos-cancel-actions">');
    const phone = dialog.split("@media (max-width: 599px) {")[1]?.split("\n}\n</style>")[0] ?? "";
    expect(phone).toContain('.sos-cancel-actions { flex-direction: column; align-items: stretch; gap: 8px; }');
    expect(phone).toContain('.sos-cancel-actions :deep(.v-spacer) { display: none; }');
    expect(phone).toContain('.sos-cancel-actions :deep(.v-btn) { width: 100%; min-width: 0; min-height: 44px; height: auto; margin: 0; }');
    expect(phone).toContain('.sos-cancel-actions :deep(.v-btn__content) { white-space: normal; text-align: center; }');
    expect(dialog).toContain(':disabled="!cancellation.canConfirm.value" @click="cancellation.confirm()"');
  });

  it("requires an explicit reason, validates Other, and never sends twice while saving", async () => {
    const token = ref<string | null>("token");
    const id = ref<string | null>(requesterId);
    const cancel = useSosCancellation(token, id, ref("owner"));
    await cancel.show();
    expect(cancel.canConfirm.value).toBe(false);
    await cancel.confirm();
    expect(cancelSosRequest).not.toHaveBeenCalled();
    cancel.reasonId.value = reasons[1]!.id;
    cancel.customReason.value = "too short";
    expect(cancel.canConfirm.value).toBe(false);
    cancel.customReason.value = "The emergency has resolved.";
    expect(cancel.canConfirm.value).toBe(true);
    const pending = deferred<void>();
    vi.mocked(cancelSosRequest).mockReturnValueOnce(pending.promise);
    const sending = cancel.confirm();
    expect(cancel.submitting.value).toBe(true);
    cancel.dismiss();
    expect(cancel.open.value).toBe(true);
    await cancel.confirm();
    expect(cancelSosRequest).toHaveBeenCalledTimes(1);
    expect(cancelSosRequest).toHaveBeenCalledWith(requesterId, "token", reasons[1]!.id, "The emergency has resolved.");
    pending.resolve();
    await sending;
    expect(cancel.cancelled.value).toBe(true);
    expect(cancel.open.value).toBe(false);
  });

  it("acknowledges a committed cancellation even if the bearer token refreshed during retry", async () => {
    const token = ref<string | null>("old-token");
    const cancel = useSosCancellation(token, ref(requesterId), ref("owner"));
    await cancel.show();
    cancel.reasonId.value = reasons[0]!.id;
    const pending = deferred<void>();
    vi.mocked(cancelSosRequest).mockReturnValueOnce(pending.promise);
    const saving = cancel.confirm();
    token.value = "new-token"; // requestJson retried a 401 and committed with this token
    pending.resolve();
    await saving;
    expect(cancel.cancelled.value).toBe(true);
    expect(cancel.open.value).toBe(false);
  });

  it("does not show a previous account's pending cancellation result after switching users", async () => {
    const token = ref<string | null>("old-token");
    const owner = ref<string | null>("owner");
    const cancel = useSosCancellation(token, ref(requesterId), owner);
    await cancel.show();
    cancel.reasonId.value = reasons[0]!.id;
    const pending = deferred<void>();
    vi.mocked(cancelSosRequest).mockReturnValueOnce(pending.promise);
    const saving = cancel.confirm();
    owner.value = "different-owner";
    token.value = "new-owner-token";
    pending.resolve();
    await saving;
    expect(cancel.cancelled.value).toBe(false);
  });

  it("invalidates a confirmation when its SOS changes, even across a same-tick ID round trip", async () => {
    const id = ref<string | null>(requesterId);
    const replacementId = "c0000000-0000-4000-8000-000000000006";
    const cancel = useSosCancellation(ref("token"), id, ref("owner"));
    await cancel.show();
    cancel.reasonId.value = reasons[0]!.id;
    expect(cancel.canConfirm.value).toBe(true);
    id.value = replacementId;
    expect(cancel.canConfirm.value).toBe(false);
    expect(cancel.open.value).toBe(false);
    await cancel.confirm();
    expect(cancelSosRequest).not.toHaveBeenCalled();
    id.value = requesterId;
    expect(cancel.open.value).toBe(false); // A->B->A cannot reuse the prior consent.
    expect(cancel.canConfirm.value).toBe(false);
    id.value = replacementId;
    await cancel.show();
    cancel.reasonId.value = reasons[0]!.id;
    await cancel.confirm();
    expect(cancelSosRequest).toHaveBeenCalledOnce();
    expect(cancelSosRequest).toHaveBeenCalledWith(replacementId, "token", reasons[0]!.id, undefined);
  });

  it("cannot submit a dismissed confirmation or reuse it after the account signs out", async () => {
    const token = ref<string | null>("token");
    const cancel = useSosCancellation(token, ref(requesterId), ref("owner"));
    await cancel.show();
    cancel.reasonId.value = reasons[0]!.id;
    cancel.dismiss();
    expect(cancel.canConfirm.value).toBe(false);
    await cancel.confirm();
    expect(cancelSosRequest).not.toHaveBeenCalled();
    await cancel.show();
    cancel.reasonId.value = reasons[0]!.id;
    token.value = null;
    expect(cancel.open.value).toBe(false);
    expect(cancel.reasons.value).toEqual([]);
    expect(cancel.canConfirm.value).toBe(false);
  });

  it("keeps same-session bearer renewal but revokes confirmation on direct session replacement", async () => {
    const owner = "owner";
    const bearer = (sessionId: string, nonce = 0) =>
      `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ sub: owner, sessionId, nonce }))}.signature`;
    const token = ref<string | null>(bearer("session-a"));
    const cancel = useSosCancellation(token, ref(requesterId), ref(owner));
    await cancel.show();
    cancel.reasonId.value = reasons[0]!.id;
    token.value = bearer("session-a", 1);
    expect(cancel.open.value).toBe(true);
    expect(cancel.canConfirm.value).toBe(true);
    token.value = bearer("session-b");
    expect(cancel.open.value).toBe(false);
    expect(cancel.reasons.value).toEqual([]);
    expect(cancel.canConfirm.value).toBe(false);
    await cancel.confirm();
    expect(cancelSosRequest).not.toHaveBeenCalled();
  });

  it("ignores a late reason list after the request ID changes during loading", async () => {
    const id = ref<string | null>(requesterId);
    const cancel = useSosCancellation(ref("token"), id, ref("owner"));
    const pending = deferred<CancellationReason[]>();
    vi.mocked(listSosCancellationReasons).mockReturnValueOnce(pending.promise);
    const loading = cancel.show();
    id.value = "c0000000-0000-4000-8000-000000000006";
    pending.resolve(reasons);
    await loading;
    expect(cancel.open.value).toBe(false);
    expect(cancel.reasons.value).toEqual([]);
    expect(cancel.loading.value).toBe(false);
  });

  it("clears an in-flight cancellation when the sheet scope is disposed", async () => {
    const scope = effectScope();
    const cancel = scope.run(() => useSosCancellation(ref("token"), ref(requesterId), ref("owner")))!;
    await cancel.show();
    cancel.reasonId.value = reasons[0]!.id;
    const pending = deferred<void>();
    vi.mocked(cancelSosRequest).mockReturnValueOnce(pending.promise);
    const saving = cancel.confirm();
    scope.stop();
    expect(cancel.open.value).toBe(false);
    expect(cancel.reasons.value).toEqual([]);
    pending.resolve();
    await saving;
    expect(cancel.cancelled.value).toBe(false);
    expect(cancel.submitting.value).toBe(false);
  });

  it("drops a pending cancellation on reset even if the same account reopens the dialog", async () => {
    const cancel = useSosCancellation(ref("token"), ref(requesterId), ref("owner"));
    await cancel.show();
    cancel.reasonId.value = reasons[0]!.id;
    const oldRequest = deferred<void>();
    const newRequest = deferred<void>();
    vi.mocked(cancelSosRequest).mockReturnValueOnce(oldRequest.promise).mockReturnValueOnce(newRequest.promise);
    const previous = cancel.confirm();

    cancel.reset(); // account/panel lifecycle changed while the first request was pending
    expect(cancel.open.value).toBe(false);
    expect(cancel.submitting.value).toBe(false);
    await cancel.show();
    cancel.reasonId.value = reasons[0]!.id;
    const current = cancel.confirm();
    expect(cancel.submitting.value).toBe(true);
    oldRequest.resolve();
    await previous;
    expect(cancel.cancelled.value).toBe(false);
    expect(cancel.open.value).toBe(true);
    expect(cancel.submitting.value).toBe(true); // older finally must not unlock the new request

    newRequest.resolve();
    await current;
    expect(cancel.cancelled.value).toBe(true);
    expect(cancel.submitting.value).toBe(false);
  });

  it("surfaces a conflict without claiming cancellation and supports a fresh retry", async () => {
    const cancel = useSosCancellation(ref("token"), ref(requesterId), ref("owner"));
    await cancel.show();
    cancel.reasonId.value = reasons[0]!.id;
    vi.mocked(cancelSosRequest).mockRejectedValueOnce(new Error("Already in progress"));
    await cancel.confirm();
    expect(cancel.cancelled.value).toBe(false);
    expect(cancel.error.value).toBeTruthy();
    expect(cancel.open.value).toBe(true);
    await cancel.confirm();
    expect(cancel.cancelled.value).toBe(true);
  });

  it("shows an accepted-mission conflict without suggesting another unsafe cancellation", async () => {
    const cancel = useSosCancellation(ref("token"), ref(requesterId), ref("owner"));
    await cancel.show();
    cancel.reasonId.value = reasons[0]!.id;
    vi.mocked(cancelSosRequest).mockRejectedValueOnce(new ApiError(409, "SOS_ALREADY_IN_PROGRESS", "In progress"));
    await cancel.confirm();
    expect(cancel.cancelled.value).toBe(false);
    expect(cancel.error.value).toContain("لغوی ثبت نشد");
    expect(cancel.canConfirm.value).toBe(false);
    await cancel.confirm();
    expect(cancelSosRequest).toHaveBeenCalledTimes(1);
  });

  it("does not offer cached cancellation reasons when a reopened dialog cannot verify them", async () => {
    const cancel = useSosCancellation(ref("token"), ref(requesterId), ref("owner"));
    await cancel.show();
    expect(cancel.reasons.value).toEqual(reasons);
    cancel.dismiss();
    vi.mocked(listSosCancellationReasons).mockRejectedValueOnce(new Error("offline"));
    const failedRead = cancel.show();
    expect(cancel.reasons.value).toEqual([]); // Hide the previous list before a new read settles.
    await failedRead;
    expect(cancel.error.value).toBeTruthy();
    expect(cancel.reasons.value).toEqual([]); // The dialog's Retry button is only shown with no reasons.
    cancel.reasonId.value = reasons[0]!.id;
    expect(cancel.canConfirm.value).toBe(false);
    await cancel.confirm();
    expect(cancelSosRequest).not.toHaveBeenCalled();

    await cancel.show();
    expect(cancel.error.value).toBeNull();
    expect(cancel.reasons.value).toEqual(reasons);
  });

  it("drops a late catalog response when the dialog has closed and requires a fresh token", async () => {
    const token = ref<string | null>("token");
    const cancel = useSosCancellation(token, ref(requesterId), ref("owner"));
    const pending = deferred<CancellationReason[]>();
    vi.mocked(listSosCancellationReasons).mockReturnValueOnce(pending.promise);
    const loading = cancel.show();
    cancel.dismiss();
    pending.resolve(reasons);
    await loading;
    expect(cancel.reasons.value).toEqual([]);
    token.value = null;
    await cancel.show();
    expect(cancel.open.value).toBe(false);
    expect(listSosCancellationReasons).toHaveBeenCalledTimes(1);
  });
  it("keeps a pending requester write locked across same-login JWT renewal and acknowledges it once", async () => {
    const bearer = (nonce: number) => `e30.${btoa(JSON.stringify({ sub: "owner", sessionId: "same-login", nonce }))}.sig`;
    const token = ref<string | null>(bearer(0));
    const scope = effectScope();
    const cancel = scope.run(() => useSosCancellation(token, ref(requesterId), ref("owner")))!;
    try {
      await cancel.show(); cancel.reasonId.value = reasons[0]!.id;
      const response = deferred<void>(); vi.mocked(cancelSosRequest).mockReturnValueOnce(response.promise);
      const write = cancel.confirm(); token.value = bearer(1);
      cancel.dismiss(); await cancel.confirm();
      expect(cancel.open.value).toBe(true); expect(cancel.submitting.value).toBe(true);
      expect(cancelSosRequest).toHaveBeenCalledOnce();
      response.resolve(); await write;
      expect(cancel.cancelled.value).toBe(true); expect(cancel.submitting.value).toBe(false);
    } finally { scope.stop(); }
  });

  it("does not let an old login's held conflict poison a new login's in-flight cancellation", async () => {
    const bearer = (sessionId: string) => `e30.${btoa(JSON.stringify({ sub: "owner", sessionId }))}.sig`;
    const token = ref<string | null>(bearer("old-login")), scope = effectScope();
    const cancel = scope.run(() => useSosCancellation(token, ref(requesterId), ref("owner")))!;
    try {
      const old = deferred<void>(), fresh = deferred<void>();
      vi.mocked(cancelSosRequest).mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise);
      await cancel.show(); cancel.reasonId.value = reasons[0]!.id; const oldWrite = cancel.confirm();
      token.value = bearer("new-login"); expect(cancel.open.value).toBe(false);
      await cancel.show(); cancel.reasonId.value = reasons[0]!.id; const newWrite = cancel.confirm();
      old.reject(new ApiError(409, "SOS_ALREADY_IN_PROGRESS", "late conflict")); await oldWrite;
      expect(cancel.blocked.value).toBe(false); expect(cancel.error.value).toBeNull();
      expect(cancel.submitting.value).toBe(true); expect(cancel.open.value).toBe(true);
      fresh.resolve(); await newWrite; expect(cancel.cancelled.value).toBe(true);
    } finally { scope.stop(); }
  });

});
