import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { recoveryResetErrors } from "./recovery-reset-validation";

const view = readFileSync(new URL("./ForgotPasswordView.vue", import.meta.url), "utf8");
const valid = { resetToken: "recovery-ticket", newPassword: "password123", confirmPassword: "password123" };

describe("password recovery feedback from the shared contract", () => {
  it("reports both problems rather than only the mismatch when the password is also weak", () => {
    const result = recoveryResetErrors({ ...valid, newPassword: "abc", confirmPassword: "different123" });
    expect(result.data).toBeNull();
    expect(result.password).toContain("۸ نویسه");
    expect(result.confirmation).toContain("یکسان نیستند");
    expect(result.form).toBe("");
  });

  it("identifies the failing field and the recovery action for a missing token", () => {
    const mismatch = recoveryResetErrors({ ...valid, confirmPassword: "other123" });
    expect(mismatch.password).toBe("");
    expect(mismatch.confirmation).toContain("یکسان نیستند");
    expect(mismatch.form).toBe("");
    expect(recoveryResetErrors({ ...valid, newPassword: "a1".repeat(513), confirmPassword: "a1".repeat(513) }).password).toContain("۱۰۲۴");
    expect(recoveryResetErrors({ ...valid, resetToken: "" }).form).toContain("دوباره شروع کنید");
    expect(recoveryResetErrors(valid)).toMatchObject({ data: valid, password: "", confirmation: "", form: "" });
  });

  it("renders field errors and focuses the first problem, with a restart path for expired recovery", () => {
    expect(view).toContain('recoveryResetErrors({');
    expect(view).toContain('body: checked.data');
    expect(view).toContain(':error-messages="passwordError"');
    expect(view).toContain(':error-messages="confirmationError"');
    expect(view).toContain('checked.form ? \'#recovery-restart\' : passwordError.value ? \'input[name="new-password"]\'');
    expect(view).toContain('await nextTick();');
    expect(view).toContain('newPassword.value = "";');
    expect(view).toContain('confirmPassword.value = "";');
  });
});
