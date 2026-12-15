import { describe, expect, it } from "vitest";
import { loadRouteAudienceStyles, routeAudienceStyles } from "./audience-style-loader";

describe("route audience stylesheet policy", () => {
  it("loads auth styling for login, aliases and the protected onboarding page", () => {
    expect(routeAudienceStyles("/_auth/login")).toBe("auth");
    expect(routeAudienceStyles("/auth/register")).toBe("auth");
    expect(routeAudienceStyles("/_user/complete-security-questions")).toBe("auth");
  });

  it("loads public styling for public routes and the catch-all view", () => {
    expect(routeAudienceStyles("/_public/landing")).toBe("public");
    expect(routeAudienceStyles("/_public/health")).toBe("public");
    expect(routeAudienceStyles("/missing", "not-found")).toBe("public");
  });

  it("does not pull either audience stylesheet into user or admin routes", () => {
    expect(routeAudienceStyles("/_user/map", "user-map")).toBeNull();
    expect(routeAudienceStyles("/_admin/dispatch", "admin-dispatch")).toBeNull();
  });

  it("resolves each route's stylesheet before the router guard continues", async () => {
    await expect(loadRouteAudienceStyles("/_auth/login")).resolves.toBeUndefined();
    await expect(loadRouteAudienceStyles("/_public/landing")).resolves.toBeUndefined();
    await expect(loadRouteAudienceStyles("/_user/map", "user-map")).resolves.toBeUndefined();
  });
});
