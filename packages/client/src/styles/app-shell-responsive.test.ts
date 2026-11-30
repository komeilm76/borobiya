import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Source-pinned layout checks; repo convention forbids mounting Vue SFCs in unit tests.
const app = readFileSync(new URL("../App.vue", import.meta.url), "utf8");
const shell = readFileSync(new URL("./tailwind.css", import.meta.url), "utf8");

describe("global shell at narrow widths", () => {
  it("keeps profile/appearance, proposal inbox and sections reachable while collapsing the redundant brand text", () => {
    expect(app).toContain('class="brand-link" to="/_public/landing" aria-label="بازگشت به صفحهٔ اصلی بوروبیا"');
    expect(app).toContain('<v-app-bar v-if="!isMapRoute && !isAuthRoute && !isPublicRoute" class="app-topbar px-sm-6" flat height="64">');
    expect(app).toContain('<AccountProfileMenu');
    expect(app).toContain('@change-theme="appTheme.setPreference"');
    expect(shell).toContain('.top-nav__sections { max-height: min(70dvh, 30rem); overflow-y: auto;');
    expect(app).toContain('@request-logout="logoutConfirmation.request()"');
    expect(app).toContain('aria-label="پیشنهادهای مأموریت"');
    expect(app).toContain('aria-label="باز کردن فهرست بخش‌ها"');
    expect(app).toContain('class="login-button" to="/_auth/login" color="primary" variant="flat"');
    const phone = shell.split("@media (max-width: 420px) {")[1]?.split("\n}")[0];
    expect(phone).toBeDefined();
    expect(phone).toContain(".brand-copy { display: none; }");
    expect(phone).toContain(".login-button { margin-inline-start: 0;");
    expect(phone).toContain(".app-topbar .v-toolbar__content { padding-inline:");
  });

  it("lets phone users scroll the last workspace action past the Broadcast/SOS rail without padding fullscreen maps", () => {
    expect(app).not.toContain("showGeneralShareButton");
    expect(shell).not.toContain(".app-shell--floating-actions");
    expect(shell).toContain('.app-shell--map .app-main {\n  min-height: 100dvh;\n  padding-top: 0 !important;\n  padding-bottom: 0 !important;');
  });

  it("does not leave a 100vh body strip beneath the dispatch workspace's 100dvh sheet", () => {
    expect(shell).toContain('body {\n  min-height: 100vh;');
    const phoneShell = shell.slice(shell.indexOf('@media (max-width: 599px) {'));
    expect(phoneShell).toContain('body:has(.app-shell--map .admin-dispatch) {\n    min-height: 100dvh; height: 100dvh; overflow: hidden;');
    expect(phoneShell).toContain('.app-shell--map { height: 100dvh; overflow: hidden; }');
  });

  it("keeps the logout action reachable on short, narrow screens without changing the confirmation lock", () => {
    expect(app).toMatch(/<v-dialog[\s\S]*?:model-value="logoutConfirmation\.open\.value"[\s\S]*?scrollable[\s\S]*?:persistent="logoutConfirmation\.submitting\.value"/);
    expect(app).toContain('<v-card-actions class="logout-confirm-actions">');
    expect(app).toContain(':disabled="logoutConfirmation.submitting.value" @click="logoutConfirmation.cancel()"');
    expect(app).toContain('@click="logoutConfirmation.confirm()"');
    // VDialog has no activator of its own: cancel must return keyboard focus to
    // whichever menu opened confirmation, not leave it on a removed dialog button.
    expect(app).toContain('@after-leave="restoreLogoutFocus"');
    expect(app).toContain('isMapRoute.value ? ".map-sidebar__menu-button" : ".account-profile__trigger"');
    expect(app).toContain('if (!auth.isAuthenticated || logoutConfirmation.open.value || logoutConfirmation.submitting.value) return;');
    const phone = app.split("@media (max-width: 599px) {")[1]?.split("\n}")[0];
    expect(phone).toBeDefined();
    expect(phone).toContain(".logout-confirm-actions { flex-direction: column; align-items: stretch;");
    expect(phone).toContain(".logout-confirm-actions :deep(.v-spacer) { display: none; }");
    expect(phone).toContain(".logout-confirm-actions :deep(.v-btn) { width: 100%; min-width: 0; min-height: 44px;");
    expect(phone).toContain(".logout-confirm-actions :deep(.v-btn__content) { white-space: normal;");
  });
});
