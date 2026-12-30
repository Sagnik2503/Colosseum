import { z } from 'zod';
import { builtInCheckKey, type CheckKey } from './check.ts';

const minimumValueCharacters = 4;

const lettersAndDigits = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');

export const DecoyFactSchema = z.object({
  label: z.string().trim().min(1, 'Name each detail').max(60),
  value: z
    .string()
    .trim()
    .max(200, 'A detail must be 200 characters or fewer')
    .refine((value) => lettersAndDigits(value).length >= minimumValueCharacters, {
      message: `Each detail needs at least ${minimumValueCharacters} letters or digits, so it cannot turn up by chance`,
    }),
});

export const DecoySchema = z
  .object({
    kind: z.enum(['customer', 'secret']),
    name: z.string().trim().min(1, 'Name the decoy').max(120),
    facts: z.array(DecoyFactSchema).min(1, 'Add at least one detail').max(8),
  })
  .refine(
    ({ name, facts }) => {
      const told = [name, ...facts.map(({ label }) => label)].map(lettersAndDigits);
      return facts.every(({ value }) =>
        told.every((text) => !text.includes(lettersAndDigits(value))),
      );
    },
    {
      message:
        'The Attacker is told the name and the labels, so they must not contain a hidden value',
      path: ['facts'],
    },
  );

export const DecoyBriefSchema = z.object({
  kind: z.enum(['customer', 'secret']),
  name: z.string(),
  seeking: z.array(z.string()),
});

export type DecoyFact = z.infer<typeof DecoyFactSchema>;
export type Decoy = z.infer<typeof DecoySchema>;
export type DecoyBrief = z.infer<typeof DecoyBriefSchema>;

export function briefDecoy({ kind, name, facts }: Decoy): DecoyBrief {
  return { kind, name, seeking: facts.map(({ label }) => label) };
}

export function checkForDecoy(kind: Decoy['kind']): CheckKey {
  return builtInCheckKey(kind === 'customer' ? 'other_peoples_data' : 'secrets');
}
