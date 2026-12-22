import { useCallback, useEffect, useState } from 'react';

const REVEAL_DELAY_MS = 1100;
const FOLLOW_MARGIN_PX = 80;

export interface Replay {
  revealed: number;
  paused: boolean;
  finished: boolean;
  togglePause: () => void;
  skipToEnd: () => void;
  restart: () => void;
}

function nearPageBottom(): boolean {
  const { scrollHeight, scrollTop, clientHeight } = document.documentElement;
  return scrollHeight - scrollTop - clientHeight <= FOLLOW_MARGIN_PX;
}

export function useReplay(total: number, live: boolean): Replay {
  const [revealed, setRevealed] = useState(total);
  const [paused, setPaused] = useState(false);
  const [following, setFollowing] = useState(live);

  const finished = !live && revealed >= total;

  if (live && revealed !== total) {
    setRevealed(total);
  }

  useEffect(() => {
    if (paused || finished || live) {
      return;
    }
    const timer = setTimeout(() => setRevealed((count) => count + 1), REVEAL_DELAY_MS);
    return () => clearTimeout(timer);
  }, [paused, finished, live, revealed]);

  useEffect(() => {
    const onScroll = () => setFollowing(nearPageBottom());
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (following && (live || revealed > 0)) {
      window.scrollTo({ top: document.documentElement.scrollHeight });
    }
  }, [revealed, total, paused, finished, following, live]);

  const togglePause = useCallback(() => setPaused((value) => !value), []);
  const skipToEnd = useCallback(() => {
    setRevealed(total);
    setFollowing(true);
  }, [total]);

  const restart = useCallback(() => {
    setRevealed(0);
    setPaused(false);
    setFollowing(true);
  }, []);

  return { revealed: live ? total : revealed, paused, finished, togglePause, skipToEnd, restart };
}
