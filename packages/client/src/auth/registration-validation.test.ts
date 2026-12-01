import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkRegistrationDraft } from "./registration-validation";

const view = readFileSync(new URL("../views/_auth/RegisterView.vue", import.meta.url), "utf8");
const valid = {
  username: "visitor_name", password: "example123", confirmPassword: "example123",
  securityQuestions: Array.from({ length: 5 }, (_, i) => ({
    questionId: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
    answer: `answer ${i}`
  }))
};

describe("registration field validation and focus", () => {
  it("uses the shared registration schema, normalizes the username and sends only valid data", () => {
    const result = checkRegistrationDraft({ ...valid, username: " VISITOR_NAME " });
    expect(result.data).toMatchObject({ username: "visitor_name" });
    expect(result.firstInvalid).toBeNull();
  });

  it("shows every independently invalid field, not only a password mismatch", () => {
    const result = checkRegistrationDraft({ ...valid, username: "!", password: "abc", confirmPassword: "other123",
      securityQuestions: valid.securityQuestions.map((entry, i) => i === 2 ? { ...entry, answer: "" } : entry) });
    expect(result.data).toBeNull();
    expect(result.username).toContain("۳ تا ۳۰");
    expect(result.password).toContain("۸ نویسه");
    expect(result.confirmation).toContain("یکسان نیستند");
    expect(result.questionErrors[2]?.answer).toContain("پاسخ");
    expect(result.firstInvalid).toBe('input[name="username"]');
  });

  it("focuses the first invalid question when credentials are valid", () => {
    const questions = valid.securityQuestions.map(entry => ({ ...entry }));
    questions[1]!.answer = "";
    questions[3]!.questionId = questions[2]!.questionId;
    const result = checkRegistrationDraft({ ...valid, securityQuestions: questions });
    expect(result.firstInvalid).toBe("#register-answer-1");
    expect(result.questionErrors[3]?.questionId).toContain("متفاوت");
  });

  it("keeps corrections local and returns keyboard focus after a server username conflict", () => {
    expect(view).toContain('async function submitRegistration(): Promise<void> {\n  if (submitting.value) return;');
    expect(view).toContain('if (loadingQuestions.value || questions.value.length < 5) return;');
    expect(view).toContain('const checked = checkRegistrationDraft({');
    expect(view).toContain('answerErrors.value = checked.questionErrors;');
    expect(view).toContain('document.querySelector<HTMLElement>(checked.firstInvalid)?.focus();');
    expect(view).toContain('if (usernameError.value) void nextTick(() => document.querySelector<HTMLInputElement>');
    for (const name of ["usernameError", "passwordError", "confirmationError"]) {
      expect(view).toContain(`:error-messages="${name}"`);
    }
  });
});
