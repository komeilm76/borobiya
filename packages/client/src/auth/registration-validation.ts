import { registerSchema } from "@shared/index";
import { checkSecurityAnswers, type AnswerDraft } from "./security-answer-validation";

/** Field-level copy and focus order from the exact shared registration request contract. */
export function checkRegistrationDraft(input: {
  username: string; password: string; confirmPassword: string; securityQuestions: AnswerDraft[];
}) {
  const normalized = { ...input, username: input.username.trim().toLowerCase() };
  const parsed = registerSchema.safeParse(normalized);
  const questionCheck = checkSecurityAnswers(input.securityQuestions);
  if (parsed.success) return {
    data: parsed.data, username: "", password: "", confirmation: "",
    questionErrors: questionCheck.errors, firstInvalid: null
  };
  const invalid = (field: string) => parsed.error.issues.some(({ path }) => path[0] === field);
  const username = invalid("username") ? "نام کاربری باید ۳ تا ۳۰ نویسهٔ انگلیسی کوچک، عدد یا زیرخط باشد." : "";
  const password = invalid("password")
    ? input.password.length > 1024 ? "گذرواژه نباید بیشتر از ۱۰۲۴ نویسه باشد." : "گذرواژه باید دست‌کم ۸ نویسه و شامل یک حرف و یک عدد باشد."
    : "";
  const confirmation = invalid("confirmPassword") ? "گذرواژه و تکرار آن یکسان نیستند." : "";
  const firstInvalid = username ? 'input[name="username"]' : password ? 'input[name="new-password"]' :
    confirmation ? 'input[name="confirm-password"]' : questionCheck.firstInvalid
      ? `#register-${questionCheck.firstInvalid.field === "questionId" ? "question" : "answer"}-${questionCheck.firstInvalid.index}`
      : null;
  return { data: null, username, password, confirmation, questionErrors: questionCheck.errors, firstInvalid };
}
