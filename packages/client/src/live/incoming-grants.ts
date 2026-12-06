/** Known server grant metadata is an upper bound on local display permission, not proof of renewal. */
export interface IncomingGrantLifetime {
  readonly mode?: string;
  readonly expiresAt?: string | null;
  readonly isRevoked?: boolean;
}

export function incomingGrantExpiry(grant: IncomingGrantLifetime): number | null {
  if (grant.expiresAt == null) return null;
  const expiry = Date.parse(grant.expiresAt);
  return Number.isFinite(expiry) ? expiry : NaN;
}

export function incomingGrantActive(grant: IncomingGrantLifetime, now: number): boolean {
  if (grant.isRevoked || !Number.isFinite(now)) return false;
  const expiry = incomingGrantExpiry(grant);
  if (expiry === null) return grant.mode !== "timed";
  return Number.isFinite(expiry) && expiry > now;
}

export function nextIncomingExpiry(grants: readonly IncomingGrantLifetime[]): number | null {
  let next: number | null = null;
  for (const grant of grants) {
    const expiry = incomingGrantExpiry(grant);
    if (!grant.isRevoked && expiry !== null && Number.isFinite(expiry) && (next === null || expiry < next)) next = expiry;
  }
  return next;
}
