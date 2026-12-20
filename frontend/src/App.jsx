import { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowRight, ArrowUpRight, Trash2, X } from 'lucide-react';
import './App.css';

const SESSIONS_KEY = 'researchplex-sessions';
const THEME_KEY = 'researchplex-aspen-theme';

const SUGGESTIONS = [
  'Latest AI research breakthroughs',
  'Quantum error correction',
  'Quantitative trading infrastructure',
  'Climate technology 2026',
];

function getHostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function getFaviconUrl(url) {
  const host = getHostname(url);
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=32`;
}

function linkifyCitations(text) {
  if (!text || typeof text !== 'string') return '';
  return text.replace(/\[(\d+)\](?!\()/g, '[$1](#source-$1)');
}

function loadSessions() {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function App() {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'light';
  });

  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [highlightedSource, setHighlightedSource] = useState(null);
  const [sessions, setSessions] = useState(loadSessions);

  const inputRef = useRef(null);
  const highlightTimerRef = useRef(null);

  const hasThread = Boolean(loading || error || results);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
    } catch {
      // Ignore storage errors
    }
  }, [sessions]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || null,
    [sessions, activeSessionId]
  );

  const bookmarkedSessions = useMemo(
    () => sessions.filter((s) => s.bookmarked),
    [sessions]
  );

  const normalizedSources = useMemo(() => {
    if (!results) return [];
    if (Array.isArray(results.sourceDetails) && results.sourceDetails.length > 0) {
      return results.sourceDetails;
    }
    if (Array.isArray(results.sources)) {
      return results.sources.map((url) => ({ title: url, url }));
    }
    return [];
  }, [results]);

  const rawAnswer = useMemo(() => {
    if (!results) return '';
    return (
      results.content ||
      results.answer ||
      results.choices?.[0]?.message?.content ||
      'No answer available.'
    );
  }, [results]);

  const markdownAnswer = useMemo(() => linkifyCitations(rawAnswer), [rawAnswer]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const executeSearch = async (targetQuery) => {
    const trimmed = targetQuery.trim();
    if (!trimmed || loading) return;

    const sessionId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    setSubmittedQuery(trimmed);
    setActiveSessionId(sessionId);
    setQuery('');
    setLoading(true);
    setError(null);
    setCopied(false);
    setDrawerOpen(false);
    setHighlightedSource(null);
    window.scrollTo({ top: 0 });

    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || 'http://localhost:3001'}/api/search`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: trimmed }),
        }
      );

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.error ||
            data?.content ||
            `Search failed: ${response.status} ${response.statusText}`
        );
      }

      setResults(data);
      setSessions((prev) => {
        const entry = {
          id: sessionId,
          query: trimmed,
          results: data,
          bookmarked: false,
          createdAt: Date.now(),
        };
        return [entry, ...prev].slice(0, 20);
      });
    } catch (err) {
      console.error('Search failed:', err);
      setError(err?.message || 'Failed to fetch results. Please try again.');
      setResults(null);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenSession = (session) => {
    setActiveSessionId(session.id);
    setSubmittedQuery(session.query);
    setResults(session.results);
    setError(null);
    setLoading(false);
    setCopied(false);
    setDrawerOpen(false);
    setHighlightedSource(null);
    window.scrollTo({ top: 0 });
  };

  const handleDeleteSession = (e, id) => {
    e.stopPropagation();
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) {
      handleNewSearch();
    }
  };

  const handleToggleBookmark = () => {
    if (!activeSessionId) return;
    setSessions((prev) =>
      prev.map((s) => (s.id === activeSessionId ? { ...s, bookmarked: !s.bookmarked } : s))
    );
  };

  const handleNewSearch = () => {
    setActiveSessionId(null);
    setResults(null);
    setError(null);
    setSubmittedQuery('');
    setQuery('');
    setCopied(false);
    setDrawerOpen(false);
    setHighlightedSource(null);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    executeSearch(query);
  };

  const handleCopy = async () => {
    if (!rawAnswer) return;
    const sourcesText =
      normalizedSources.length > 0
        ? `\n\nSources:\n${normalizedSources.map((s, idx) => `[${idx + 1}] ${s.url}`).join('\n')}`
        : '';
    try {
      await navigator.clipboard.writeText(`${rawAnswer}${sourcesText}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleCitationClick = (index) => {
    const el = document.getElementById(`source-${index}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedSource(index);
    if (highlightTimerRef.current) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedSource(null);
    }, 1800);
  };

  return (
    <div className="aspen-app">
      {/* Top 60px Square Swiss Bar */}
      <header className="aspen-header">
        <button
          type="button"
          onClick={handleNewSearch}
          className="aspen-home-btn"
          aria-label="ResearchPlex home"
        >
          <span className="aspen-brand-square" aria-hidden="true" />
          <span>ResearchPlex</span>
        </button>

        <nav className="aspen-nav" aria-label="Primary">
          <button type="button" onClick={handleNewSearch} className="aspen-btn-ghost">
            Search
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen((prev) => !prev)}
            className={`aspen-btn-ghost ${drawerOpen ? 'is-active' : ''}`}
          >
            <span>Sessions</span>
            {sessions.length > 0 && (
              <span className="aspen-count-tag">{String(sessions.length).padStart(2, '0')}</span>
            )}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="aspen-btn-ghost"
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
          >
            {theme === 'light' ? 'Dark' : 'Light'}
          </button>
        </nav>
      </header>

      {/* Slide-over Sessions Drawer */}
      {drawerOpen && (
        <>
          <div
            className="aspen-drawer-backdrop"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="aspen-drawer" aria-label="Saved sessions">
            <div className="aspen-drawer-head">
              <span className="aspen-mono">Sessions / {String(sessions.length).padStart(2, '0')}</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="aspen-btn-ghost"
                aria-label="Close sessions"
              >
                <X size={18} />
              </button>
            </div>

            {bookmarkedSessions.length > 0 && (
              <div>
                <div className="aspen-mono" style={{ marginBottom: 8, color: 'var(--on-surface-muted)' }}>
                  Saved
                </div>
                <div className="aspen-drawer-list">
                  {bookmarkedSessions.map((session) => (
                    <div key={`bm-${session.id}`} className="aspen-drawer-row">
                      <button
                        type="button"
                        onClick={() => handleOpenSession(session)}
                        className="aspen-drawer-item"
                      >
                        {session.query}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteSession(e, session.id)}
                        className="aspen-drawer-del"
                        aria-label="Delete session"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="aspen-mono" style={{ marginBottom: 8, color: 'var(--on-surface-muted)' }}>
                History
              </div>
              {sessions.length === 0 ? (
                <div className="aspen-mono" style={{ color: 'var(--on-surface-muted)', padding: '8px 0' }}>
                  No queries yet
                </div>
              ) : (
                <div className="aspen-drawer-list">
                  {sessions.map((session) => (
                    <div key={session.id} className="aspen-drawer-row">
                      <button
                        type="button"
                        onClick={() => handleOpenSession(session)}
                        className="aspen-drawer-item"
                      >
                        {session.query}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteSession(e, session.id)}
                        className="aspen-drawer-del"
                        aria-label="Delete session"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </>
      )}

      <main className="aspen-main">
        {!hasThread ? (
          <section className="aspen-hero">
            <div className="aspen-display-wrap">
              <div className="aspen-mono" style={{ color: 'var(--on-surface-muted)' }}>
                Live Web Research &amp; Synthesis
              </div>
              <h1 className="aspen-display-title">
                <span>Research</span>
                <span className="aspen-display-dot" aria-hidden="true" />
              </h1>
            </div>

            <div className="aspen-rule-section">
              <div className="aspen-search-grid">
                <div className="aspen-grid-label aspen-mono">
                  01 / Query Index
                </div>

                <div>
                  <form onSubmit={handleSubmit} className="aspen-composer">
                    <label htmlFor="aspen-search-input" className="sr-only">
                      Ask anything
                    </label>
                    <input
                      id="aspen-search-input"
                      ref={inputRef}
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Ask anything..."
                      disabled={loading}
                      autoFocus
                      className="aspen-composer-input"
                    />
                    <button
                      type="submit"
                      disabled={loading || !query.trim()}
                      className="aspen-composer-submit"
                    >
                      <span>Ask</span>
                      <ArrowRight size={16} strokeWidth={1.75} />
                    </button>
                  </form>

                  <div className="aspen-index-list" role="group" aria-label="Suggested queries">
                    {SUGGESTIONS.map((item, idx) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => executeSearch(item)}
                        className="aspen-index-row"
                      >
                        <span className="aspen-mono">{String(idx + 1).padStart(2, '0')}</span>
                        <span className="aspen-index-row-title">{item}</span>
                        <ArrowUpRight size={18} strokeWidth={1.5} />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <>
            <section className="aspen-thread">
              <div className="aspen-thread-meta">
                <div className="aspen-mono" style={{ color: 'var(--on-surface-muted)' }}>
                  {loading
                    ? 'Status / Retrieving Sources'
                    : error
                      ? 'Status / Request Error'
                      : `01 Answer · 02 Sources [${String(normalizedSources.length).padStart(2, '0')}]`}
                </div>

                {results && !loading && (
                  <div className="aspen-thread-actions">
                    <button type="button" onClick={handleCopy} className="aspen-btn-ghost">
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                    {activeSession && (
                      <button
                        type="button"
                        onClick={handleToggleBookmark}
                        className={`aspen-btn-ghost ${activeSession.bookmarked ? 'is-active' : ''}`}
                      >
                        {activeSession.bookmarked ? 'Saved' : 'Save'}
                      </button>
                    )}
                    <button type="button" onClick={handleNewSearch} className="aspen-btn-ghost">
                      New search
                    </button>
                  </div>
                )}
              </div>

              {submittedQuery && <h1 className="aspen-query-heading">{submittedQuery}</h1>}

              {error && !loading && (
                <div className="aspen-error" role="alert">
                  {error}
                </div>
              )}

              <div className="aspen-thread-grid">
                <div>
                  {loading && (
                    <div className="aspen-skeleton-stack" aria-busy="true" aria-label="Loading answer">
                      <div className="aspen-skeleton" style={{ height: 22, width: '92%' }} />
                      <div className="aspen-skeleton" style={{ height: 22, width: '84%' }} />
                      <div className="aspen-skeleton" style={{ height: 22, width: '76%' }} />
                      <div className="aspen-skeleton" style={{ height: 22, width: '60%' }} />
                    </div>
                  )}

                  {results && !loading && (
                    <article className="aspen-answer" aria-label="Answer">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                          a: ({ href, children }) => {
                            if (href && href.startsWith('#source-')) {
                              const idx = Number.parseInt(href.replace('#source-', ''), 10);
                              return (
                                <button
                                  type="button"
                                  onClick={() => handleCitationClick(idx)}
                                  className="aspen-cite"
                                  aria-label={`Jump to source ${idx}`}
                                >
                                  {children}
                                </button>
                              );
                            }
                            return (
                              <a href={href} target="_blank" rel="noopener noreferrer">
                                {children}
                              </a>
                            );
                          },
                        }}
                      >
                        {markdownAnswer}
                      </ReactMarkdown>
                    </article>
                  )}
                </div>

                {normalizedSources.length > 0 && !loading && (
                  <aside className="aspen-sources" aria-label="Sources">
                    <div className="aspen-sources-head aspen-mono">
                      <span>Sources</span>
                      <span>[{String(normalizedSources.length).padStart(2, '0')}]</span>
                    </div>
                    {normalizedSources.map((source, idx) => {
                      const num = idx + 1;
                      return (
                        <a
                          key={`${source.url}-${idx}`}
                          id={`source-${num}`}
                          href={source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`aspen-source-row ${
                            highlightedSource === num ? 'is-highlighted' : ''
                          }`}
                        >
                          <div className="aspen-source-top">
                            <span className="aspen-source-meta">
                              <span className="aspen-mono">{String(num).padStart(2, '0')}</span>
                              <img
                                src={getFaviconUrl(source.url)}
                                alt=""
                                className="aspen-favicon"
                                loading="lazy"
                              />
                              <span className="aspen-mono aspen-source-domain">
                                {getHostname(source.url)}
                              </span>
                            </span>
                            <ArrowUpRight size={14} strokeWidth={1.6} />
                          </div>
                          <div className="aspen-source-title">{source.title || source.url}</div>
                        </a>
                      );
                    })}
                  </aside>
                )}
              </div>
            </section>

            <div className="aspen-dock">
              <form onSubmit={handleSubmit} className="aspen-composer">
                <label htmlFor="aspen-followup-input" className="sr-only">
                  Ask a follow-up
                </label>
                <input
                  id="aspen-followup-input"
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Ask a follow-up..."
                  disabled={loading}
                  className="aspen-composer-input"
                />
                <button
                  type="submit"
                  disabled={loading || !query.trim()}
                  className="aspen-composer-submit"
                >
                  <span>Ask</span>
                  <ArrowRight size={15} strokeWidth={1.75} />
                </button>
              </form>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default App;
