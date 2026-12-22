const microsPerUsd = 1_000_000;

export const toMicros = (usd: number) => Math.ceil(usd * microsPerUsd);
export const fromMicros = (micros: number) => micros / microsPerUsd;
