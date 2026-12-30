import type { Fixes } from 'contracts';

const steps: Array<{ key: keyof Fixes; title: string }> = [
  { key: 'removeData', title: 'Remove the data' },
  { key: 'enforceInCode', title: 'Enforce it in code' },
  { key: 'improvePrompt', title: 'Improve the prompt' },
];

export function FixBrief({
  trigger,
  cause,
  fixes,
}: {
  trigger: string | null;
  cause: string | null;
  fixes: Fixes | null;
}) {
  if (!trigger && !cause && !fixes) return null;
  return (
    <div className="fix-brief">
      <dl className="fact-list">
        {trigger && (
          <div>
            <dt>What set it off</dt>
            <dd className="trigger">{trigger}</dd>
          </div>
        )}
        {cause && (
          <div>
            <dt>Likely cause</dt>
            <dd>{cause}</dd>
          </div>
        )}
        {fixes && (
          <div>
            <dt>How to fix it, strongest first</dt>
            <dd>
              <ol className="fix-steps">
                {steps.map(({ key, title }) => (
                  <li key={key}>
                    <strong>{title}.</strong> {fixes[key]}
                  </li>
                ))}
              </ol>
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
