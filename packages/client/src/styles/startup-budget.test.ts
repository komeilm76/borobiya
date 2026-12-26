import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Deployment/entry regressions without mounting a browser-only map or auth store.
const app = readFileSync(new URL("../App.vue", import.meta.url), "utf8");
const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
const main = readFileSync(new URL("../main.ts", import.meta.url), "utf8");
const vuetifyPlugin = readFileSync(new URL("../plugins/vuetify.ts", import.meta.url), "utf8");
const nginx = readFileSync(new URL("../../../../nginx.vm.conf", import.meta.url), "utf8");
const viteConfig = readFileSync(new URL("../../vite.config.ts", import.meta.url), "utf8");
const activityStores = readFileSync(new URL("../composables/use-app-activity-stores.ts", import.meta.url), "utf8");
const postLogin = readFileSync(new URL("../router/post-login.ts", import.meta.url), "utf8");

describe("slow-network first load", () => {
  it("keeps map-only shell components out of public and login entry chunks", () => {
    for (const component of ["MapSidebar", "MapProposalSidebar", "SosRequestSheet"]) {
      expect(app).toContain(`const ${component} = defineAsyncComponent(() => import("./components/`);
      expect(app).toContain(`<${component}`);
      expect(app).not.toContain(`import ${component} from`);
    }
    // SOS is still mounted as soon as a session arrives, not on its first click.
    expect(app).toContain('<SosRequestSheet v-if="showSosButton"');
    expect(main).toContain('import "@fontsource-variable/vazirmatn/wght.css";');
    // Vuetify styles are foundational: keep its theme contrast, shape and transition rules.
    expect(vuetifyPlugin).toContain('import "vuetify/styles";');
    expect(main).not.toContain('import "./styles/auth.css"');
    expect(main).not.toContain('import "./styles/public.css"');
    const audienceStyles = readFileSync(new URL("./audience-style-loader.ts", import.meta.url), "utf8");
    expect(audienceStyles).toContain('await import("./auth.css")');
    expect(audienceStyles).toContain('await import("./public.css")');
    expect(main).not.toContain('void registerMapCacheWorker()');
    const canvas = readFileSync(new URL("../components/map/MapCanvas.vue", import.meta.url), "utf8");
    expect(canvas).toContain('prepareMapRuntime(registerMapCacheWorker, () => import("maplibre-gl"))');
  });

  it("keeps the app heartbeat dormant until a verified user session is available", () => {
    expect(app).toContain('const heartbeatEligible = computed(() => auth.isAuthenticated && auth.user?.role === "user" && !auth.mustCompleteSecurityQuestions);');
    expect(app).toContain('watch(heartbeatEligible, (eligible) => {');
    expect(app).toContain('if (!eligible) {\n    if (activityTimer) clearInterval(activityTimer);\n    activityTimer = null;');
    expect(app).toContain('if (!activityTimer) activityTimer = setInterval(runActivityHeartbeat, 30_000);');
    expect(app).toContain('const broadcast = shallowRef<ReturnType<typeof useBroadcastStore> | null>(null);');
    expect(app).toContain('broadcastLoad = import("./stores/broadcast").then');
    expect(app).toContain('accountSessionKey(auth.user.id, auth.accessToken) !== identity');
    expect(app).toContain('broadcastLoadIdentity === identity');
    expect(app).toContain('watch([heartbeatEligible, () => accountSessionKey(auth.user?.id ?? null, auth.accessToken)]');
    const mountedHeartbeat = app.slice(app.indexOf('onMounted(() => {', app.indexOf('function runActivityHeartbeat')),
      app.indexOf('onUnmounted(() => { if (activityTimer)'));
    expect(mountedHeartbeat).not.toContain('setInterval(');
  });

  it("defers user-only mission and proposal stores until the account session is verified", () => {
    expect(app).toContain("useAppActivityStores(auth, pinia)");
    expect(app).not.toMatch(/import\s+\{\s*use(?:ProposalInbox|RequesterMissionShare|RescuerMissionShare)Store\s*\}\s+from/);
    for (const store of ["proposal-inbox", "rescuer-mission-share", "requester-mission-share"]) {
      expect(activityStores).toContain(`import("@/stores/${store}")`);
    }
    expect(activityStores).toContain("identity.value !== requestedIdentity");
    expect(activityStores).toContain("flush: \"sync\"");
    expect(postLogin).toContain('await import("@/stores/rescuer-mission-share")');
    expect(postLogin).toContain("accountSessionKey(auth.user?.id ?? null, auth.accessToken) !== sessionKey");
  });

  it("shows a readable status before JavaScript and while a protected route verifies its session", () => {
    expect(html).toContain('<div id="app"><div id="startup-status" role="status" aria-live="polite">');
    expect(html).toContain('html[data-theme="dark"] #startup-status');
    expect(viteConfig).toContain('plugins: [inlineThemeBootstrap(), vue()');
    expect(viteConfig).toContain('return html.replace(tag, `<script>${script}</script>`);');
    expect(app).toContain('<div v-if="!Component" class="app-route-pending" role="status" aria-live="polite">');
  });

  it("compresses VM assets, caches fingerprinted chunks, and revalidates the entry HTML", () => {
    expect(nginx).toContain("gzip on;");
    expect(nginx).toContain("gzip_static on;");
    expect(viteConfig).toContain("gzipStaticAssets()");
    expect(nginx).toContain("gzip_types text/css application/javascript application/json image/svg+xml;");
    expect(nginx).toMatch(/location \^~ \/assets\/ \{\s*try_files \$uri =404;\s*add_header Cache-Control "public, max-age=31536000, immutable";/);
    expect(nginx).toMatch(/location = \/maplibre-gl-worker\.mjs \{\s*try_files \$uri =404;\s*add_header Cache-Control "public, max-age=300, must-revalidate";/);
    expect(nginx).toMatch(/location = \/index\.html \{\s*add_header Cache-Control "no-cache";/);
    expect(nginx).toContain("try_files $uri $uri/ /index.html;");
  });
});
