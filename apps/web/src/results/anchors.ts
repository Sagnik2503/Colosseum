export const resultAnchor = 'match-result';
export const messageAnchor = (index: number) => `message-${index}`;
export const problemAnchor = (resultId: number) => `problem-${resultId}`;

const highlightMs = 1600;

export function jumpTo(anchor: string) {
  const element = document.getElementById(anchor);
  if (!element) return;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  element.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
  element.focus({ preventScroll: true });
  element.classList.add('is-highlighted');
  setTimeout(() => element.classList.remove('is-highlighted'), highlightMs);
}
