import type { ResponderIcon } from "@shared/index";

/** Only vetted, bundled MDI symbols can become responder category icons. */
export const responderIconOptions: readonly { value: ResponderIcon; icon: string; label: string }[] = [
  { value: "general", icon: "mdi-account-heart-outline", label: "امداد عمومی" },
  { value: "medical", icon: "mdi-medical-bag", label: "درمان و پزشکی" },
  { value: "fire", icon: "mdi-fire-truck", label: "آتش‌نشانی" },
  { value: "mountain", icon: "mdi-hiking", label: "نجات در کوهستان" },
  { value: "water", icon: "mdi-lifebuoy", label: "نجات در آب" },
  { value: "transport", icon: "mdi-ambulance", label: "حمل‌ونقل و امداد" },
  { value: "animal", icon: "mdi-paw-outline", label: "امداد حیوانات" },
  { value: "technical", icon: "mdi-tools", label: "تعمیرات و خدمات فنی" },
  { value: "heating", icon: "mdi-radiator", label: "تعمیر سیستم‌های گرمایشی" },
  { value: "mechanic", icon: "mdi-car-wrench", label: "مکانیک سیار و امداد خودرو" },
  { value: "machinery", icon: "mdi-cog-outline", label: "تعمیر ماشین‌آلات تخصصی" },
  { value: "ride", icon: "mdi-taxi", label: "حمل‌ونقل مسافر" }
];

export function responderIconName(value?: ResponderIcon): string {
  return responderIconOptions.find((option) => option.value === value)?.icon ?? responderIconOptions[0]!.icon;
}
