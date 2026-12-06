import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../components/sharing/ShareDialog.vue", import.meta.url), "utf8");

describe("location-share mobile dialog (source-pinned; no Vue mount)", () => {
  it("does not call a debouncing or failed recipient search verified empty", () => {
    const hint = source.split('id="share-recipient-hint"')[1]?.split("</p>")[0];
    const empty = source.match(/<v-alert\s+v-else-if="([\s\S]*?)"\s+class="mt-2"/)?.[1];
    expect(hint).toContain('v-else-if="searchFailed"');
    expect(empty).toContain("!searchFailed && !searching");
    expect(empty).toContain("(termTooShort || searchVerified)");
    expect(source).toContain("verified: searchVerified");
  });

  it("keeps the form body scrollable while the live status and actions fit a narrow fullscreen footer", () => {
    expect(source).toContain(':fullscreen="fullscreen ?? $vuetify.display.xs"');
    expect(source).toContain("    scrollable\n");
    expect(source).toContain('<v-card-text class="share-dialog__body">');
    expect(source).toContain('<v-card-actions class="share-dialog__actions">');
    expect(source).toContain('<span class="share-dialog__status" role="status">{{ statusText }}</span>');
    expect(source).toContain('@click="submit"');
    const start = source.indexOf("@media (max-width: 599px) {");
    expect(start).toBeGreaterThan(-1);
    const phone = source.slice(start);
    expect(phone).toContain('.share-dialog__actions { flex-wrap: wrap; }');
    expect(phone).toContain('.share-dialog__status { flex: 1 1 100%; min-width: 0; overflow-wrap: anywhere; }');
    expect(phone).toContain('.share-dialog__actions :deep(.v-spacer) { display: none; }');
    expect(phone).toContain('.share-dialog__actions :deep(.v-btn) { flex: 1 1 100%; min-width: 0; min-height: 44px; height: auto; }');
    expect(phone).toContain('.share-dialog__actions :deep(.v-btn__content) { white-space: normal; text-align: center; }');
  });

  it("does not reopen a device chooser or publish a stale share result after the dialog/session ends", () => {
    expect(source).toContain('const submission = submissionFence.begin();');
    expect(source).toContain('if (!submissionFence.isCurrent(submission)) return;');
    expect(source).toMatch(/await createLocationHistoryShare\(historyBody, token\);\s*if \(!submissionFence\.isCurrent\(submission\)\) return;/);
    expect(source).toMatch(/await createLocationShare\(body, token\);\s*if \(!submissionFence\.isCurrent\(submission\)\) return;/);
    expect(source).toMatch(/await fetchUserDevices\(accessToken\.value!\)\.catch\(\(\) => \[\]\);\s*if \(!submissionFence\.isCurrent\(submission\)\) return;/);
    expect(source).not.toContain('knownDevices.value = await fetchUserDevices(token).catch(() => []);');
    expect(source).toContain('submissionFence.invalidate();');
    expect(source).toContain('onBeforeUnmount(() => { disposed = true; invalidateSubmission(); cancelPending(); });');
    expect(source).toContain('flush: "sync"');
  });

  it("clears recipients and pending search when a new JWT login replaces the same account", () => {
    expect(source).toContain('import { createShareSubmissionFence, shareSessionKey }');
    expect(source).toContain('const next = shareSessionKey(owner ?? null, token);');
    expect(source).toContain('const previous = shareSessionKey(previousOwner ?? null, previousToken);');
    expect(source).toContain('if (next === previous && owner === previousOwner) return;');
    expect(source).toMatch(/invalidateSubmission\(\);\s*recipients\.value = \[\];\s*searchTerm\.value = "";\s*cancelPending\(\);/);
  });

  it("does not dismiss an in-flight live or history grant with Escape/backdrop while its server write may still commit", () => {
    const main = source.split("</v-dialog>")[0];
    expect(main).toContain(':persistent="submitting"');
    expect(main).toContain(':disabled="submitting" @click="close"');
    expect(source).toContain('if (!value) invalidateSubmission();'); // Route/session teardown still fences late replies.
  });

  it("locks the draft before an async session refresh so repeat clicks cannot start competing grants", () => {
    const submit = source.split('async function submit(): Promise<void> {')[1]?.split('\nfunction issueText(')[0];
    expect(submit).toBeDefined();
    expect(submit).toContain('if (submitting.value) return;');
    const validation = submit!.indexOf('if (found.length > 0) {');
    const lock = submit!.indexOf('submitting.value = true;');
    const refresh = submit!.indexOf('await auth.ensureSession();');
    expect(validation).toBeGreaterThan(-1);
    expect(lock).toBeGreaterThan(validation);
    expect(refresh).toBeGreaterThan(lock);
    expect(submit!.match(/submitting\.value = true;/g)).toHaveLength(1);
    // isActive also unlocks when ensureSession returns without a bearer, so the sign-in error is actionable.
    expect(submit).toContain('if (submissionFence.isActive(submission)) submitting.value = false;');
  });

  it("clears a draft-specific refusal after an edit, and a failed device retry after a different choice", () => {
    expect(source).toContain('watch(draft, () => { if (!submitting.value) formError.value = null; });');
    expect(source).toContain('watch(chosenDeviceId, () => { if (deviceChooserOpen.value && !submitting.value) formError.value = null; });');
    expect(source).toContain('v-if="formError && !deviceChooserOpen"');
    const chooser = source.split('<v-dialog v-model="deviceChooserOpen"')[1]?.split('</v-dialog>')[0];
    expect(chooser).toBeDefined();
    expect(chooser).toContain('v-if="formError"');
    expect(chooser).toContain('role="alert"');
    expect(chooser).toContain('{{ formError }}');
    expect(source).toContain('friendlyErrorMessage(error, "اشتراک ثبت نشد. دوباره تلاش کنید.")'); // Rejection path remains visible.
  });

  it("keeps the multi-device chooser scrollable with reachable actions on short phones", () => {
    const chooser = source.split('<v-dialog v-model="deviceChooserOpen"')[1]?.split('</v-dialog>')[0];
    expect(chooser).toBeDefined();
    expect(source).toContain('<v-dialog v-model="deviceChooserOpen" max-width="480" scrollable :persistent="submitting || !managedBack" aria-labelledby="share-device-title"');
    expect(chooser).toContain(':close-on-back="!managedBack"');
    expect(chooser).toContain('<v-card-text class="share-device-chooser__body">');
    expect(source).toContain('.share-device-chooser__body { min-height: 0; overflow-y: auto; }');
    expect(source).toContain('.share-device-chooser__body :deep(.v-label) { white-space: normal; overflow-wrap: anywhere; }');
    expect(chooser).toContain('<v-radio-group v-model="chosenDeviceId"');
    expect(chooser).toContain('<v-card-actions class="share-device-chooser__actions">');
    expect(chooser).toContain(':disabled="submitting" @click="deviceChooserOpen = false"');
    expect(chooser).toContain(':disabled="submitting || !chosenDeviceId"');
    expect(chooser).toContain('hide-details :disabled="submitting"');
    expect(chooser).toContain(':loading="submitting"');
    const phone = source.split('@media (max-width: 599px) {')[1]!;
    expect(phone).toContain('.share-device-chooser__actions { flex-wrap: wrap; }');
    expect(phone).toContain('.share-device-chooser__actions :deep(.v-spacer) { display: none; }');
    expect(phone).toContain('.share-device-chooser__actions :deep(.v-btn) { flex: 1 1 100%; min-width: 0; min-height: 44px; height: auto; }');
    expect(phone).toContain('.share-device-chooser__actions :deep(.v-btn__content) { white-space: normal; text-align: center; }');
  });
});
