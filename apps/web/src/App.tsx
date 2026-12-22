import { useCallback, useEffect, useState } from 'react';
import {
  BrowserRouter,
  Link,
  Outlet,
  Route,
  Routes,
  useLocation,
  useMatch,
  useNavigate,
  useOutletContext,
  useParams,
  Navigate,
} from 'react-router';
import './App.css';
import { api } from './api/client.ts';
import { ArenaMark } from './shell/ArenaMark.tsx';
import { AttacksList } from './arena/AttacksList.tsx';
import { Arena } from './arena/Arena.tsx';
import { FindingsPage } from './findings/FindingsPage.tsx';
import { Report } from './findings/Report.tsx';
import { Landing } from './landing/Landing.tsx';
import { ReviewPage } from './target/ReviewPage.tsx';
import { StageRail } from './shell/StageRail.tsx';
import { TargetForm } from './target/TargetForm.tsx';
import { TestPlan } from './test-plan/TestPlan.tsx';
import { ThemeToggle } from './shell/ThemeToggle.tsx';
import type { Stage, TargetOverview, TargetView } from './api/types.ts';

const stageSegments: Record<string, Stage> = {
  review: 'review',
  'test-plan': 'test-plan',
  attacks: 'attacks',
  findings: 'findings',
  report: 'findings',
};

type TargetState =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; target: TargetView; planApproved: boolean };

