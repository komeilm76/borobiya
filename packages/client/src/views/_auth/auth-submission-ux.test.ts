import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileTemplate, parse } from "vue/compiler-sfc";

const login = readFileSync(new URL("./LoginView.vue", import.meta.url), "utf8");
const register = readFileSync(new URL("./RegisterView.vue", import.meta.url), "utf8");
const recovery = readFileSync(new URL("./ForgotPasswordView.vue", import.meta.url), "utf8");

describe("account forms: repeat submission and corrected drafts", () => {
  it("does not submit the same credentials twice when Enter fires while a request is pending", () => {
    expect(login).toContain('async function submitLogin(): Promise<void> {\n  if (submitting.value) return;');
    expect(register).toContain('async function submitRegistration(): Promise<void> {\n  if (submitting.value) return;');
    for (const name of ["requestQuestions", "verifyAnswers", "resetPassword"]) {
      expect(recovery).toContain(`async function ${name}(): Promise<void> {\n  if (submitting.value) return;`);
    }
    for (const source of [login, register, recovery]) {
      expect(source).toContain('submitting.value = true;');
      expect(source).toContain('finally {\n    submitting.value = false;');
    }
  });

  it("clears errors for the old input only when a corrected draft is entered", () => {
    expect(login).toContain('watch([username, password], () => { if (!submitting.value) formError.value = ""; });');
    expect(login).toContain('watch(username, () => { usernameError.value = ""; });');
    expect(login).toContain('watch(password, () => { passwordError.value = ""; });');
    expect(register).toContain('watch([username, password, confirmPassword, answers], () => {');
    expect(recovery).toContain('watch([username, challengeQuestions, newPassword, confirmPassword, step], () => {');
    for (const source of [login, register, recovery]) {
      expect(source).toContain('if (!submitting.value) formError.value = "";');
      expect(source).toContain('role="alert"');
    }
    expect(register).toContain('}, { deep: true });');
    expect(recovery).toContain('}, { deep: true });');
  });

  it("points login users to the specific invalid field without leaking account details", () => {
    expect(login).toContain(':error-messages="usernameError"');
    expect(login).toContain(':error-messages="passwordError"');
    expect(login).toContain('parsed.error.issues.some(issue => issue.path[0] === "username")');
    expect(login).toContain('parsed.error.issues.some(issue => issue.path[0] === "password")');
    expect(login).toContain('document.querySelector<HTMLInputElement>(usernameError.value ?');
    expect(login).toContain('formError.value = friendlyErrorMessage(error');
  });

  it("prevents repeat catalog fetches when retrying registration", () => {
    expect(register).toContain('if (catalogPending) return;');
    expect(register).toContain('catalogPending = true;');
    expect(register).toContain('catalogPending = false;');
    expect(register).toContain(':loading="loadingQuestions" :disabled="loadingQuestions" @click="loadCatalog"');
  });

  it("still compiles the three account forms", () => {
    for (const [name, source] of [["LoginView", login], ["RegisterView", register], ["ForgotPasswordView", recovery]]) {
      const { template } = parse(source, { filename: `${name}.vue` }).descriptor;
      expect(compileTemplate({ filename: `${name}.vue`, id: name, source: template!.content }).errors).toEqual([]);
    }
  });
});
