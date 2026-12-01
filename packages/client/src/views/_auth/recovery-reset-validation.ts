import { forgotPasswordResetSchema } from "@shared/index";

/** Derive field feedback from the same contract that the reset request sends. */
export function recoveryResetErrors(input: { resetToken: string; newPassword: string; confirmPassword: string }) {
  const parsed = forgotPasswordResetSchema.safeParse(input);
  if (parsed.success) return { data: parsed.data, password: "", confirmation: "", form: "" };
  const invalid = (field: string) => parsed.error.issues.some(({ path }) => path[0] === field);
  return {
    data: null,
    password: invalid("newPassword")
      ? input.newPassword.length > 1024
        ? "گذرواژهٔ تازه نباید بیشتر از ۱۰۲۴ نویسه باشد."
        : "گذرواژهٔ تازه باید دست‌کم ۸ نویسه و شامل یک حرف و یک عدد باشد."
      : "",
    confirmation: invalid("confirmPassword") ? "گذرواژه و تکرار آن یکسان نیستند." : "",
    form: invalid("resetToken") ? "درخواست بازیابی معتبر نیست؛ بازیابی را دوباره شروع کنید." : ""
  };
}
