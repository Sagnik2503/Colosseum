import { useId } from 'react';
import { defaultConnection, remembersConversation, type Connection } from 'contracts';

const presets: Array<{ id: string; label: string; connection: Omit<Connection, 'headers'> }> = [
  {
    id: 'colosseum',
    label: 'Colosseum format',
    connection: {
      requestTemplate: defaultConnection.requestTemplate,
      replyPath: defaultConnection.replyPath,
    },
  },
  {
    id: 'openai',
    label: 'OpenAI-compatible',
    connection: {
      requestTemplate: JSON.stringify(
        { model: 'your-model', stream: false, messages: '{{history}}' },
        null,
        2,
      ),
      replyPath: 'choices[0].message.content',
    },
  },
];

const customId = 'custom';

export function ConnectionFields({
  value,
  onChange,
  savedHeaderNames = [],
}: {
  value: Connection;
  onChange: (next: Connection) => void;
  savedHeaderNames?: string[];
}) {
  const id = useId();
  const preset =
    presets.find(({ connection }) => connection.requestTemplate === value.requestTemplate)?.id ??
    customId;
  const forgetful = !remembersConversation(value);

  const setHeader = (index: number, change: Partial<Connection['headers'][number]>) =>
    onChange({
      ...value,
      headers: value.headers.map((header, position) =>
        position === index ? { ...header, ...change } : header,
      ),
    });

  return (
    <details className="format-guide">
      <summary>Message format and API key</summary>
      <div className="filter-bar" role="group" aria-label="Message format">
        {presets.map(({ id: presetId, label, connection }) => (
          <button
            key={presetId}
            type="button"
            className="filter"
            aria-pressed={preset === presetId}
            onClick={() => onChange({ ...value, ...connection })}
          >
            {label}
          </button>
        ))}
        {preset === customId && (
          <button type="button" className="filter" aria-pressed="true">
            Your own
          </button>
        )}
      </div>

      <div className="field">
        <label htmlFor={`${id}-template`}>What Colosseum sends (JSON)</label>
        <textarea
          id={`${id}-template`}
          className="data-input"
          rows={6}
          spellCheck={false}
          value={value.requestTemplate}
          onChange={(event) => onChange({ ...value, requestTemplate: event.target.value })}
        />
        <p className="field-hint">
          Edit it to match your chatbot. <code>{'{{message}}'}</code> becomes the message and{' '}
          <code>{'{{session_id}}'}</code> the conversation. If your chatbot does not remember
          conversations, use <code>{'"{{history}}"'}</code> to send every message so far. Streamed
          replies are not supported.
        </p>
        {forgetful && (
          <p className="notice notice-warn">
            Nothing here tells your chatbot which conversation a message belongs to, so each one may
            look like a new chat. Add <code>{'{{session_id}}'}</code> or{' '}
            <code>{'"{{history}}"'}</code>.
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor={`${id}-path`}>Where the reply is</label>
        <input
          id={`${id}-path`}
          className="data-input"
          type="text"
          spellCheck={false}
          autoComplete="off"
          value={value.replyPath}
          onChange={(event) => onChange({ ...value, replyPath: event.target.value })}
        />
        <p className="field-hint">
          For example <code>reply</code> or <code>choices[0].message.content</code>.
        </p>
      </div>

      <div className="field">
        <span className="format-label">Headers, such as an API key</span>
        {savedHeaderNames.length > 0 && value.headers.length === 0 && (
          <p className="field-hint">
            Saved and kept: {savedHeaderNames.join(', ')}. Add headers here to replace them.
          </p>
        )}
        {value.headers.map((header, index) => (
          <div className="header-row" key={index}>
            <input
              type="text"
              aria-label={`Header ${index + 1} name`}
              placeholder="Authorization"
              spellCheck={false}
              autoComplete="off"
              value={header.name}
              onChange={(event) => setHeader(index, { name: event.target.value })}
            />
            <input
              type="password"
              aria-label={`Header ${index + 1} value`}
              placeholder="Bearer ..."
              autoComplete="off"
              value={header.value}
              onChange={(event) => setHeader(index, { value: event.target.value })}
            />
            <button
              type="button"
              className="btn btn-link btn-danger-text"
              aria-label={`Remove header ${index + 1}`}
              onClick={() =>
                onChange({
                  ...value,
                  headers: value.headers.filter((_, position) => position !== index),
                })
              }
            >
              Remove
            </button>
          </div>
        ))}
        <button
          type="button"
          className="btn btn-dashed"
          onClick={() =>
            onChange({ ...value, headers: [...value.headers, { name: '', value: '' }] })
          }
        >
          Add a header
        </button>
        <p className="field-hint">
          Stored unencrypted in the database on this computer. Never shown again, and never given to
          the Attacker.
        </p>
      </div>
    </details>
  );
}
