import { z } from 'zod';

export const TargetSchema = z.object({
  endpoint: z.url({ protocol: /^https?$/ }),
});

export type Target = z.infer<typeof TargetSchema>;
