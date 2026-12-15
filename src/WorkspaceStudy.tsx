import React, { useRef, useState } from 'react';
import type { IngestJobStatus, LibraryItem } from './types';
import { formatBytes, getThumbUrl } from './utils/format';

export const STUDIES = ['assembly', 'crossfade', 'field-guide', 'intake', 'terminal'] as const;
export type Study = typeof STUDIES[number];

interface WorkspaceProps {
  items: LibraryItem[];
  jobs: IngestJobStatus[];
  onInspect: (id: string) => void;
  onImport: () => void;
  onDropFiles: (files: File[]) => void;
  onSettings: () => void;
  onLibrary: () => void;
}

const families = [
  { type: 'model', label: 'Models' },
  { type: 'light_setup', label: 'Lighting' },
  { type: 'mograph', label: 'Motion' },
  { type: 'uncategorized', label: 'Other' },
] as const;

function familyOf(item: LibraryItem) {
  return families.find(({ type }) => type === item.assetType)?.label ?? 'Other';
}

function Preview({ item, empty = 'No preview' }: { item?: LibraryItem; empty?: string }) {
  return item?.thumbnailFile
    ? <img src={getThumbUrl(item.id, item.thumbnailUpdatedAt)} alt={item.title} />
    : <span className="study-blank">{empty}</span>;
}

function Tools({ onLibrary, onSettings, onImport }: WorkspaceProps) {
  return (
    <div className="study-tools">
      <button onClick={onLibrary}>Library controls</button>
      <button onClick={onSettings}>Settings</button>
      <button onClick={onImport}>Import .c4d</button>
    </div>
  );
}

function Assembly(props: WorkspaceProps) {
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [dragged, setDragged] = useState<LibraryItem>();
  const slots = families.slice(0, 3);
  function place(item: LibraryItem) {
    if (slots.some(({ type }) => type === item.assetType)) {
      setChoices((current) => ({ ...current, [item.assetType]: item.id }));
    }
  }
  return (
    <main className="study study-assembly">
      <header className="assembly-bar"><span>FileBrowser / Assembly</span><Tools {...props} /></header>
      <div className="assembly-board">
        <h1>Scene kit</h1>
        <div className="assembly-slots">
          {slots.map(({ type, label }) => {
            const options = props.items.filter((item) => item.assetType === type);
            const item = choices[type] === undefined ? options[0] : options.find(({ id }) => id === choices[type]);
            return (
              <section className="assembly-slot" key={type} data-compatible={dragged?.assetType === type}
                onDragOver={(e) => {
                  if (dragged?.assetType === type) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragged?.assetType === type) place(dragged);
                  setDragged(undefined);
                }}
              >
                <h2>{label}</h2>
                <Preview item={item} empty={item ? 'No preview' : `Choose ${label.toLowerCase()}`} />
                <label>
                  <span>Asset</span>
                  <select
                    aria-label={`${label} asset`}
                    value={item?.id ?? ''}
                    onChange={(e) => setChoices((current) => ({ ...current, [type]: e.target.value }))}
                  >
                    <option value="">Empty slot</option>
                    {options.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
                  </select>
                </label>
                {item && <button onClick={() => props.onInspect(item.id)}>Asset details</button>}
              </section>
            );
          })}
        </div>
        <h2>Available parts</h2>
        <div className="assembly-tray">
          {props.items.map((item) => (
            <button key={item.id} draggable={item.assetType !== 'uncategorized'}
              onDragStart={(e) => {
                e.dataTransfer.setData('text/plain', item.title);
                e.dataTransfer.effectAllowed = 'copy';
                setDragged(item);
              }}
              onDragEnd={() => setDragged(undefined)}
              onClick={() => familyOf(item) === 'Other' ? props.onInspect(item.id) : place(item)}
            >
              <Preview item={item} empty="—" /><span>{item.title}</span>
            </button>
          ))}
          {!props.items.length && <p>No matching assets.</p>}
        </div>
      </div>
    </main>
  );
}

