import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkSecurityAnswers, type AnswerDraft } from "@/auth/security-answer-validation";

const view = readFileSync(new URL("./CompleteSecurityQuestionsView.vue", import.meta.url), "utf8");
const answers: AnswerDraft[] = Array.from({ length: 5 }, (_, index) => ({
  questionId: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
  answer: `answer ${index + 1}`
}));

describe("onboarding security question feedback", () => {
  it("accepts the shared five-answer POST contract", () => {
    expect(checkSecurityAnswers(answers)).toEqual({ data: { securityQuestions: answers },
      errors: answers.map(() => ({ questionId: "", answer: "" })), firstInvalid: null });
  });

  it("identifies missing, duplicate and overlong fields without losing the other rows", () => {
    const draft = answers.map(entry => ({ ...entry }));
    draft[0]!.questionId = "";
    draft[0]!.answer = "";
    draft[2]!.questionId = draft[1]!.questionId;
    draft[3]!.answer = "x".repeat(201);
    const result = checkSecurityAnswers(draft);
    expect(result.data).toBeNull();
    expect(result.firstInvalid).toEqual({ index: 0, field: "questionId" });
    expect(result.errors[0]?.questionId).toContain("پرسش");
    expect(result.errors[0]?.answer).toContain("پاسخ");
    expect(result.errors[2]?.questionId).toContain("متفاوت");
    expect(result.errors[3]?.answer).toContain("۲۰۰");
    expect(result.errors[4]).toEqual({ questionId: "", answer: "" });
    // Refinements can be reported after field errors even when their row comes first.
    draft[0] = { ...answers[0]! };
    expect(checkSecurityAnswers(draft).firstInvalid).toEqual({ index: 2, field: "questionId" });
  });

  it("guards Enter and provides the first invalid field with focus and a cleared-on-edit error", () => {
    expect(view).toContain('if (submitting.value || loadingQuestions.value || questions.value.length < 5) return;');
    expect(view).toContain('const checked = checkSecurityAnswers(answers.value);');
    expect(view).toContain('answerErrors.value = checked.errors;');
    expect(view).toContain('await nextTick();');
    expect(view).toContain('document.getElementById(`onboarding-${checked.firstInvalid.field === "questionId" ? "question" : "answer"}-${checked.firstInvalid.index}`)?.focus();');
    expect(view).toContain(':error-messages="answerErrors[index]?.questionId ?? \'\'"');
    expect(view).toContain(':error-messages="answerErrors[index]?.answer ?? \'\'"');
    expect(view).toContain('if (catalogPending) return;');
    expect(view).toContain('فقط هش یک‌طرفهٔ آن‌ها');
    expect(view).not.toContain('فقط پاسخ رمزنگاری‌شده');
  });
});
