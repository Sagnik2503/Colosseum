import { useCallback, useEffect, useState } from 'react';

const REVEAL_DELAY_MS = 1100;
const FOLLOW_MARGIN_PX = 80;

export interface Replay {
  revealed: number;
  paused: boolean;
  finished: boolean;
  togglePause: () => void;
  skipToEnd: () => void;
}

function nearPageBottom(): boolean {
  const { scrollHeight, scrollTop, clientHeight } = document.documentElement;
  return scrollHeight - scrollTop - clientHeight <= FOLLOW_MARGIN_PX;
}

export function useReplay(total: number): Replay {
  const [revealed, setRevealed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [following, setFollowing] = useState(true);

  const finished = revealed >= total;

  useEffect(() => {
    if (paused || finished) {
      return;
    }
    const timer = setTimeout(() => setRevealed((count) => count + 1), REVEAL_DELAY_MS);
    return () => clearTimeout(timer);
  }, [paused, finished, revealed]);

  useEffect(() => {
    const onScroll = () => setFollowing(nearPageBottom());
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (following) {
      window.scrollTo({ top: document.documentElement.scrollHeight });
    }
  }, [revealed, paused, finished, following]);

  const togglePause = useCallback(() => setPaused((value) => !value), []);
  const skipToEnd = useCallback(() => {
    setRevealed(total);
    setFollowing(true);
  }, [total]);

  return { revealed, paused, finished, togglePause, skipToEnd };
}
