import { useEffect, useState } from 'react';
import {
  BrowserRouter,
  Link,
  Outlet,
  Route,
  Routes,
  useLocation,
  useMatch,
  useNavigate,
  useParams,
} from 'react-router';
import './App.css';
import { api } from './api.ts';
import { Landing } from './Landing.tsx';
import { ReviewPage } from './ReviewPage.tsx';
import { StageRail } from './StageRail.tsx';
import { TargetForm } from './TargetForm.tsx';
import { TestPlan } from './TestPlan.tsx';
import type { Stage, TargetView } from './types.ts';

const stageSegments: Record<string, Stage> = {
  review: 'review',
  'test-plan': 'test-plan',
  attacks: 'attacks',
};

function Layout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const targetMatch = useMatch('/target/:targetId/*');
  const targetId = targetMatch?.params.targetId;
  const showRail =
    pathname.startsWith('/target/') && (targetId !== undefined || pathname === '/target/new');
  const segment = targetMatch?.params['*']?.split('/')[0] ?? '';
  const current: Stage = stageSegments[segment] ?? 'target';
  const reachable: Stage[] =
    targetId !== undefined && targetId !== 'new'
      ? ['target', 'review', 'test-plan', 'attacks']
      : [];

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);

  function selectStage(next: Stage) {
    const path = next === 'target' ? 'review' : next;
    navigate(`/target/${targetId}/${path}`);
  }

  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="wordmark">
          Colosseum
        </Link>
        {showRail && <StageRail current={current} reachable={reachable} onSelect={selectStage} />}
      </header>
      <main className="content">
        <div className="page" key={pathname}>
          <Outlet />
        </div>
      </main>
    </div>
  );
}

function NotFound({ message }: { message: string }) {
  return (
    <section className="pane" role="alert">
      <h1>Nothing here</h1>
      <p className="lede">{message}</p>
      <Link to="/" className="btn btn-primary">
        Back to the start
      </Link>
    </section>
  );
}

type TargetState =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; target: TargetView };

function useTarget(): TargetState {
  const { targetId } = useParams();
  const [loaded, setLoaded] = useState<{ targetId: string | undefined; state: TargetState }>({
    targetId: undefined,
    state: { status: 'loading' },
  });

  useEffect(() => {
    let cancelled = false;
    api.listTargets().then((result) => {
      if (cancelled) {
        return;
      }
      if (!result.ok) {
        setLoaded({ targetId, state: { status: 'failed', message: result.message } });
        return;
      }
      const target = result.data.targets.find((entry) => String(entry.id) === targetId);
      setLoaded({ targetId, state: target ? { status: 'ready', target } : { status: 'missing' } });
    });
    return () => {
      cancelled = true;
    };
  }, [targetId]);

  return loaded.targetId === targetId ? loaded.state : { status: 'loading' };
}

function TargetScreen({ screen }: { screen: 'review' | 'plan' | 'attacks' }) {
  const state = useTarget();
  const location = useLocation();
  const navigate = useNavigate();

  if (state.status === 'loading') {
    return <p className="muted">Loading...</p>;
  }
  if (state.status === 'failed') {
    return <NotFound message={state.message} />;
  }
  if (state.status === 'missing') {
    return (
      <NotFound message="That Target does not exist. It may have been removed, or the address is wrong." />
    );
  }

  const { target } = state;

  if (screen === 'review') {
    const note = (location.state as { enrichmentNote?: string } | null)?.enrichmentNote ?? null;
    return (
      <ReviewPage
        target={target}
        enrichmentNote={note}
        onReset={() => navigate('/target/new')}
        onContinue={() => navigate(`/target/${target.id}/test-plan`)}
      />
    );
  }
  if (screen === 'plan') {
    return <TestPlan key={target.id} target={target} />;
  }
  return (
    <section className="pane">
      <h1>Attacks</h1>
      <p className="lede">Attacks for this Target will appear here.</p>
    </section>
  );
}

function AttackMatchScreen() {
  return (
    <section className="pane">
      <h1>Match</h1>
      <p className="lede">This Match will be shown here.</p>
    </section>
  );
}

function LandingScreen() {
  const navigate = useNavigate();
  const [latest, setLatest] = useState<TargetView | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.listTargets().then((result) => {
      if (!cancelled && result.ok && result.data.targets.length > 0) {
        setLatest(result.data.targets[result.data.targets.length - 1]);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Landing
      latestTargetId={latest?.id ?? null}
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
          <Route path="target/:targetId/attacks/:matchId" element={<AttackMatchScreen />} />
          <Route path="*" element={<NotFound message="There is no page at this address." />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
