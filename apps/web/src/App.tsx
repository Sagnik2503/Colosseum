import { useCallback, useEffect, useState } from 'react';
import './App.css';
import { api } from './api.ts';
import { StageRail } from './StageRail.tsx';
import { TargetForm } from './TargetForm.tsx';
import { TargetSummary } from './TargetSummary.tsx';
import { TestPlan } from './TestPlan.tsx';
import type { Stage, TargetView } from './types.ts';

function App() {
  const [target, setTarget] = useState<TargetView | null>(null);
  const [enrichmentNote, setEnrichmentNote] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [approved, setApproved] = useState(false);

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
  }, []);

  const stage: Stage = !target ? 'target' : approved ? 'attacks' : 'test-plan';

  return (
    <div className="shell">
      <header className="topbar">
        <span className="wordmark">
          <span className="mark" aria-hidden="true" />
          Colosseum
        </span>
        <StageRail current={stage} />
      </header>

      <main className="content">
        <div className="page-intro">
          <h1>{target ? 'Review the test plan' : 'Configure a target'}</h1>
          <p className="lede">
            {target
              ? 'Check what Colosseum plans to attack, fix anything that looks wrong, then approve the plan.'
              : 'Describe the chatbot you want to red-team and the rules it must follow. The more context you give, the more relevant the generated tests will be.'}
          </p>
        </div>

        {restoring && <p className="muted">Loading...</p>}

        {!restoring && !target && (
          <TargetForm
            onSaved={(saved) => {
              setTarget(saved.target);
              setEnrichmentNote(saved.enrichmentError ?? null);
              setApproved(false);
            }}
          />
        )}

        {target && (
          <>
            <TargetSummary target={target} enrichmentNote={enrichmentNote} onReset={reset} />
            <TestPlan key={target.id} target={target} onApproved={setApproved} />
          </>
        )}
      </main>
    </div>
  );
}

export default App;
