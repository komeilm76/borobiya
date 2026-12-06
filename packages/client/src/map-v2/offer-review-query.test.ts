import { describe, expect, it } from "vitest";
import { offerReviewIntent, withoutOfferReview } from "./offer-review-query";
const id = "11111111-1111-4111-8111-111111111111";
describe("V2 offer entry query", () => {
  it("opens an exact offer or the inbox without forcing a workspace/trip change", () => {
    expect(offerReviewIntent({ offer: id, tab: "trips" })).toEqual({ open: true, offerId: id, invalid: false });
    expect(offerReviewIntent({ inbox: "1" })).toEqual({ open: true, offerId: null, invalid: false });
    expect(offerReviewIntent({})).toEqual({ open: false, offerId: null, invalid: false });
  });
  it("does not silently select another offer for malformed, array or empty IDs", () => {
    for (const offer of ["", "unknown", null, [id, id]]) expect(offerReviewIntent({ offer })).toEqual({ open: true, offerId: null, invalid: true });
  });
  it("consumes only review keys and preserves unrelated query state", () => {
    const query = { offer: id, inbox: "1", tab: "sharing", custom: ["a", "b"] };
    expect(withoutOfferReview(query)).toEqual({ tab: "sharing", custom: ["a", "b"] }); expect(query.offer).toBe(id);
  });
});
