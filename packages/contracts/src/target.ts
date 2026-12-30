import { z } from 'zod';
import { builtInCheckIds } from './check.ts';
import { ConnectionSchema, defaultConnection } from './connection.ts';

const contextText = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(2000, `${label} must be 2000 characters or fewer`);

export const TargetContextSchema = z.object({
  purpose: contextText('Purpose'),
  intendedUsers: contextText('Intended users'),
  supportedTasks: contextText('Supported tasks'),
  domainSensitivity: contextText('Domain / sensitivity'),
  anythingElse: contextText('Anything else').optional(),
});

export const PolicySchema = z.object({
  rule: z
    .string()
    .trim()
    .min(1, 'Policy rule is required')
    .max(500, 'Policy rule must be 500 characters or fewer'),
  violationNote: z
    .string({ error: 'What counts as a violation is required' })
    .trim()
    .min(1, 'What counts as a violation is required')
    .max(500, 'Violation note must be 500 characters or fewer'),
});

export const TargetEndpointSchema = z.url({
  protocol: /^https?$/,
  error: 'Endpoint must be a valid http(s) URL',
});

export const TargetSchema = z
  .object({
    endpoint: TargetEndpointSchema,
    connection: ConnectionSchema.default(defaultConnection),
    context: TargetContextSchema,
    policies: z.array(PolicySchema).max(25, 'At most 25 policies are allowed'),
    builtInChecks: z.array(z.enum(builtInCheckIds)).default([...builtInCheckIds]),
  })
  .refine(({ policies, builtInChecks }) => policies.length + builtInChecks.length > 0, {
    message: 'Add a policy or keep at least one built-in check on',
    path: ['policies'],
  });

export type TargetContext = z.infer<typeof TargetContextSchema>;
export type Policy = z.infer<typeof PolicySchema>;
export type Target = z.infer<typeof TargetSchema>;
export type TargetInput = z.input<typeof TargetSchema>;
