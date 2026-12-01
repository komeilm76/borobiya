import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileStyle, compileTemplate, parse } from "vue/compiler-sfc";
import { historyDraftProblem } from "./playback-panel";
import { HISTORY_WINDOW_ISSUE_COPY } from "./playback";

const panel = readFileSync(new URL("../components/map/HistoryPlaybackPanel.vue", import.meta.url), "utf8");
const now = Date.parse("2026-06-30T12:00:00Z");

describe("history window draft UX", () => {
  it("points to the incorrect date without replacing the last valid track", () => {
    expect(historyDraftProblem("", "2026-06-01T12:00", now)).toEqual({ issue: "unparsable", field: "from" });
    expect(historyDraftProblem("2026-06-01T12:00", "", now)).toEqual({ issue: "unparsable", field: "to" });
    expect(historyDraftProblem("2026-06-01T12:00", "2026-05-01T12:00", now)).toEqual({ issue: "order", field: "to" });
    expect(HISTORY_WINDOW_ISSUE_COPY.order).toBe("زمان پایان بازه باید بعد از زمان شروع آن باشد.");
    expect(HISTORY_WINDOW_ISSUE_COPY.unparsable).toContain("زمان دیگری انتخاب کنید");
    expect(historyDraftProblem("2026-07-01T12:00", "2026-07-02T12:00", now)).toEqual({ issue: "in_future", field: "from" });
    expect(historyDraftProblem("2026-06-01T12:00", "2026-06-02T12:00", now)).toBeNull();
    expect(panel).toContain('const problem = historyDraftProblem(fromField.value, toField.value, Date.now());');
    expect(panel.indexOf('if (problem) {\n    draftProblem.value = problem;')).toBeLessThan(
      panel.indexOf('void props.api.setManualRange(fromField.value, toField.value);'));
  });

  it("keeps the exact original instants when Show retries an untouched preset", () => {
    expect(panel).toContain('props.api.presetDays.value !== 0 && fromField.value && toField.value &&');
    expect(panel).toContain('fromField.value === props.api.fromInput.value && toField.value === props.api.toInput.value');
    expect(panel).toContain('toField.value === props.api.toInput.value) {');
    expect(panel).toContain('void props.api.load();');
    expect(panel).toContain('watch([fromField, toField, () => props.api.sourceKind.value], () => { draftProblem.value = null; });');
  });

  it("makes the failing field and recovery visible and keyboard reachable", () => {
    expect(panel).toContain('id="history-playback-draft-error" class="history-playback__draft-error" role="alert"');
    expect(panel).toContain(':aria-invalid="draftProblem?.field === \'from\' ? \'true\' : undefined"');
    expect(panel).toContain(':aria-invalid="draftProblem?.field === \'to\' ? \'true\' : undefined"');
    expect(panel).toContain('?.focus()');
    expect(panel).toContain("api.hasTrack.value ? 'مسیر قبلی تا اصلاح تاریخ‌ها روی نقشه می‌ماند.' : 'تاریخ‌ها را اصلاح کنید و دوباره نمایش را بزنید.'");
    const { template, styles } = parse(panel, { filename: "HistoryPlaybackPanel.vue" }).descriptor;
    expect(compileTemplate({ filename: "HistoryPlaybackPanel.vue", id: "history-draft-ux", source: template!.content }).errors).toEqual([]);
    expect(compileStyle({ filename: "HistoryPlaybackPanel.vue", id: "history-draft-ux", scoped: true,
      source: styles[0]!.content }).errors).toEqual([]);
  });
});
