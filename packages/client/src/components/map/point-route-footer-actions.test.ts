import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sheet = readFileSync(new URL("./PointRouteSheet.vue", import.meta.url), "utf8");

describe("selected trip footer actions", () => {
  it("uses an icon-only send action and keeps the bookmark immediately beside it", () => {
    const actions = sheet.slice(sheet.indexOf('<div class="point-route__actions point-route__actions--initial">'), sheet.indexOf("</div>", sheet.indexOf('<div class="point-route__actions point-route__actions--initial">')));
    expect(actions).toContain('class="point-route__send" icon="mdi-share-variant"');
    expect(actions).toContain('aria-label="ارسال مقصد سفر"');
    // The footer is RTL, so its first DOM action sits at the right edge.
    // Close is rightmost and Send is immediately beside it to the left.
    expect(actions.indexOf("point-route__remove")).toBeLessThan(actions.indexOf("point-route__send"));
    expect(actions.indexOf("point-route__send")).toBeLessThan(actions.indexOf("point-route__bookmark"));
    expect(actions.indexOf("point-route__bookmark")).toBeLessThan(actions.indexOf("point-route__travel"));
    expect(actions).toContain('class="point-route__travel"');
    expect(actions).toContain('class="point-route__remove" icon="mdi-close"');
  });

  it("replaces repeated destination title details in the header with the editable search field", () => {
    const header = sheet.slice(sheet.indexOf("<header class=\"point-route__header\">"), sheet.indexOf("</header>"));
    expect(header).toContain('class="point-route__search point-route__search--mobile" :model-value="searchTerm"');
    expect(header).toContain('aria-label="جست‌وجوی مقصد یا مکان"');
    expect(header).toContain('class="point-route__search--desktop" icon="mdi-magnify"');
    expect(header).toContain('@click="emit(\'search\')"');
    expect(sheet).toContain(".point-route__search--mobile { display: none;");
    expect(sheet).toContain(".point-route__search--desktop { display: inline-flex;");
    expect(sheet).toContain(".point-route__search--mobile { display: block; }");
    expect(sheet).toContain(".point-route__search--desktop { display: none; }");
    expect(header).not.toContain("api.title.value");
    expect(header).not.toContain("point-route__headings");
  });

  it("gives the header more outer padding while preserving the footer spacing", () => {
    expect(sheet).toContain("min-height: 54px; padding: .65rem .85rem;");
    expect(sheet).not.toContain("point-route-shell--search-place");
    expect(sheet).toContain("padding: .65rem .85rem calc(.65rem + env(safe-area-inset-bottom, 0px))");
  });

  it("moves the confirmed cancel action from the header into both footer states", () => {
    const header = sheet.slice(sheet.indexOf("<header class=\"point-route__header\">"), sheet.indexOf("</header>"));
    expect(header).not.toContain("point-route-remove-button");
    expect(sheet.match(/id="point-route-remove-button"/g)).toHaveLength(2);
    expect(sheet).toContain('@click="requestDelete"');
    expect(sheet).toContain('<v-dialog v-model="confirmDeleteOpen"');
    expect(sheet).toContain("class=\"point-route__actions point-route__actions--plan\"");
  });
});
