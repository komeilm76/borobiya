import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileTemplate, parse } from "vue/compiler-sfc";

const source = readFileSync(new URL("./AdminDispatchView.vue", import.meta.url), "utf8");
const shell = readFileSync(new URL("../../App.vue", import.meta.url), "utf8");
const template = parse(source).descriptor.template!.content;
const css = parse(source).descriptor.styles[0]!.content;

describe("fullscreen dispatch workspace (source-pinned; no Vue mount)", () => {
  it("uses the map shell and preserves map state across incident query changes", () => {
    expect(shell).toContain('route.name === "admin-dispatch"');
    expect(shell).toContain("route.name === 'admin-dispatch' ? route.path : route.fullPath");
    expect(css).toContain('height: 100dvh; max-width: none;');
    expect(css).toContain('.admin-dispatch__map-and-actions { position: absolute; inset: 0;');
    expect(css).toContain('.admin-dispatch__map-and-actions .dispatch-map-wrapper > :deep(.map-canvas)');
    expect(css).toContain('width: 100%; height: 100%; min-height: 0;');
    expect(compileTemplate({ filename: "AdminDispatchView.vue", id: "dispatch-layout", source: template }).errors).toEqual([]);
  });

  it("pins the SOS queue ahead of nearby responders, with the selected incident over the map", () => {
    const nearby = template.indexOf('id="dispatch-nearby"');
    const queue = template.indexOf('id="dispatch-queue"');
    const map = template.indexOf('id="dispatch-map"');
    const incident = template.indexOf('id="dispatch-incident"');
    expect(nearby).toBeGreaterThan(0);
    expect(queue).toBeLessThan(nearby);
    expect(nearby).toBeLessThan(map);
    expect(map).toBeLessThan(incident);
    expect(template).toContain('id="dispatch-sidebar"');
    expect(template).toContain('id="dispatch-incident-panel"');
    expect(template).toContain('id="dispatch-incident-toggle"');
    expect(template).toContain('v-show="incidentExpanded" id="dispatch-incident-content"');
    expect(source).toContain('const compactDispatch = useMediaQuery("(max-width: 900px)")');
    expect(source).toContain('incidentExpanded.value = !compactDispatch.value;');
    expect(css).toContain('overflow-y: auto; overscroll-behavior: contain;');
    expect(css).toContain('.admin-dispatch__incident-panel {');
    expect(css).toContain('display: flex; flex-direction: column; overflow: hidden; pointer-events: auto;');
    expect(css).toContain('#dispatch-incident-content {\n  --dispatch-incident-inset: .3rem;\n  min-height: 0; overflow-y: auto; overscroll-behavior: contain;');
    expect(template).toContain('@click="toggleQueueRequest(item)"');
    expect(template).toContain('class="admin-dispatch__incident-header"');
    expect(template).toContain('aria-controls="dispatch-map"');
    expect(template).toContain('@click.stop="focusSelectedIncidentMap"');
    expect(template).toContain('v-if="compactDispatch" id="dispatch-action-22" class="admin-dispatch__photo-dispatch"');
    expect(template).toContain('v-else-if="compactDispatch" class="admin-dispatch__photo-fallback"');
    expect(source).toContain('frameSelectedIncident();');
    expect(template).toContain('id="dispatch-map-legend"');
    expect(template).toContain('id="dispatch-map-choices"');
  });

  it("provides local SOS search, admin user lookup and same-origin place/POI search", () => {
    expect(template).toContain('id="dispatch-search-input"');
    expect(template).toContain('v-for="item in matchedRequests"');
    expect(template).toContain('v-for="user in searchedUsers"');
    expect(template).toContain('v-for="(place, index) in searchedPlaces"');
    expect(source).toContain('listAdminUsers({ q: query, page: 1, limit: 8 }, token, controller.signal)');
    expect(source).toContain('searchPlaces({ q: query, limit: 8 }, controller.signal)');
    expect(source).toContain('placeSearchController?.abort();');
    expect(source).toContain('userSearchController?.abort();');
    expect(source).toContain('focusRequest(item);');
    expect(source).toContain('new mapLabelMarkerClass({ element: marker, anchor: "bottom" })');
    expect(source).toContain('marker.id = "dispatch-place-marker";');
    expect(source).toContain('title.textContent = place.name;');
    expect(source).toContain('query.startsWith("@")');
    expect(source).toContain('searchQuery.value.replace(/^@/, "")');
    expect(source).toContain('profileUserId.value = user.id;');
    expect(template).toContain('موقعیت تأییدشده‌ای در دسترس نیست');
    expect(template).toContain('id="dispatch-search-retry"');
    expect(template).toContain('id="dispatch-users-retry"');
  });

  it("hands mobile map-search results to a persistent destination instead of losing focus", () => {
    const handlers = source.slice(source.indexOf('function selectSearchRequest(item: SosRequestRecord): void {'),
      source.indexOf('const responderSearchInput = ref("");'));
    expect(handlers).toContain('focusMapSearchDestination("dispatch-incident-toggle", item.id);');
    expect(handlers).toContain('focusMapSearchDestination("dispatch-canvas-01");');
    expect(handlers).toContain('if (feature && mapInstance && mapReady.value) {');
    expect(handlers).toContain('else focusResponders();'); // No empty map jump before MapCanvas is ready.
    expect(handlers.match(/if \(compactDispatch.value && sheetExpanded.value\) setSheetExpanded\(false\);/g)).toHaveLength(2);
    expect(handlers.indexOf('mapSearch.value = "";\n  focusMapSearchDestination("dispatch-incident-toggle"')).toBeGreaterThan(0);
    const responder = handlers.slice(handlers.indexOf('function focusSearchResponder('), handlers.indexOf('function focusSearchUser('));
    expect(responder.indexOf('mapSearch.value = "";')).toBeLessThan(responder.indexOf('focusMapSearchDestination('));
    const place = handlers.slice(handlers.indexOf('function focusSearchPlace('));
    expect(place.indexOf('mapSearch.value = "";')).toBeLessThan(place.indexOf('focusMapSearchDestination('));
    const handoff = source.slice(source.indexOf('function focusMapSearchDestination('),
      source.indexOf('function selectSearchRequest('));
    expect(handoff).toContain('if (!compactDispatch.value) return;');
    expect(handoff).toContain('void nextTick(() => {');
    expect(handoff).toContain('adminSos.selectedRequest?.id !== requestId');
    expect(handoff).toContain('if (mapSearch.value) return;');
    expect(handoff).not.toContain('dispatch-search")?.contains(document.activeElement)'); // Touch may keep the input focused.
    expect(handoff).toContain('document.getElementById(targetId)?.focus({ preventScroll: true });');
  });

  it("returns mobile focus to the account search result after its profile closes", () => {
    const profileBranch = source.slice(source.indexOf('function focusSearchUser(user: UserProfile): void {'),
      source.indexOf('function searchUsernameOnMap(): void {'));
    expect(profileBranch).toContain('mapProfileReturn.value = compactDispatch.value');
    expect(profileBranch).toContain('profileUserId.value = user.id;');
    expect(profileBranch).not.toContain('mapSearch.value = "";'); // Preserve the result during the dialog.
    expect(template).toContain('@closed="restoreMapSearchProfileFocus"');
    expect(source).toContain('function restoreMapSearchProfileFocus(): void {');
    expect(source).toContain('if (!origin || !compactDispatch.value || adminSos.selectedId !== origin.selectedId ||');
    expect(source).toContain('mapSearch.value !== origin.query || hideDispatchSearch.value || adminSession.value !== origin.session) return;');
    expect(source).toContain('document.getElementById(`dispatch-search-account-${origin.userId}`)');
    expect(template).toContain('mapProfileReturn = null; profileUserId = null; senderProfileOpen = true');
    expect(source).toContain('if (active instanceof HTMLElement && active !== document.body && active.isConnected &&');
  });

  it("assigns CSS IDs to every dispatch button, card and input widget", () => {
    type Node = { type: number; tag?: string; props?: { type: number; name?: string;
      arg?: { content?: string }; value?: { content?: string } }[]; children?: Node[] };
    const controls = new Set(["v-btn", "button", "v-card", "v-list-item", "v-select",
      "v-text-field", "v-btn-toggle", "v-dialog", "v-checkbox-btn", "MapCanvas"]);
    const staticIds: string[] = [];
    function walk(node: Node): void {
      if (node.tag && controls.has(node.tag)) {
        const id = node.props?.find((prop) => prop.name === "id" ||
          (prop.name === "bind" && prop.arg?.content === "id"));
        expect(id, `${node.tag} at ${node.props?.[0]?.value?.content ?? "unnamed"}`).toBeDefined();
        if (id?.name === "id") staticIds.push(id.value!.content!);
      }
      for (const child of node.children ?? []) walk(child);
    }
    walk(parse(source).descriptor.template!.ast as Node);
    expect(new Set(staticIds).size).toBe(staticIds.length);
  });

  it("keeps the narrow layout usable and its actions identifiable", () => {
    expect(css).toContain('@media (max-width: 900px) {');
    expect(css).toContain('height: min(40dvh, 21rem);');
    const compactLayout = css.slice(css.indexOf('@media (max-width: 900px) {', css.indexOf('.admin-dispatch__search {')),
      css.indexOf('/* Dispatch rail: one calm surface'));
    expect(compactLayout).toContain('--dispatch-incident-top: 6rem;');
    expect(compactLayout).toContain('--dispatch-incident-top: 1rem;');
    expect(compactLayout).toContain('top: calc(var(--dispatch-incident-top) + env(safe-area-inset-top, 0px)); left: .75rem; right: .75rem;');
    expect(compactLayout).toContain('--dispatch-incident-bottom-clearance: 2rem;');
    expect(compactLayout).toContain('--dispatch-incident-bottom-clearance: .75rem;');
    expect(compactLayout).toContain('--dispatch-incident-available-height: calc(100dvh - var(--dispatch-current-sheet-height) - var(--dispatch-incident-top) - var(--dispatch-incident-bottom-clearance) - env(safe-area-inset-top, 0px));');
    expect(compactLayout).toContain('width: auto; max-height: var(--dispatch-incident-available-height);');
    expect(compactLayout).toContain('height: var(--dispatch-incident-available-height);');
    expect(compactLayout).toContain('.admin-dispatch__incident-panel--expanded #dispatch-incident-content { flex: 1 1 auto; }');
    expect(compactLayout).not.toContain('max-height: min(45dvh, 24rem');
    expect(compactLayout).not.toContain('.admin-dispatch__incident-status { height: auto;');
    expect(css).toContain('.admin-dispatch__incident-status { flex: none; max-width: 100%; white-space: nowrap; }');
    expect(css).toContain('.admin-dispatch__incident-status :deep(.v-chip__content) { white-space: nowrap; }');
    expect(css).toContain('.admin-dispatch__incident-name { display: inline-flex; flex: 1 1 6rem;');
    expect(css).toContain('.admin-dispatch__incident-summary {\n  display: flex; flex: 1 1 auto; flex-wrap: wrap; align-items: center;');
    expect(css).toContain('.admin-dispatch__priority-dot {\n  display: inline-block; flex: none; width: 9px; height: 9px;');
    expect(css).toContain('.admin-dispatch__sender { display: grid; grid-template-columns: 44px minmax(0, 1fr);');
    expect(css).not.toContain('.admin-dispatch__incident-panel .admin-dispatch__sender { grid-template-columns: 2rem');
    expect(css).toContain('#dispatch-incident-content {\n  --dispatch-incident-inset: .3rem;\n  min-height: 0; overflow-y: auto; overscroll-behavior: contain;');
    expect(source).toContain("'--dispatch-current-sheet-height': `${sheetDragHeight}px`");
    expect(compactLayout).toContain('--dispatch-current-sheet-height: var(--dispatch-expanded-sheet-height);');
    // Child map controls use offsets within the map card, not the outer sidebar width twice.
    expect(css).toContain('right: 4.25rem; left: 24rem;');
    expect(css).toContain('max-width: calc(100% - 28.5rem);');
    expect(css).not.toContain('max-width: calc(100% - var(--dispatch-sidebar-width) - 26rem);');
    expect(css).toContain('.admin-dispatch__map-and-actions .dispatch-map-choices {');
    expect(css).toContain('position: absolute; z-index: 15; right: calc(44px + 2rem);');
    expect(css).toContain('width: min(17rem, calc(100% - 44px - 2.75rem));');
    expect(css).not.toContain('right: .75rem; bottom: 4.5rem;'); // Phone must not undo the rail clearance.
    expect(css).toContain('flex-wrap: nowrap; overflow-x: auto; overflow-y: hidden;');
    expect(source).toContain('offset: dispatchFocusOffset()');
    expect(template).toContain(':id="`dispatch-sos-${item.id}`"');
    expect(template).toContain(':id="`dispatch-responder-${responder.userId}`"');
    expect(template).not.toContain('id="dispatch-recenter"');
    expect(template).toContain('<MapCanvas id="dispatch-canvas-01" tabindex="-1"');
    expect(template).toContain('id="dispatch-responders"');
    expect(template).toContain('id="dispatch-incident"');
    expect(template).not.toContain('صف را بررسی کنید، شواهد و موقعیت را بسنجید');
  });
});
