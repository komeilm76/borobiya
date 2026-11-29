import { z } from "zod";

/** A small, stable set of profile illustrations, not arbitrary icon names from a request. */
export const responderIconSchema = z.enum([
  "general", "medical", "fire", "mountain", "water", "transport", "animal"
]);
export type ResponderIcon = z.infer<typeof responderIconSchema>;
