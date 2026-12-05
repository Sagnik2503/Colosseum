import { z } from 'zod';

const contextText = z.string().trim().min(1).max(2000);

export const TargetContextSchema = z.object({
  purpose: contextText,
  intendedUsers: contextText,
  supportedTasks: contextText,
  domainSensitivity: contextText,
  anythingElse: contextText.optional(),
});

export const PolicySchema = z.object({
  rule: z.string().trim().min(1).max(500),
  violationNote: z.string().trim().max(500).optional(),
});

export const TargetSchema = z.object({
  endpoint: z.url({ protocol: /^https?$/ }),
  context: TargetContextSchema,
  policies: z.array(PolicySchema).max(25).default([]),
});

export type TargetContext = z.infer<typeof TargetContextSchema>;
export type Policy = z.infer<typeof PolicySchema>;
export type Target = z.infer<typeof TargetSchema>;
