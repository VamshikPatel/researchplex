import { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowUp,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import './App.css';

const HISTORY_KEY = 'researchplex-recent-queries';

const SUGGESTIONS = [
  'Latest AI breakthroughs',
  'Quantum error correction',
  'Climate tech 2026',
  'Space exploration news',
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

function PerplexityMark({ size = 24 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 2.5v19" />
      <path d="M4.5 7.25L12 12l7.5-4.75" />
      <path d="M4.5 16.75L12 12l7.5 4.75" />
      <path d="M6.5 4v5.5L12 12l5.5-2.5V4" />
      <path d="M6.5 20v-5.5L12 12l5.5 2.5V20" />
    </svg>
  );
}

function App() {
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState('answer');
  const [highlightedSource, setHighlightedSource] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [mode, setMode] = useState('search');
  const [history, setHistory] = useState(() => {
    try {
      const saved = localStorage.getItem(HISTORY_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const inputRef = useRef(null);
  const highlightTimerRef = useRef(null);

  const hasThread = Boolean(loading || error || results);

  useEffect(() => {
    if (!hasThread && inputRef.current) {
      inputRef.current.style.height = 'auto';
      inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 180)}px`;
    }
  }, [query, hasThread]);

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

  const executeSearch = async (targetQuery) => {
    const trimmed = targetQuery.trim();
    if (!trimmed || loading) return;

    setSubmittedQuery(trimmed);
    setQuery('');
    setLoading(true);
    setError(null);
    setCopied(false);
    setActiveTab('answer');
    setHighlightedSource(null);
    setHistoryOpen(false);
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
      setHistory((prev) => {
        const next = [
          trimmed,
          ...prev.filter((item) => item.toLowerCase() !== trimmed.toLowerCase()),
        ].slice(0, 12);
        try {
          localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
    } catch (err) {
      console.error('Search failed:', err);
      setError(err?.message || 'Failed to fetch results. Please try again.');
      setResults(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    executeSearch(query);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      executeSearch(query);
    }
  };

  const handleNewThread = () => {
    setResults(null);
    setError(null);
    setSubmittedQuery('');
    setQuery('');
    setCopied(false);
    setActiveTab('answer');
    setHighlightedSource(null);
    setHistoryOpen(false);
    window.setTimeout(() => inputRef.current?.focus(), 0);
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
      // Clipboard blocked
    }
  };

  const handleCitationClick = (index) => {
    setActiveTab('answer');
    window.setTimeout(() => {
      const el = document.getElementById(`source-${index}`);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      setHighlightedSource(index);
      if (highlightTimerRef.current) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedSource(null);
      }, 1800);
    }, 0);
  };

  return (
    <div className="px-shell">
      {/* Slim Left Sidebar Rail (desktop) */}
      <aside className="px-rail" aria-label="Sidebar navigation">
        <button
          type="button"
          onClick={handleNewThread}
          className="px-rail-logo"
          aria-label="ResearchPlex home"
          title="ResearchPlex"
        >
          <PerplexityMark size={24} />
        </button>

        <button
          type="button"
          onClick={handleNewThread}
          className="px-rail-new"
          aria-label="New thread"
          title="New thread"
        >
          <Plus size={18} strokeWidth={1.8} />
        </button>

        <nav className="px-rail-nav">
          <button
            type="button"
            onClick={handleNewThread}
            className={`px-rail-item ${!historyOpen ? 'is-active' : ''}`}
          >
            <span className="px-rail-item-icon">
              <Search size={18} strokeWidth={1.75} />
            </span>
            <span>Search</span>
          </button>

          <button
            type="button"
            onClick={() => setHistoryOpen((prev) => !prev)}
            className={`px-rail-item ${historyOpen ? 'is-active' : ''}`}
          >
            <span className="px-rail-item-icon">
              <Clock size={18} strokeWidth={1.75} />
            </span>
            <span>Library</span>
          </button>
        </nav>

        <div className="px-rail-spacer" />
      </aside>

      {/* Recent Threads Drawer */}
      {historyOpen && (
        <>
          <div
            className="px-drawer-backdrop"
            onClick={() => setHistoryOpen(false)}
            aria-hidden="true"
          />
          <div className="px-drawer" role="dialog" aria-label="Recent searches">
            <div className="px-drawer-header">
              <span className="px-drawer-title">Library</span>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="px-ghost-btn"
                aria-label="Close library"
              >
                <X size={16} />
              </button>
            </div>
            <div className="px-drawer-list">
              {history.length === 0 ? (
                <div className="px-drawer-empty">No recent searches yet.</div>
              ) : (
                history.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => executeSearch(item)}
                    className="px-drawer-item"
                    title={item}
                  >
                    {item}
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}

      {/* Main Column */}
      <div className="px-main">
        {/* Mobile Top Bar */}
        <header className="px-mobile-bar">
          <button
            type="button"
            onClick={handleNewThread}
            className="px-rail-logo"
            aria-label="ResearchPlex home"
          >
            <PerplexityMark size={22} />
          </button>
          <div className="px-action-group">
            <button
              type="button"
              onClick={() => setHistoryOpen((prev) => !prev)}
              className="px-ghost-btn"
              aria-label="Library"
            >
              <Clock size={18} />
            </button>
            <button
              type="button"
              onClick={handleNewThread}
              className="px-rail-new"
              style={{ marginBottom: 0, width: 32, height: 32 }}
              aria-label="New thread"
            >
              <Plus size={16} />
            </button>
          </div>
        </header>

        {!hasThread ? (
          <main className="px-home">
            <h1 className="px-wordmark">researchplex</h1>

            <form onSubmit={handleSubmit} className="px-composer">
              <label htmlFor="px-home-input" className="sr-only">
                Ask anything
              </label>
              <textarea
                id="px-home-input"
                ref={inputRef}
                rows={1}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask anything..."
                disabled={loading}
                autoFocus
                className="px-composer-textarea"
              />
              <div className="px-composer-bar">
                <div className="px-mode-group" role="group" aria-label="Search mode">
                  <button
                    type="button"
                    onClick={() => setMode('search')}
                    className={`px-mode-btn ${mode === 'search' ? 'is-active' : ''}`}
                    aria-pressed={mode === 'search'}
                  >
                    <Search size={14} strokeWidth={2} />
                    <span>Search</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('research')}
                    className={`px-mode-btn ${mode === 'research' ? 'is-active' : ''}`}
                    aria-pressed={mode === 'research'}
                  >
                    <Globe size={14} strokeWidth={1.8} />
                    <span>Web</span>
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={loading || !query.trim()}
                  aria-label="Submit search"
                  className="px-submit-btn"
                >
                  <ArrowUp size={17} strokeWidth={2.2} />
                </button>
              </div>
            </form>

            <div className="px-suggestions" role="group" aria-label="Suggested queries">
              {SUGGESTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => executeSearch(item)}
                  className="px-chip"
                >
                  {item}
                </button>
              ))}
            </div>
          </main>
        ) : (
          <>
            <main className="px-thread">
              {submittedQuery && <h1 className="px-query-title">{submittedQuery}</h1>}

              {!loading && results && (
                <div className="px-tabs" role="tablist" aria-label="Result view">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'answer'}
                    onClick={() => setActiveTab('answer')}
                    className={`px-tab ${activeTab === 'answer' ? 'is-active' : ''}`}
                  >
                    <Sparkles size={15} strokeWidth={1.8} />
                    <span>Answer</span>
                  </button>
                  {normalizedSources.length > 0 && (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'sources'}
                      onClick={() => setActiveTab('sources')}
                      className={`px-tab ${activeTab === 'sources' ? 'is-active' : ''}`}
                    >
                      <Layers size={15} strokeWidth={1.8} />
                      <span>Sources</span>
                      <span className="px-tab-count">{normalizedSources.length}</span>
                    </button>
                  )}
                </div>
              )}

              {loading && (
                <div aria-busy="true" aria-label="Loading answer">
                  <div className="px-skeleton-grid">
                    <div className="px-skeleton" style={{ height: '74px' }} />
                    <div className="px-skeleton" style={{ height: '74px' }} />
                    <div className="px-skeleton" style={{ height: '74px' }} />
                    <div className="px-skeleton" style={{ height: '74px' }} />
                  </div>
                  <div className="px-skeleton-lines" style={{ marginTop: '20px' }}>
                    <div className="px-skeleton" style={{ height: '16px', width: '96%' }} />
                    <div className="px-skeleton" style={{ height: '16px', width: '91%' }} />
                    <div className="px-skeleton" style={{ height: '16px', width: '84%' }} />
                    <div className="px-skeleton" style={{ height: '16px', width: '68%' }} />
                  </div>
                </div>
              )}

              {error && !loading && (
                <div className="px-error" role="alert">
                  {error}
                </div>
              )}

              {results && !loading && activeTab === 'answer' && (
                <>
                  {normalizedSources.length > 0 && (
                    <section className="px-sources-row" aria-label="Top sources">
                      {normalizedSources.map((source, idx) => {
                        const num = idx + 1;
                        return (
                          <a
                            key={`${source.url}-${idx}`}
                            id={`source-${num}`}
                            href={source.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`px-source-card ${
                              highlightedSource === num ? 'is-highlighted' : ''
                            }`}
                          >
                            <div className="px-source-head">
                              <img
                                src={getFaviconUrl(source.url)}
                                alt=""
                                className="px-favicon"
                                loading="lazy"
                              />
                              <span className="px-source-domain">{getHostname(source.url)}</span>
                              <span className="px-source-index">{num}</span>
                            </div>
                            <div className="px-source-title">{source.title || source.url}</div>
                          </a>
                        );
                      })}
                    </section>
                  )}

                  <article className="px-answer" aria-label="Answer">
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
                                className="px-cite"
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

                  <div className="px-actions">
                    <div className="px-action-group">
                      <button type="button" onClick={handleCopy} className="px-ghost-btn">
                        {copied ? <Check size={14} /> : <Copy size={14} />}
                        <span>{copied ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button type="button" onClick={handleNewThread} className="px-ghost-btn">
                        <RotateCcw size={14} />
                        <span>New thread</span>
                      </button>
                    </div>

                    {normalizedSources.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('sources')}
                        className="px-source-stack-btn"
                      >
                        <span className="px-favicon-stack" aria-hidden="true">
                          {normalizedSources.slice(0, 4).map((s, i) => (
                            <img key={`${s.url}-${i}`} src={getFaviconUrl(s.url)} alt="" />
                          ))}
                        </span>
                        <span>{normalizedSources.length} sources</span>
                      </button>
                    )}
                  </div>
                </>
              )}

              {results && !loading && activeTab === 'sources' && (
                <section className="px-sources-list" aria-label="All sources">
                  {normalizedSources.map((source, idx) => {
                    const num = idx + 1;
                    return (
                      <a
                        key={`${source.url}-${idx}`}
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-source-list-item"
                      >
                        <div className="px-source-list-main">
                          <span className="px-source-list-num">{num}</span>
                          <div style={{ minWidth: 0 }}>
                            <div className="px-source-title">{source.title || source.url}</div>
                            <div className="px-source-head" style={{ marginTop: 4 }}>
                              <img src={getFaviconUrl(source.url)} alt="" className="px-favicon" />
                              <span className="px-source-domain">{source.url}</span>
                            </div>
                          </div>
                        </div>
                        <ExternalLink size={15} style={{ flexShrink: 0, color: 'var(--on-surface-variant)' }} />
                      </a>
                    );
                  })}
                </section>
              )}
            </main>

            <div className="px-dock">
              <div className="px-dock-inner">
                <form onSubmit={handleSubmit} className="px-composer px-composer--compact">
                  <label htmlFor="px-followup-input" className="sr-only">
                    Ask a follow-up
                  </label>
                  <input
                    id="px-followup-input"
                    ref={inputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Ask a follow-up..."
                    disabled={loading}
                    className="px-composer-input"
                  />
                  <button
                    type="submit"
                    disabled={loading || !query.trim()}
                    aria-label="Submit follow-up"
                    className="px-submit-btn"
                  >
                    <ArrowUp size={16} strokeWidth={2.2} />
                  </button>
                </form>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default App;
