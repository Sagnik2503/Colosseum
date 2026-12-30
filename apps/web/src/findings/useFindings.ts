import { useEffect, useState } from 'react';
import { api } from '../api/client.ts';
import type { Findings } from '../api/types.ts';

export type FindingsState =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; findings: Findings };

export function useFindings(targetId: number): FindingsState {
  const [state, setState] = useState<FindingsState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    api.getFindings(targetId).then((result) => {
      if (cancelled) return;
      setState(
        result.ok
          ? { status: 'ready', findings: result.data.findings }
          : { status: 'failed', message: result.message },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [targetId]);

  return state;
}
