import { z } from "zod";

export const TargetSchema = z.object({
  name: z.string().min(1),
  endpoint: z.string().url(),
});

export type Target = z.infer<typeof TargetSchema>;