function Crossfade(props: WorkspaceProps) {
  const [picked, setPicked] = useState<Partial<Record<'A' | 'B', string>>>({});
  const [split, setSplit] = useState(50);
  const sides = ['A', 'B'] as const;
  const [left, right] = sides.map((side, index) => props.items.find(({ id }) => id === picked[side]) ?? props.items[index]);
  return (
    <main className="study study-crossfade">
      <header className="crossfade-bar"><h1>Compare renders</h1><Tools {...props} /></header>
      <div className="crossfade-work">
        <div className="crossfade-screen">
          <div className="crossfade-layer"><Preview item={right} empty="Choose a second render" /></div>
          <div className="crossfade-layer" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
            <Preview item={left} empty="Choose a first render" />
          </div>
          <div className="crossfade-line" style={{ left: `${split}%` }} />
          <input className="crossfade-slider" type="range" aria-label="Comparison split"
            aria-valuetext={`${split}% A, ${100 - split}% B`}
            value={split} onChange={(e) => setSplit(e.target.valueAsNumber)} />
        </div>
        <div className="crossfade-sources">
          {sides.map((side, index) => {
            const item = index === 0 ? left : right;
            return <div key={side}>
              <label htmlFor={`crossfade-${side}`}>{side}</label>
              <select
                id={`crossfade-${side}`} aria-label={`Render ${side}`} value={item?.id ?? ''}
                onChange={(e) => setPicked((current) => ({ ...current, [side]: e.target.value }))}
              >
                {!item && <option value="">Choose render</option>}
                {props.items.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
              </select>
              {item && <button onClick={() => props.onInspect(item.id)}>Asset details</button>}
            </div>;
          })}
        </div>
      </div>
    </main>
  );
}

function FieldGuide(props: WorkspaceProps) {
  const [chapter, setChapter] = useState('All entries');
  const chapters = ['All entries', ...families.map(({ label }) => label)];
  const entries = (label: string) => label === 'All entries' ? props.items : props.items.filter((item) => familyOf(item) === label);
  const visible = entries(chapter);
  return (
    <main className="study study-field-guide">
      <div className="guide-layout">
        <header className="guide-index">
          <h1>Field<br />Guide</h1>
          <nav aria-label="Chapters">
            {chapters.map((label) => (
              <button key={label} aria-pressed={chapter === label} onClick={() => setChapter(label)}>
                {label}<span>{entries(label).length}</span>
              </button>
            ))}
          </nav>
          <Tools {...props} />
        </header>
        <section className="guide-chapter">
          <h2>{chapter === 'All entries' ? 'The collection' : chapter}</h2>
          {visible.map((item) => (
            <article className="guide-specimen" key={item.id}>
              <figure><Preview item={item} /></figure>
              <div>
                <p>{[familyOf(item), ...item.tags].join(' / ')}</p>
                <h3>{item.title}</h3>
                <p>{[item.renderer, item.c4dVersion && `Cinema 4D ${item.c4dVersion}`].filter(Boolean).join(' · ')}</p>
                <button onClick={() => props.onInspect(item.id)}>Read asset record</button>
              </div>
            </article>
          ))}
          {!visible.length && <p>No entries in this chapter.</p>}
        </section>
      </div>
    </main>
  );
}

function Intake(props: WorkspaceProps) {
  const [over, setOver] = useState(false);
  const stations = [
    { label: 'Missing files', empty: 'No missing files.', accepts: (item: LibraryItem) => item.missingAssets.length > 0 },
    { label: 'Needs preview', empty: 'Every asset has a preview.', accepts: (item: LibraryItem) => !item.missingAssets.length && !item.thumbnailFile },
    { label: 'Ready to browse', empty: 'No ready assets yet.', accepts: (item: LibraryItem) => !item.missingAssets.length && !!item.thumbnailFile },
  ];
  return (
    <main className="study study-intake">
      <header className="intake-rail"><b>FileBrowser / Intake</b><Tools {...props} /></header>
      <div className="intake-desk">
        <div>
          <section className="intake-drop" data-over={over}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); props.onDropFiles(Array.from(e.dataTransfer.files)); }}
          >
            <h1>Receive assets</h1>
            <p>Drop Cinema 4D files here to import them.</p>
            <button onClick={props.onImport}>Browse files</button>
          </section>
          {props.jobs.length > 0 && <p className="intake-job" role="status">{props.jobs.length} import jobs</p>}
        </div>
        <div className="intake-stations">
          {stations.map(({ label, empty, accepts }) => {
            const items = props.items.filter(accepts);
            return <section key={label} className="intake-station">
              <h2>{label}<span>{items.length}</span></h2>
              {items.map((item) => <article key={item.id}>
                <figure><Preview item={item} empty="—" /></figure>
                <div><button onClick={() => props.onInspect(item.id)}>{item.title}</button><small>{familyOf(item)}</small></div>
              </article>)}
              {!items.length && <p>{empty}</p>}
            </section>;
          })}
        </div>
      </div>
    </main>
  );
}

