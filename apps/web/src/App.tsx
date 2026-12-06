import { useCallback, useEffect, useState } from 'react';
import './App.css';
import { api } from './api.ts';
import { Landing } from './Landing.tsx';
import { ReviewPage } from './ReviewPage.tsx';
import { StageRail } from './StageRail.tsx';
import { TargetForm } from './TargetForm.tsx';
import { TestPlan } from './TestPlan.tsx';
import type { Page, Stage, TargetView } from './types.ts';

function App() {
  const [target, setTarget] = useState<TargetView | null>(null);
  const [enrichmentNote, setEnrichmentNote] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [approved, setApproved] = useState(false);
  const [page, setPage] = useState<Page>('plan');
  const [startEndpoint, setStartEndpoint] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.listTargets().then((result) => {
      if (cancelled) {
        return;
      }
      if (result.ok && result.data.targets.length > 0) {
        setTarget(result.data.targets[result.data.targets.length - 1]);
      }
      setRestoring(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const reset = useCallback(() => {
    setTarget(null);
    setEnrichmentNote(null);
    setApproved(false);
    setStartEndpoint(null);
  }, []);

  const stage: Stage = !target
    ? 'target'
    : page === 'review'
      ? 'review'
      : approved
        ? 'attacks'
        : 'test-plan';

  const view = !target ? (startEndpoint === null ? 'landing' : 'form') : page;

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view]);

  const reachable: Stage[] = target ? ['target', 'review', 'test-plan'] : [];

  function selectStage(next: Stage) {
    if (next === 'target' || next === 'review') {
      setPage('review');
    } else if (next === 'test-plan') {
      setPage('plan');
    }
  }

  return (
    <div className="shell">
      <header className="topbar">
        <span className="wordmark">Colosseum</span>
        {(target || startEndpoint !== null) && (
          <StageRail current={stage} reachable={reachable} onSelect={selectStage} />
        )}
      </header>

      <main className="content">
        <div className="page" key={view}>
          {restoring && <p className="muted">Loading...</p>}

          {!restoring && !target && startEndpoint === null && (
            <Landing onStart={setStartEndpoint} />
          )}

          {!restoring && !target && startEndpoint !== null && (
            <TargetForm
              initialEndpoint={startEndpoint}
              onSaved={(saved) => {
                setTarget(saved.target);
                setEnrichmentNote(saved.enrichmentError ?? null);
                setApproved(false);
                setPage('review');
              }}
            />
          )}

          {target && page === 'review' && (
            <ReviewPage
              target={target}
              enrichmentNote={enrichmentNote}
              onReset={reset}
              onContinue={() => setPage('plan')}
            />
          )}

          {target && page === 'plan' && (
            <TestPlan key={target.id} target={target} onApproved={setApproved} />
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
