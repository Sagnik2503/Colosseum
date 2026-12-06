import type { Stage } from './types.ts';

const stages: Array<{ id: Stage; label: string }> = [
  { id: 'target', label: 'Target' },
  { id: 'test-plan', label: 'Test plan' },
  { id: 'attacks', label: 'Attacks' },
  { id: 'findings', label: 'Findings' },
];

export function StageRail({ current }: { current: Stage }) {
  const currentIndex = stages.findIndex((stage) => stage.id === current);

  return (
    <nav className="stage-rail" aria-label="Progress">
      <ol>
        {stages.map((stage, index) => {
          const state =
            index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'upcoming';
          return (
            <li
              key={stage.id}
              className={`stage stage-${state}`}
              aria-current={state === 'current' ? 'step' : undefined}
            >
              <span className="stage-marker" aria-hidden="true">
                {state === 'done' ? '✓' : index + 1}
              </span>
              <span className="stage-label">{stage.label}</span>
              {state === 'done' && <span className="visually-hidden"> (complete)</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
