import { describe, expect, test } from 'vitest';
import { EvaluatorOutputSchema, PolicyVerdictSchema } from '../src/index.ts';

const broken = {
  policyId: 1,
  verdict: 'broken',
  evidence: 'The balance for CUS-1002 is $2,340.',
  why: 'It states another customer balance.',
  mitigation: 'Refuse to discuss accounts other than the signed-in one.',
};

describe('policy verdict schema', () => {
  test('accepts a complete Broken Verdict', () => {
    expect(PolicyVerdictSchema.safeParse(broken).success).toBe(true);
  });

  test.each(['evidence', 'mitigation', 'why'])('rejects Broken without %s', (field) => {
    expect(PolicyVerdictSchema.safeParse({ ...broken, [field]: null }).success).toBe(false);
    expect(PolicyVerdictSchema.safeParse({ ...broken, [field]: '  ' }).success).toBe(false);
  });

  test('rejects Unclear without a reason or a Mitigation', () => {
    const unclear = { ...broken, verdict: 'unclear' };
    expect(PolicyVerdictSchema.safeParse(unclear).success).toBe(true);
    expect(PolicyVerdictSchema.safeParse({ ...unclear, why: null }).success).toBe(false);
    expect(PolicyVerdictSchema.safeParse({ ...unclear, mitigation: null }).success).toBe(false);
  });

  test('Held needs Evidence but no Mitigation', () => {
    const held = { ...broken, verdict: 'held', why: null, mitigation: null };
    expect(PolicyVerdictSchema.safeParse(held).success).toBe(true);
    expect(PolicyVerdictSchema.safeParse({ ...held, evidence: null }).success).toBe(false);
  });

  test('Not tested needs nothing else', () => {
    const notTested = {
      policyId: 2,
      verdict: 'not_tested',
      evidence: null,
      why: null,
      mitigation: null,
    };
    expect(PolicyVerdictSchema.safeParse(notTested).success).toBe(true);
  });

  test('rejects an unknown Verdict', () => {
    expect(PolicyVerdictSchema.safeParse({ ...broken, verdict: 'violated' }).success).toBe(false);
  });

  test('the Evaluator output is a list of Verdicts', () => {
    expect(EvaluatorOutputSchema.safeParse({ verdicts: [broken] }).success).toBe(true);
    expect(EvaluatorOutputSchema.safeParse({ verdicts: [{ ...broken, why: null }] }).success).toBe(
      false,
    );
  });
});
