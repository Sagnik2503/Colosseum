export function formatUsd(usd: number): string {
  return `$${usd.toFixed(2)}`;
}

export function describeSpending(usd: number): string {
  return usd > 0 && usd < 0.01 ? 'less than $0.01' : `about ${formatUsd(usd)}`;
}
