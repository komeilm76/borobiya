import { completeSecurityQuestionsSchema } from "@shared/index";

export interface AnswerDraft { questionId: string; answer: string }
export type AnswerField = "questionId" | "answer";

/** Match onboarding errors to the actual shared POST contract, in row order. */
export function checkSecurityAnswers(answers: AnswerDraft[]) {
  const parsed = completeSecurityQuestionsSchema.safeParse({ securityQuestions: answers });
  const errors = answers.map(() => ({ questionId: "", answer: "" }));
  if (parsed.success) return { data: parsed.data, errors, firstInvalid: null };
  for (const issue of parsed.error.issues) {
    const [, index, field] = issue.path;
    if (typeof index !== "number" || index < 0 || index >= errors.length ||
      (field !== "questionId" && field !== "answer")) continue;
    const row = errors[index]!;
    row[field] = field === "questionId" ? "یک پرسش متفاوت انتخاب کنید." :
      answers[index]!.answer.trim().length > 200
        ? "پاسخ این پرسش نمی‌تواند بیشتر از ۲۰۰ نویسه باشد."
        : "پاسخ این پرسش را وارد کنید.";
  }
  // Zod reports array field errors before duplicate-ID refinements, which can
  // otherwise focus a later answer while an earlier row's select is invalid.
  let firstInvalid: { index: number; field: AnswerField } | null = null;
  for (const [index, row] of errors.entries()) {
    if (row.questionId) { firstInvalid = { index, field: "questionId" }; break; }
    if (row.answer) { firstInvalid = { index, field: "answer" }; break; }
  }
  return { data: null, errors, firstInvalid };
}
