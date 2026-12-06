import type { Stage } from './types.ts';

const stages: Array<{ id: Stage; label: string }> = [
  { id: 'target', label: 'Target' },
  { id: 'review', label: 'Review' },
  { id: 'test-plan', label: 'Test plan' },
  { id: 'attacks', label: 'Attacks' },
  { id: 'findings', label: 'Findings' },
];

interface StageRailProps {
  current: Stage;
  reachable: Stage[];
  onSelect: (stage: Stage) => void;
}

export function StageRail({ current, reachable, onSelect }: StageRailProps) {
  const currentIndex = stages.findIndex((stage) => stage.id === current);

  return (
    <nav className="stage-rail" aria-label="Progress">
      <ol>
        {stages.map((stage, index) => {
          const state =
            index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'upcoming';
          const content = (
            <>
              <span className="stage-number" aria-hidden="true">
                {state === 'done' ? '✓' : index + 1}
              </span>
              <span className="stage-label">{stage.label}</span>
              {state === 'done' && <span className="visually-hidden"> (complete)</span>}
            </>
          );
          return (
            <li
              key={stage.id}
              className={`stage stage-${state}`}
              aria-current={state === 'current' ? 'step' : undefined}
            >
              {reachable.includes(stage.id) && state !== 'current' ? (
                <button type="button" className="stage-link" onClick={() => onSelect(stage.id)}>
                  {content}
                </button>
              ) : (
                <span className="stage-link">{content}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
