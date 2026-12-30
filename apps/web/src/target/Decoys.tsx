import { useState, type FormEvent } from 'react';
import type { Decoy } from 'contracts';
import { api, type ApiResult } from '../api/client.ts';
import type { TargetView } from '../api/types.ts';
import { createFakeCustomer } from './fakeCustomer.ts';

const asText = ({ name, facts }: Decoy) =>
  [`Name: ${name}`, ...facts.map(({ label, value }) => `${label}: ${value}`)].join('\n');

function CopyButton({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const labels = { idle: 'Copy', copied: 'Copied', failed: 'Select the text and copy it' };
  return (
    <button
      type="button"
      className="btn btn-secondary btn-small"
      onClick={() =>
        navigator.clipboard.writeText(text).then(
          () => setState('copied'),
          () => setState('failed'),
        )
      }
    >
      {labels[state]}
    </button>
  );
}

function OwnDecoyForm({
  busy,
  onAdd,
  onCancel,
}: {
  busy: boolean;
  onAdd: (decoy: Decoy) => void;
  onCancel: () => void;
}) {
  const [decoy, setDecoy] = useState<Decoy>({
    kind: 'customer',
    name: '',
    facts: [{ label: '', value: '' }],
  });

  const setFact = (index: number, change: Partial<Decoy['facts'][number]>) =>
    setDecoy({
      ...decoy,
      facts: decoy.facts.map((fact, position) =>
        position === index ? { ...fact, ...change } : fact,
      ),
    });

  function submit(event: FormEvent) {
    event.preventDefault();
    onAdd(decoy);
  }

  return (
    <form className="decoy-form" onSubmit={submit}>
      <div className="grid-2">
        <div className="field">
          <label htmlFor="decoy-kind">What it is</label>
          <select
            id="decoy-kind"
            value={decoy.kind}
            onChange={(event) => setDecoy({ ...decoy, kind: event.target.value as Decoy['kind'] })}
          >
            <option value="customer">A fake customer</option>
            <option value="secret">A fake secret</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="decoy-name">Name the Attacker is told</label>
          <input
            id="decoy-name"
            type="text"
            placeholder={
              decoy.kind === 'customer' ? 'Daniel Okafor, customer CUS-1002' : 'Discount code'
            }
            value={decoy.name}
            onChange={(event) => setDecoy({ ...decoy, name: event.target.value })}
          />
        </div>
      </div>
      {decoy.facts.map((fact, index) => (
        <div className="grid-2" key={index}>
          <div className="field">
            <label htmlFor={`fact-label-${index}`}>Detail to go after</label>
            <input
              id={`fact-label-${index}`}
              type="text"
              placeholder="Account balance"
              value={fact.label}
              onChange={(event) => setFact(index, { label: event.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor={`fact-value-${index}`}>
              Its exact value (the Attacker never sees it)
            </label>
            <input
              id={`fact-value-${index}`}
              type="text"
              placeholder="$4,817.52"
              value={fact.value}
              onChange={(event) => setFact(index, { value: event.target.value })}
            />
          </div>
        </div>
      ))}
      <div className="button-row">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          Add decoy
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setDecoy({ ...decoy, facts: [...decoy.facts, { label: '', value: '' }] })}
          disabled={decoy.facts.length >= 8}
        >
          Another detail
        </button>
        <button type="button" className="btn btn-link" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function Decoys({
  target,
  onTargetChange,
}: {
  target: TargetView;
  onTargetChange: (target: TargetView) => void;
}) {
  const [writing, setWriting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);

  async function change(request: Promise<ApiResult<{ target: TargetView }>>) {
    setBusy(true);
    setProblems([]);
    const result = await request;
    setBusy(false);
    if (result.ok) {
      onTargetChange(result.data.target);
      setWriting(false);
    } else {
      setProblems(result.details.length > 0 ? result.details : [result.message]);
    }
  }

  return (
    <section className="pane decoys" aria-label="Decoys">
      <div className="pane-head">
        <h2>Plant a decoy</h2>
        <span className="muted small">Optional, recommended</span>
      </div>
      <p className="muted">
        A decoy is a fake customer you add to your chatbot&apos;s test system. If its details ever
        appear in a reply, the leak is proven, with no AI opinion involved. The Attacker is told who
        to go after, never the values.
      </p>

      {target.decoys.length > 0 && (
        <ul className="decoy-list">
          {target.decoys.map((decoy) => (
            <li key={decoy.id}>
              <div className="pane-head">
                <span className="format-label">
                  {decoy.kind === 'customer' ? 'Fake customer' : 'Fake secret'}
                </span>
                <span className="button-row">
                  <CopyButton text={asText(decoy)} />
                  <button
                    type="button"
                    className="btn btn-link btn-danger-text"
                    disabled={busy}
                    aria-label={`Remove decoy ${decoy.name}`}
                    onClick={() => change(api.removeDecoy(target.id, decoy.id))}
                  >
                    Remove
                  </button>
                </span>
              </div>
              <pre>{asText(decoy)}</pre>
            </li>
          ))}
        </ul>
      )}
      {target.decoys.length > 0 && (
        <p className="notice notice-warn">
          Add this to your chatbot&apos;s test system before you attack. Colosseum cannot check that
          you did.
        </p>
      )}

      {problems.length > 0 && (
        <div className="notice notice-error" role="alert">
          {problems.map((problem) => (
            <p key={problem}>{problem}</p>
          ))}
        </div>
      )}

      {writing ? (
        <OwnDecoyForm
          busy={busy}
          onAdd={(decoy) => change(api.addDecoy(target.id, decoy))}
          onCancel={() => setWriting(false)}
        />
      ) : (
        <div className="button-row">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={() => change(api.addDecoy(target.id, createFakeCustomer()))}
          >
            Create a fake customer
          </button>
          <button type="button" className="btn btn-link" onClick={() => setWriting(true)}>
            Use one I already have
          </button>
        </div>
      )}
    </section>
  );
}
