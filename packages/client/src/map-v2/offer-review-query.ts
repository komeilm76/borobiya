import type { LocationQuery } from "vue-router";
import { idSchema } from "@shared/index";

export function offerReviewIntent(query: LocationQuery) {
  const hasOffer = Object.hasOwn(query, "offer");
  const parsed = idSchema.safeParse(query.offer);
  return { open: hasOffer || query.inbox === "1", offerId: parsed.success ? parsed.data : null,
    invalid: hasOffer && !parsed.success };
}
export function withoutOfferReview(query: LocationQuery): LocationQuery {
  const next = { ...query }; delete next.offer; delete next.inbox; return next;
}
