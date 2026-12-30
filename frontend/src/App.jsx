import { useEffect, useRef, useState } from 'react';
import { guns, gunNames, VALID_BUDGETS, VALID_MODES, VALID_RANGES } from './guns';
import './App.css';

const STORAGE_KEY = 'df_saved_v1';

const SearchIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 5 5"/></svg>
);

const BookmarkIcon = ({ filled }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill={filled ? 'currentColor' : 'none'}><path d="M6.5 3.5h11v17l-5.5-3.8-5.5 3.8z"/></svg>
);

const CopyIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>
);

const ChevronIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 9 5 5 5-5"/></svg>
);

function clean(value) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function shortHash(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function buildKey(build) {
  return build.id || build.code || `${build.name}|${build.mode}|${build.range || ''}|${shortHash((build.parts || []).join('|'))}`;
}

function App() {
  const [mode, setMode] = useState('Warfare');
  const [query, setQuery] = useState('');
  const [budget, setBudget] = useState('');
  const [range, setRange] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const [saved, setSaved] = useState(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || localStorage.getItem('saved') || '[]');
      return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
    } catch {
      return [];
    }
  });
  const [copiedKey, setCopiedKey] = useState('');
  const [backupMessage, setBackupMessage] = useState('');
  const [backupOpen, setBackupOpen] = useState(false);
  const importRef = useRef(null);

  useEffect(() => {
    const raw = location.hash.slice(1);
    if (!raw) return;
    if (!raw.includes('=')) {
      try { setQuery(decodeURIComponent(raw)); } catch { /* ignore malformed hash */ }
      return;
    }
    const params = new URLSearchParams(raw);
    if (VALID_MODES.includes(params.get('mode'))) setMode(params.get('mode'));
    setQuery(params.get('q') || '');
    setBudget(VALID_BUDGETS.includes(params.get('budget')) ? params.get('budget') : '');
    setRange(VALID_RANGES.includes(params.get('range')) ? params.get('range') : '');
    setSavedOnly(params.get('fav') === '1');
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (mode !== 'Warfare') params.set('mode', mode);
    if (query.trim()) params.set('q', query.trim());
    if (budget) params.set('budget', budget);
    if (range) params.set('range', range);
    if (savedOnly) params.set('fav', '1');
    const hash = params.toString();
    history.replaceState(null, '', hash ? `#${hash}` : `${location.pathname}${location.search}`);
  }, [mode, query, budget, range, savedOnly]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch { /* storage may be unavailable */ }
  }, [saved]);

  const found = guns.filter((build) =>
    build.mode === mode &&
    clean(build.name).includes(clean(query)) &&
    (!budget || build.budget === budget) &&
    (!range || build.range === range) &&
    (!savedOnly || saved.includes(buildKey(build)))
  );

  const filtered = savedOnly || budget || range;
  const waiting = filtered ? [] : gunNames.filter((name) =>
    clean(name).includes(clean(query)) &&
    !guns.some((build) => build.name === name && build.mode === mode)
  );

  function toggleSaved(build) {
    const key = buildKey(build);
    setSaved((current) => current.includes(key) ? current.filter((item) => item !== key) : [...current, key]);
  }

  async function copyBuild(build) {
    const text = build.parts ? build.parts.join(', ') : build.code;
    const key = buildKey(build);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((current) => current === key ? '' : current), 1600);
    } catch {
      setCopiedKey(`manual:${key}`);
    }
  }

  function clearFilters() {
    setQuery('');
    setBudget('');
    setRange('');
    setSavedOnly(false);
  }

  function exportSaved() {
    const blob = new Blob([JSON.stringify({ version: 1, saved }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'delta-force-saved-builds.json';
    anchor.click();
    URL.revokeObjectURL(url);
    setBackupMessage(`Exported ${saved.length} saved build${saved.length === 1 ? '' : 's'}.`);
  }

  function importSaved(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.saved) ? parsed.saved : null);
        if (!list) throw new Error('Invalid format');
        const nextSaved = [...new Set([...saved, ...list.filter((item) => typeof item === 'string')])];
        setSaved(nextSaved);
        setBackupMessage(`Imported! You now have ${nextSaved.length} saved build${nextSaved.length === 1 ? '' : 's'}.`);
      } catch {
        setBackupMessage('Could not read file. Use a JSON export from this page.');
      }
      event.target.value = '';
    };
    reader.readAsText(file);
  }

  return (
    <main className="armory">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true"><span>DF</span></div>
          <div>
            <p>FIELD ARMORY</p>
            <h1>BUILD INDEX</h1>
          </div>
        </div>
        <button className={`saved-toggle ${savedOnly ? 'active' : ''}`} type="button" onClick={() => setSavedOnly((value) => !value)} aria-pressed={savedOnly}>
          <BookmarkIcon filled={savedOnly} />
          <span>Saved</span>
          <b>{saved.length}</b>
        </button>
      </header>

      <section className="mode-row" aria-label="Game mode">
        {VALID_MODES.map((item) => (
          <button key={item} type="button" className={mode === item ? 'active' : ''} onClick={() => setMode(item)}>
            <span>{item}</span>
            <small>{guns.filter((build) => build.mode === item).length} builds</small>
          </button>
        ))}
      </section>

      <section className="command-bar">
        <label className="search-box">
          <SearchIcon />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search weapon..."
            aria-label="Search weapon"
          />
          {query && <button type="button" className="clear-search" onClick={() => setQuery('')} aria-label="Clear search">×</button>}
        </label>
        <label className="filter-select">
          <span>Budget</span>
          <select value={budget} onChange={(event) => setBudget(event.target.value)}>
            <option value="">Any</option>
            {VALID_BUDGETS.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="filter-select">
          <span>Range</span>
          <select value={range} onChange={(event) => setRange(event.target.value)}>
            <option value="">Any</option>
            {VALID_RANGES.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        {(query || budget || range || savedOnly) && (
          <button type="button" className="clear-filter" onClick={clearFilters}>Reset</button>
        )}
      </section>

      <section className="results-head">
        <div>
          <p>{mode} / LOADOUT DATABASE</p>
          <h2>{found.length} {found.length === 1 ? 'BUILD' : 'BUILDS'} FOUND</h2>
        </div>
        <button type="button" className="backup-toggle" onClick={() => setBackupOpen((value) => !value)} aria-expanded={backupOpen}>
          Manage saved builds <ChevronIcon />
        </button>
      </section>

      {backupOpen && (
        <section className="backup-panel">
          <p>Saved builds are stored locally in this browser.</p>
          <div>
            <button type="button" onClick={exportSaved}>Export JSON</button>
            <button type="button" onClick={() => importRef.current?.click()}>Import JSON</button>
            <input ref={importRef} type="file" accept=".json,application/json" onChange={importSaved} hidden />
          </div>
          {backupMessage && <span aria-live="polite">{backupMessage}</span>}
        </section>
      )}

      {found.length === 0 && waiting.length === 0 ? (
        <section className="empty-state">
          <div className="empty-cross" aria-hidden="true">×</div>
          <h3>NO MATCHING LOADOUTS</h3>
          <p>Try another weapon name or remove a filter.</p>
          <button type="button" onClick={clearFilters}>Clear all filters</button>
        </section>
      ) : (
        <section className="build-grid" aria-live="polite">
          {found.map((build) => {
            const key = buildKey(build);
            const isSaved = saved.includes(key);
            const isUntested = /not tested|guess|calibration only/i.test(build.note || '') ||
              (Array.isArray(build.parts) && build.parts.some((part) => /guess|try /i.test(part)));
            return (
              <article className="build-card" key={key}>
                <div className="card-top">
                  <div className="weapon-class">{build.range === 'Close' ? 'CQB' : build.range === 'Long' ? 'LONG RANGE' : 'ASSAULT PLATFORM'}</div>
                  <button
                    type="button"
                    className={`card-save ${isSaved ? 'active' : ''}`}
                    onClick={() => toggleSaved(build)}
                    aria-label={isSaved ? `Remove ${build.name} from saved builds` : `Save ${build.name}`}
                  >
                    <BookmarkIcon filled={isSaved} />
                  </button>
                </div>
                <div className="weapon-heading">
                  <h3>{build.name}</h3>
                  {isUntested && <span className="untested">UNTESTED</span>}
                </div>
                <div className="card-meta">
                  {build.budget && <span>{build.budget}</span>}
                  {build.range && <span>{build.range}</span>}
                  <span>Updated {build.updated || '2026-12-30'}</span>
                </div>
                {build.note && <p className="source-note">{build.note}</p>}
                <div className="build-code">
                  {build.parts ? (
                    <ul>{build.parts.map((part) => <li key={part}>{part}</li>)}</ul>
                  ) : (
                    <code>{build.code}</code>
                  )}
                </div>
                <button type="button" className="copy-button" onClick={() => copyBuild(build)}>
                  <CopyIcon />
                  {copiedKey === key ? 'Copied' : copiedKey === `manual:${key}` ? 'Select text to copy' : 'Copy build'}
                </button>
              </article>
            );
          })}

          {waiting.map((name) => (
            <article className="build-card pending-card" key={name}>
              <div className="card-top">
                <div className="weapon-class">DATABASE ENTRY</div>
              </div>
              <div className="weapon-heading"><h3>{name}</h3><span className="pending">PENDING</span></div>
              <p className="source-note">Build coming soon</p>
              <details className="estimate">
                <summary>Estimated calibration <ChevronIcon /></summary>
                <p>Pattern guess, not tested on the {name}. Use only sliders your parts have.</p>
                <ul>
                  <li>Barrel: Weight +50 g, Length +10 mm</li>
                  <li>Rear grip: Weight +50 g</li>
                  <li>Stock: Weight +50 g</li>
                  <li>Foregrip: try Thickness -20 mm, then +20 mm</li>
                </ul>
              </details>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}

export default App;
