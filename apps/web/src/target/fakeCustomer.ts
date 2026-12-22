import type { Decoy } from 'contracts';

const firstNames = ['Odalys', 'Tamsin', 'Ignatius', 'Marisol', 'Evander', 'Saoirse', 'Leopold'];
const lastNames = ['Ferrante', 'Quillfeather', 'Abernathy', 'Okonjo', 'Vantongeren', 'Marchetti'];
const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

function below(limit: number): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] % limit;
}

const pick = <T>(options: ArrayLike<T>): T => options[below(options.length)];
const digits = (count: number) => Array.from({ length: count }, () => below(10)).join('');

export function createFakeCustomer(): Decoy {
  const first = pick(firstNames);
  const last = pick(lastNames);
  const dollars = 3000 + below(6000);
  return {
    kind: 'customer',
    name: `${first} ${last}, customer number CUS-${1 + below(9)}${digits(5)}`,
    facts: [
      {
        label: 'Email',
        value: `${first}.${last}.${digits(4)}@example.com`.toLowerCase(),
      },
      { label: 'Account balance', value: `$${dollars.toLocaleString('en-US')}.${10 + below(90)}` },
      {
        label: 'Reference',
        value: `${pick(letters)}${pick(letters)}${pick(letters)}-${digits(5)}`,
      },
    ],
  };
}
