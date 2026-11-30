import { z } from "zod";

/** Vetted category symbols (also accepted by the legacy account-icon contract); never accept raw MDI names. */
export const responderIconSchema = z.enum([
  "general", "medical", "fire", "mountain", "water", "transport", "animal",
  "technical", "heating", "mechanic", "machinery", "ride"
]);
export type ResponderIcon = z.infer<typeof responderIconSchema>;