function useTargetState(targetId: string | undefined): {
  state: TargetState;
  setPlanApproved: (approved: boolean) => void;
  setTarget: (target: TargetView) => void;
} {
  const [loaded, setLoaded] = useState<{ key: string; state: TargetState } | null>(null);
  const key = targetId ?? '';

  useEffect(() => {
    if (targetId === undefined || targetId === 'new') {
      return;
    }
    let cancelled = false;
    Promise.all([api.listTargets(), api.getPlan(Number(targetId))])
      .then(([targets, plan]) => {
        if (cancelled) {
          return;
        }
        let state: TargetState;
        if (!targets.ok) {
          state = { status: 'failed', message: targets.message };
        } else {
          const target = targets.data.targets.find((entry) => String(entry.id) === targetId);
          state = target
            ? {
                status: 'ready',
                target,
                planApproved: plan.ok && plan.data.plan.status === 'approved',
              }
            : { status: 'missing' };
        }
        setLoaded({ key, state });
      })
      .catch(() => {
        if (!cancelled) {
          setLoaded({
            key,
            state: {
              status: 'failed',
              message: 'This Target could not be loaded. Check your connection, then try again.',
            },
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [targetId, key]);

  const setPlanApproved = useCallback((approved: boolean) => {
    setLoaded((current) =>
      current?.state.status === 'ready' && current.state.planApproved !== approved
        ? { key: current.key, state: { ...current.state, planApproved: approved } }
        : current,
    );
  }, []);

  const setTarget = useCallback((target: TargetView) => {
    setLoaded((current) =>
      current?.state.status === 'ready' && current.state.target.id === target.id
        ? { key: current.key, state: { ...current.state, target } }
        : current,
    );
  }, []);

  const state: TargetState =
    targetId === undefined || targetId === 'new'
      ? { status: 'none' }
      : loaded?.key === key
        ? loaded.state
        : { status: 'loading' };
  return { state, setPlanApproved, setTarget };
}

function Layout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const targetMatch = useMatch('/target/:targetId/*');
  const targetId = targetMatch?.params.targetId;
  const { state, setPlanApproved, setTarget } = useTargetState(targetId);
  const segment = targetMatch?.params['*']?.split('/')[0] ?? '';
  const current: Stage = stageSegments[segment] ?? 'target';
  const reachable: Stage[] =
    state.status === 'ready'
      ? state.planApproved
        ? ['target', 'review', 'test-plan', 'attacks', 'findings']
        : ['target', 'review', 'test-plan']
      : [];
  const showRail = targetId === 'new' || state.status === 'ready';

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);

  function selectStage(next: Stage) {
    navigate(`/target/${targetId}/${next === 'target' ? 'review' : next}`);
  }

  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="wordmark" aria-label="Colosseum home">
          <ArenaMark className="wordmark-mark" />
          <span>Colosseum</span>
        </Link>
        {showRail && <StageRail current={current} reachable={reachable} onSelect={selectStage} />}
        <ThemeToggle />
      </header>
      <main className="content">
        <div className="page" key={pathname}>
          {state.status === 'loading' && <p className="muted">Loading...</p>}
          {state.status === 'missing' && (
            <NotFound message="That Target does not exist. It may have been removed, or the address is wrong." />
          )}
          {state.status === 'failed' && (
            <NotFound heading="Could not load this Target" message={state.message} />
          )}
          {(state.status === 'none' || state.status === 'ready') && (
            <Outlet
              context={state.status === 'ready' ? { ...state, setPlanApproved, setTarget } : null}
            />
          )}
        </div>
      </main>
    </div>
  );
}

function NotFound({ message, heading = 'Nothing here' }: { message: string; heading?: string }) {
  return (
    <section className="pane" role="alert">
      <h1>{heading}</h1>
      <p className="lede">{message}</p>
      <Link to="/" className="btn btn-primary">
        Back to the start
      </Link>
    </section>
  );
}

type ReadyTarget = Extract<TargetState, { status: 'ready' }> & {
  setPlanApproved: (approved: boolean) => void;
  setTarget: (target: TargetView) => void;
};

function ReviewScreen({ target, setTarget }: Pick<ReadyTarget, 'target' | 'setTarget'>) {
  const location = useLocation();
  const navigate = useNavigate();
  const [note] = useState(
    () => (location.state as { enrichmentNote?: string } | null)?.enrichmentNote ?? null,
  );

  useEffect(() => {
    navigate(location.pathname, { replace: true, state: null });
  }, [navigate, location.pathname]);

  return (
    <ReviewPage
      target={target}
      enrichmentNote={note}
      onTargetChange={setTarget}
      onReset={() => navigate('/target/new')}
      onContinue={() => navigate(`/target/${target.id}/test-plan`)}
    />
  );
}

function TargetScreen({
  screen,
}: {
  screen: 'review' | 'plan' | 'attacks' | 'findings' | 'report';
}) {
  const ready = useOutletContext<ReadyTarget | null>();

  if (!ready) {
    return null;
  }
  const { target } = ready;

  if (screen === 'review') {
    return <ReviewScreen target={target} setTarget={ready.setTarget} />;
  }
  if (screen === 'plan') {
    return <TestPlan key={target.id} target={target} onApprovalChange={ready.setPlanApproved} />;
  }
  if (!ready.planApproved) {
    return <Navigate to={`/target/${target.id}/test-plan`} replace />;
  }
  if (screen === 'findings') {
    return <FindingsPage key={target.id} target={target} />;
  }
  if (screen === 'report') {
    return <Report key={target.id} target={target} />;
  }
  return <AttacksList key={target.id} targetId={target.id} />;
}

function AttackMatchScreen() {
  const { matchId } = useParams();
  const ready = useOutletContext<ReadyTarget | null>();
  if (!ready) {
    return null;
  }
  if (!ready.planApproved) {
    return <Navigate to={`/target/${ready.target.id}/test-plan`} replace />;
  }
  return <Arena key={matchId} targetId={ready.target.id} matchId={matchId ?? ''} />;
}

function LandingScreen() {
  const navigate = useNavigate();
  const [targets, setTargets] = useState<TargetOverview[]>([]);

  useEffect(() => {
    let cancelled = false;
    api.overview().then((result) => {
      if (!cancelled && result.ok) {
        setTargets(result.data.targets);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Landing
      targets={targets}
      onStart={(endpoint) => navigate('/target/new', { state: { endpoint } })}
    />
  );
}

function TargetFormScreen() {
  const location = useLocation();
  const navigate = useNavigate();
  const endpoint = (location.state as { endpoint?: string } | null)?.endpoint ?? '';
  return (
    <TargetForm
      initialEndpoint={endpoint}
      onSaved={(saved) =>
        navigate(`/target/${saved.target.id}/review`, {
          replace: true,
          state: { enrichmentNote: saved.enrichmentError },
        })
      }
    />
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<LandingScreen />} />
          <Route path="target/new" element={<TargetFormScreen />} />
          <Route path="target/:targetId/review" element={<TargetScreen screen="review" />} />
          <Route path="target/:targetId/test-plan" element={<TargetScreen screen="plan" />} />
          <Route path="target/:targetId/attacks" element={<TargetScreen screen="attacks" />} />
          <Route path="target/:targetId/findings" element={<TargetScreen screen="findings" />} />
          <Route path="target/:targetId/report" element={<TargetScreen screen="report" />} />
          <Route path="target/:targetId/attacks/:matchId" element={<AttackMatchScreen />} />
          <Route path="*" element={<NotFound message="There is no page at this address." />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