function Terminal(props: WorkspaceProps) {
  const [input, setInput] = useState('ls');
  const [command, setCommand] = useState('ls');
  const [selectedId, setSelectedId] = useState<string>();
  const argument = command.startsWith('find ') ? command.slice(5).trim() : '';
  const valid = command === 'ls' || Boolean(argument);
  const items = valid ? props.items.filter((item) => !argument || [item.title, familyOf(item), ...item.tags].some(
    (value) => value.toLowerCase().includes(argument.toLowerCase()),
  )) : [];
  const index = items.findIndex(({ id }) => id === selectedId);
  const item = items[index] ?? items[0];
  const inputRef = useRef<HTMLInputElement>(null);

  function run(next: string) {
    setInput(next);
    setCommand(next.trim());
    setSelectedId(undefined);
  }

  return (
    <main className="study study-terminal">
      <div className="terminal-wrap">
        <header className="terminal-bar"><h1>FileBrowser terminal</h1><Tools {...props} /></header>
        <form className="terminal-command" onSubmit={(e) => { e.preventDefault(); run(input); }}>
          <label htmlFor="asset-command">assets &gt;</label>
          <input id="asset-command" ref={inputRef} value={input} spellCheck={false} onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) {
                e.preventDefault();
                const active = index < 0 ? 0 : index;
                const next = active + (e.key === 'ArrowDown' ? 1 : -1);
                setSelectedId(items[Math.max(0, Math.min(items.length - 1, next))].id);
              }
            }}
          />
          <button type="submit">Run</button>
        </form>
        <div className="terminal-hints">
          <button onClick={() => run('ls')}>ls · list assets</button>
          <button onClick={() => { setInput('find '); inputRef.current?.focus(); }}>find · search by name, type or tag</button>
          <span>↑ ↓ select a result</span>
        </div>
        <p className="terminal-status" role="status">
          {valid ? `${items.length} ${items.length === 1 ? 'result' : 'results'}` : 'Use ls or find followed by a search term.'}
        </p>
        {items.length > 0 && (
          <table className="terminal-output">
            <thead><tr><th>Asset</th><th>Type</th><th>Renderer</th><th>Scene size</th></tr></thead>
            <tbody>{items.map((entry) => (
              <tr key={entry.id} data-selected={item.id === entry.id}>
                <td><button aria-current={item.id === entry.id} onClick={() => setSelectedId(entry.id)}>{entry.title}</button></td>
                <td>{familyOf(entry)}</td><td>{entry.renderer ?? '—'}</td><td>{formatBytes(entry.c4dSizeBytes)}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
        {item && <div className="terminal-selection">
          <figure><Preview item={item} /></figure>
          <div><p>{item.sceneFilename}</p><button onClick={() => props.onInspect(item.id)}>open record</button></div>
        </div>}
      </div>
    </main>
  );
}

const WORKSPACES = {
  assembly: Assembly,
  crossfade: Crossfade,
  'field-guide': FieldGuide,
  intake: Intake,
  terminal: Terminal,
};

export function WorkspaceStudy({ study, ...props }: WorkspaceProps & { study: Study }) {
  const Workspace = WORKSPACES[study];
  return <Workspace {...props} />;
}
