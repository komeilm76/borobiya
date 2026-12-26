import type { ProposalInboxItem, Severity } from "@shared/index";
import { haversineMetres } from "@/geo/distance";
import { formatFaDateTime } from "@/datetime/format-fa-datetime";

export const proposalSeverity: Record<Severity, { label: string; tone: string }> = {
  high: { label: "فوری", tone: "urgent" },
  medium: { label: "متوسط", tone: "important" },
  low: { label: "کم‌خطر", tone: "standard" }
};

/** Approximate straight-line distance, never a promised driving distance or ETA. */
export function proposalDistance(
  from: { lat: number; lon: number } | null,
  to: ProposalInboxItem["details"]
): string {
  if (!from || !to) return "موقعیت شما ثبت نشده";
  const metres = haversineMetres(from, to.sosRequest.location);
  return metres < 1000 ? `${Math.round(metres)} متر فاصلهٔ مستقیم` :
    `${(metres / 1000).toFixed(1)} کیلومتر فاصلهٔ مستقیم`;
}

export function proposalTime(value: string): string {
  return formatFaDateTime(value, {
    options: { dateStyle: "medium", timeStyle: "short" },
    fallback: "زمان نامشخص"
  });
}
