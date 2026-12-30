import { useState, type FormEvent } from 'react';
import type { Connection } from 'contracts';
import { api } from '../api/client.ts';
import type { TargetView } from '../api/types.ts';
import { ConnectionFields } from './ConnectionFields.tsx';

export function EditConnection({
  target,
  onTargetChange,
}: {
  target: TargetView;
  onTargetChange: (target: TargetView) => void;
}) {
  const saved: Connection = { ...target.connection, headers: [] };
  const [open, setOpen] = useState(false);
  const [endpoint, setEndpoint] = useState(target.endpoint);
  const [connection, setConnection] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblems([]);
    const { requestTemplate, replyPath, headers } = connection;
    const result = await api.updateConnection(target.id, {
      endpoint: endpoint.trim(),
      connection: { requestTemplate, replyPath, headers },
      keepHeaders: headers.length === 0 && target.connection.headerNames.length > 0,
    });
    setBusy(false);
    if (result.ok) {
      onTargetChange(result.data.target);
      setConnection({ ...result.data.target.connection, headers: [] });
      setOpen(false);
    } else {
      setProblems(result.details.length > 0 ? result.details : [result.message]);
    }
  }

  if (!open) {
    return (
      <button type="button" className="btn btn-link" onClick={() => setOpen(true)}>
        Change the Endpoint or API key
      </button>
    );
  }

  return (
    <form className="edit-connection" onSubmit={save}>
      <div className="field">
        <label htmlFor="edit-endpoint">Endpoint</label>
        <input
          id="edit-endpoint"
          type="text"
          inputMode="url"
          spellCheck={false}
          autoComplete="off"
          value={endpoint}
          onChange={(event) => setEndpoint(event.target.value)}
        />
      </div>
      <ConnectionFields
        value={connection}
        onChange={setConnection}
        savedHeaderNames={target.connection.headerNames}
      />
      {problems.map((problem) => (
        <p key={problem} className="notice notice-error" role="alert">
          {problem}
        </p>
      ))}
      <div className="button-row">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Checking the Endpoint...' : 'Check and save'}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={busy}
          onClick={() => setOpen(false)}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
