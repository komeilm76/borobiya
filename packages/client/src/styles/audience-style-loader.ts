export type RouteAudienceStyles = "auth" | "public" | null;

/** Resolve which global audience stylesheet a route needs, without loading either one. */
export function routeAudienceStyles(path: string, routeName?: unknown): RouteAudienceStyles {
  if (path.startsWith("/_auth/") || path.startsWith("/auth/") || path === "/_user/complete-security-questions") {
    return "auth";
  }
  if (path.startsWith("/_public/") || routeName === "not-found") return "public";
  return null;
}

/** Load audience styles in the navigation guard so App.vue chrome is styled before the route renders. */
export async function loadRouteAudienceStyles(path: string, routeName?: unknown): Promise<void> {
  switch (routeAudienceStyles(path, routeName)) {
    case "auth":
      await import("./auth.css");
      break;
    case "public":
      await import("./public.css");
      break;
  }
}
