import { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowUp,
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Layers,
  Menu,
  Moon,
  PanelLeft,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import './App.css';

const SESSIONS_KEY = 'researchplex-sessions';
const THEME_KEY = 'researchplex-theme';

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
    return 'dark';
  });

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState('answer');
  const [highlightedSource, setHighlightedSource] = useState(null);
  const [mode, setMode] = useState('search');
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
      // Ignore storage quota errors
    }
  }, [sessions]);

  useEffect(() => {
    if (!hasThread && inputRef.current) {
      inputRef.current.style.height = 'auto';
      inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 180)}px`;
    }
  }, [query, hasThread]);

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
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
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
    setActiveTab('answer');
    setHighlightedSource(null);
    setMobileMenuOpen(false);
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
        const nextSession = {
          id: sessionId,
          query: trimmed,
          results: data,
          bookmarked: false,
          createdAt: Date.now(),
        };
        return [nextSession, ...prev].slice(0, 20);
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
    setActiveTab('answer');
    setHighlightedSource(null);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0 });
  };

  const handleDeleteSession = (e, id) => {
    e.stopPropagation();
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) {
      handleNewSession();
    }
  };

  const handleToggleBookmark = () => {
    if (!activeSessionId) return;
    setSessions((prev) =>
      prev.map((s) => (s.id === activeSessionId ? { ...s, bookmarked: !s.bookmarked } : s))
    );
  };

  const handleNewSession = () => {
    setActiveSessionId(null);
    setResults(null);
    setError(null);
    setSubmittedQuery('');
    setQuery('');
    setCopied(false);
    setActiveTab('answer');
    setHighlightedSource(null);
    setMobileMenuOpen(false);
    window.setTimeout(() => inputRef.current?.focus(), 0);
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

  const modelLabel = results?.model || 'gpt-oss-120b';

  return (
    <div className="px-app">
      {mobileMenuOpen && (
        <div
          className="px-mobile-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar (exact perplexity.ai layout) */}
      <aside
        className={`px-sidebar ${sidebarCollapsed ? 'is-collapsed' : ''} ${
          mobileMenuOpen ? 'is-mobile-open' : ''
        }`}
        aria-label="Sidebar"
      >
        <div className="px-sidebar-top">
          <button
            type="button"
            onClick={handleNewSession}
            className="px-sidebar-brand"
            aria-label="ResearchPlex home"
          >
            <span className="px-sidebar-brand-mark">
              <PerplexityMark size={22} />
            </span>
            {!sidebarCollapsed && <span>researchplex</span>}
          </button>

          <div className="px-sidebar-tools">
            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={handleNewSession}
                className="px-icon-btn"
                title="Search"
                aria-label="Focus search"
              >
                <Search size={16} strokeWidth={1.8} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              className="px-icon-btn"
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              <PanelLeft size={16} strokeWidth={1.8} />
            </button>
          </div>
        </div>

        <nav className="px-nav-list">
          <button
            type="button"
            onClick={handleNewSession}
            className={`px-nav-item ${!hasThread ? 'is-active' : ''}`}
            title="New session"
          >
            <Plus size={16} strokeWidth={1.9} />
            {!sidebarCollapsed && <span>New session</span>}
          </button>
        </nav>

        {!sidebarCollapsed && (
          <div className="px-sidebar-scroll">
            {bookmarkedSessions.length > 0 && (
              <div>
                <div className="px-sidebar-section-label">Bookmarks</div>
                {bookmarkedSessions.map((session) => (
                  <div
                    key={`bm-${session.id}`}
                    className={`px-session-row ${activeSessionId === session.id ? 'is-active' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenSession(session)}
                      className="px-session-btn"
                      title={session.query}
                    >
                      {session.query}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteSession(e, session.id)}
                      className="px-session-delete"
                      aria-label="Delete session"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div>
              <div className="px-sidebar-section-label">Sessions</div>
              {sessions.length === 0 ? (
                <div className="px-session-empty">Your searches appear here</div>
              ) : (
                sessions.map((session) => (
                  <div
                    key={session.id}
                    className={`px-session-row ${activeSessionId === session.id ? 'is-active' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenSession(session)}
                      className="px-session-btn"
                      title={session.query}
                    >
                      {session.query}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteSession(e, session.id)}
                      className="px-session-delete"
                      aria-label="Delete session"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        <div className="px-sidebar-footer">
          <button
            type="button"
            onClick={toggleTheme}
            className="px-theme-btn"
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            {theme === 'dark' ? <Sun size={16} strokeWidth={1.8} /> : <Moon size={16} strokeWidth={1.8} />}
            {!sidebarCollapsed && <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className={`px-main ${sidebarCollapsed ? 'is-collapsed' : ''}`}>
        <header className="px-top-utils">
          <div className="px-mobile-left">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="px-icon-btn"
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <button
              type="button"
              onClick={handleNewSession}
              className="px-sidebar-brand"
              style={{ fontSize: 15 }}
            >
              <span className="px-sidebar-brand-mark">
                <PerplexityMark size={18} />
              </span>
              <span>researchplex</span>
            </button>
          </div>

          <div className="px-top-right">
            <button
              type="button"
              onClick={toggleTheme}
              className="px-top-pill"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </header>

        {!hasThread ? (
          <main className="px-home">
            <span className="px-home-mark">
              <PerplexityMark size={30} />
            </span>
            <h1 className="px-home-heading">What do you want to know?</h1>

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
                <div className="px-composer-left">
                  <button
                    type="button"
                    onClick={handleNewSession}
                    className="px-icon-btn"
                    title="New session"
                    aria-label="New session"
                  >
                    <Plus size={17} strokeWidth={1.8} />
                  </button>
                  <div className="px-mode-toggle" role="group" aria-label="Search mode">
                    <button
                      type="button"
                      onClick={() => setMode('search')}
                      className={`px-mode-btn ${mode === 'search' ? 'is-active' : ''}`}
                      aria-pressed={mode === 'search'}
                    >
                      <Search size={13} strokeWidth={2} />
                      <span>Search</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('web')}
                      className={`px-mode-btn ${mode === 'web' ? 'is-active' : ''}`}
                      aria-pressed={mode === 'web'}
                    >
                      <Globe size={13} strokeWidth={1.8} />
                      <span>Web</span>
                    </button>
                  </div>
                </div>

                <div className="px-composer-right">
                  <span className="px-model-label">{modelLabel}</span>
                  <button
                    type="submit"
                    disabled={loading || !query.trim()}
                    aria-label="Submit search"
                    className="px-submit-btn"
                  >
                    <ArrowUp size={17} strokeWidth={2.2} />
                  </button>
                </div>
              </div>
            </form>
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
                    <Sparkles size={14} strokeWidth={1.8} />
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
                      <Layers size={14} strokeWidth={1.8} />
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
                  <div className="px-skeleton-lines">
                    <div className="px-skeleton" style={{ height: '16px', width: '96%' }} />
                    <div className="px-skeleton" style={{ height: '16px', width: '90%' }} />
                    <div className="px-skeleton" style={{ height: '16px', width: '82%' }} />
                    <div className="px-skeleton" style={{ height: '16px', width: '64%' }} />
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
                    <section className="px-sources-row" aria-label="Sources">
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
                      {activeSession && (
                        <button
                          type="button"
                          onClick={handleToggleBookmark}
                          className={`px-ghost-btn ${activeSession.bookmarked ? 'is-active' : ''}`}
                        >
                          <Bookmark
                            size={14}
                            fill={activeSession.bookmarked ? 'currentColor' : 'none'}
                          />
                          <span>{activeSession.bookmarked ? 'Saved' : 'Bookmark'}</span>
                        </button>
                      )}
                      <button type="button" onClick={handleNewSession} className="px-ghost-btn">
                        <RotateCcw size={14} />
                        <span>New session</span>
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
                        <ExternalLink
                          size={15}
                          style={{ flexShrink: 0, color: 'var(--on-surface-variant)' }}
                        />
                      </a>
                    );
                  })}
                </section>
              )}
            </main>

            <div className={`px-dock ${sidebarCollapsed ? 'is-collapsed' : ''}`}>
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
