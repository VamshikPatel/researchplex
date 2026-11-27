import { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowRight, ArrowUp, ArrowUpRight, Check, Copy, RotateCcw } from 'lucide-react';
import './App.css';
import { ThemeProvider } from './components/theme-provider';
import { ModeToggle } from './components/mode-toggle';
import { HalftoneGlobe } from './components/halftone-globe';
import { CrosshairBox } from './components/crosshair-box';
import { Spinner } from './components/ui/spinner';

const SAMPLE_QUERIES = [
  'NVIDIA new releases',
  'Quantum error correction',
  'Groq LPU architecture',
];

const HISTORY_STORAGE_KEY = 'researchplex-recent-queries';

function formatClock(date) {
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function getHostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

// Convert inline citations like [1] into internal anchor links (#source-1)
// while leaving standard markdown links [label](url) untouched.
function linkifyCitations(text) {
  if (!text || typeof text !== 'string') return '';
  return text.replace(/\[(\d+)\](?!\()/g, '[$1](#source-$1)');
}

function App() {
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [highlightedSource, setHighlightedSource] = useState(null);
  const [clock, setClock] = useState(() => formatClock(new Date()));
  const [history, setHistory] = useState(() => {
    try {
      const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const inputRef = useRef(null);
  const answerRef = useRef(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(formatClock(new Date()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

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

    setQuery(trimmed);
    setSubmittedQuery(trimmed);
    setLoading(true);
    setError(null);
    setCopied(false);
    setHighlightedSource(null);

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
        const next = [trimmed, ...prev.filter((item) => item.toLowerCase() !== trimmed.toLowerCase())].slice(0, 6);
        try {
          localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage quota issues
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

  const handleCopyAnswer = async () => {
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

  const handleCitationJump = (index) => {
    const target = document.getElementById(`source-${index}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedSource(index);
      window.setTimeout(() => setHighlightedSource(null), 1800);
    }
  };

  const clearResults = () => {
    setResults(null);
    setError(null);
    setSubmittedQuery('');
    setQuery('');
    inputRef.current?.focus();
  };

  const hasResultView = Boolean(loading || error || results);

  return (
    <ThemeProvider defaultTheme="dark" storageKey="researchpal-theme">
      <div className="rp-shell">
        <div className="rp-dot-matrix" aria-hidden="true" />
        <div className="rp-dot-vignette" aria-hidden="true" />

        {/* Vertical Side Badge */}
        <div className="rp-edge-badge" aria-hidden="true">
          RESEARCHPLEX
        </div>

        {/* Sticky Top Architectural Bar */}
        <header className="rp-topbar">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-8 h-14 flex items-center justify-between gap-4">
            <a
              href="#search"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="rp-font-mono text-[11px] font-semibold tracking-[0.18em] uppercase text-[var(--rp-ink)] no-underline whitespace-nowrap"
            >
              RESEARCHPLEX
            </a>

            <nav aria-label="Primary" className="hidden md:flex items-center gap-7">
              <a href="#search" className="rp-nav-link is-active">
                01 Search
              </a>
              <a href="#answer" className="rp-nav-link">
                02 Answer
              </a>
              <span className="rp-monogram" aria-hidden="true">
                RP
              </span>
              <a href="#method" className="rp-nav-link">
                03 Method
              </a>
              <a href="#index" className="rp-nav-link">
                04 Index
              </a>
            </nav>

            <div className="flex items-center gap-3">
              {loading && (
                <span className="hidden sm:inline-flex items-center gap-2 rp-font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--rp-ink-muted)]">
                  <span className="inline-block w-1.5 h-1.5 bg-[var(--rp-ink)] rp-pulse-dot" />
                  INDEXING
                </span>
              )}
              <ModeToggle />
            </div>
          </div>
        </header>

        {/* Clean Metadata Strip */}
        <div className="relative z-10 border-b border-[var(--rp-border)] bg-[color-mix(in_srgb,var(--rp-bg)_80%,transparent)]">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-8 py-2.5 grid grid-cols-2 lg:grid-cols-4 gap-4 rp-font-mono text-[10px] tracking-[0.12em] uppercase">
            <div>
              <div className="text-[var(--rp-ink)] font-semibold">RESEARCHPLEX</div>
              <div className="text-[var(--rp-ink-dim)] mt-0.5">AI RESEARCH ENGINE</div>
            </div>
            <div>
              <div className="text-[var(--rp-ink)] font-semibold">WEB INDEX</div>
              <div className="text-[var(--rp-ink-dim)] mt-0.5">LIVE RETRIEVAL</div>
            </div>
            <div className="hidden lg:block">
              <div className="text-[var(--rp-ink)] font-semibold">SYNTHESIS</div>
              <div className="text-[var(--rp-ink-dim)] mt-0.5">WEB · PROSE · CITATIONS</div>
            </div>
            <div className="text-right">
              <div className="text-[var(--rp-ink-dim)]">LOCAL TIME</div>
              <div className="text-[var(--rp-ink)] font-semibold mt-0.5 tabular-nums">{clock}</div>
            </div>
          </div>
        </div>

        <main className="relative z-10">
          {/* COMPACT HERO + SEARCH TERMINAL */}
          <section
            id="search"
            className={`relative border-b border-[var(--rp-border)] overflow-hidden ${
              hasResultView ? '' : 'min-h-[calc(100vh-100px)] flex flex-col justify-between'
            }`}
          >
            {/* Sculptural halftone globe behind right side */}
            <div
              className="pointer-events-none hidden lg:block absolute right-[2%] top-[-4%] w-[520px] h-[520px] opacity-80"
              aria-hidden="true"
            >
              <HalftoneGlobe active={loading} compact />
            </div>

            <div className="max-w-[1380px] w-full mx-auto px-4 sm:px-8 pt-8 sm:pt-10 pb-4 relative z-10">
              <div className="rp-font-mono text-[10px] tracking-[0.18em] uppercase text-[var(--rp-ink-muted)] flex items-center gap-2 mb-4">
                <span className="inline-block w-1.5 h-1.5 bg-[var(--rp-ink)]" />
                <span>[ 00 ] · LIVE CITATIONS</span>
              </div>

              <div className="max-w-3xl">
                {/* Tight 2-Line Display Headline + Sleek Command Bar */}
                <h1 className="rp-font-display uppercase text-[clamp(3.6rem,9vw,6.8rem)] leading-[0.84] tracking-[-0.02em] font-semibold mb-6">
                  <span>SEARCH </span>
                  <span className="rp-text-outline">BEYOND</span>
                </h1>

                <CrosshairBox className="p-2.5 sm:p-3 max-w-2xl">
                  <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
                    <label htmlFor="rp-search-input" className="sr-only">
                      Ask a research question
                    </label>
                    <div className="flex-1 flex items-center border border-[var(--rp-border)] focus-within:border-[var(--rp-ink)] transition-colors px-3">
                      <span className="rp-monogram !w-5 !h-5 !text-[10px] mr-3 shrink-0" aria-hidden="true">
                        RP
                      </span>
                      <input
                        id="rp-search-input"
                        ref={inputRef}
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Ask anything..."
                        disabled={loading}
                        autoFocus
                        className="w-full h-11 bg-transparent outline-none text-[15px] text-[var(--rp-ink)] placeholder:text-[var(--rp-ink-dim)]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading || !query.trim()}
                      className="rp-btn-primary h-11 px-6 shrink-0"
                    >
                      {loading ? (
                        <>
                          <Spinner className="w-4 h-4" />
                          <span>WAIT</span>
                        </>
                      ) : (
                        <>
                          <span>ASK</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  </form>
                </CrosshairBox>

                {/* Quiet single-line prompts */}
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rp-font-mono text-[10px] tracking-[0.1em] uppercase text-[var(--rp-ink-dim)]">
                  <span>INDEX:</span>
                  {SAMPLE_QUERIES.map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      disabled={loading}
                      onClick={() => executeSearch(sample)}
                      className="hover:text-[var(--rp-ink)] transition-colors underline underline-offset-4 decoration-[var(--rp-border)] hover:decoration-[var(--rp-ink)] disabled:opacity-40"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Monumental Wordmark Anchored at Bottom of First Screen */}
            {!hasResultView && (
              <div className="max-w-[1380px] w-full mx-auto px-4 sm:px-8 pt-6 overflow-hidden select-none relative z-10" aria-hidden="true">
                <div className="rp-wordmark text-[var(--rp-ink)]">RESEARCHPLEX</div>
              </div>
            )}
          </section>

          {/* ANSWER & SOURCES SECTION */}
          {hasResultView && (
            <section
              id="answer"
              ref={answerRef}
              className="border-b border-[var(--rp-border)] py-10 sm:py-14 rp-animate-in"
            >
              <div className="max-w-[1380px] mx-auto px-4 sm:px-8">
                <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
                  <div className="rp-font-mono text-[10px] tracking-[0.18em] uppercase text-[var(--rp-ink-muted)] flex items-center gap-2">
                    <span>[ 01 / 02 ]</span>
                    <span>·</span>
                    <span>{loading ? 'SYNTHESIZING' : error ? 'NOTICE' : 'SYNTHESIZED ANSWER'}</span>
                  </div>

                  {results && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" onClick={handleCopyAnswer} className="rp-btn-ghost !py-1.5 !px-3">
                        {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copied ? 'COPIED' : 'COPY'}</span>
                      </button>
                      <button type="button" onClick={clearResults} className="rp-btn-ghost !py-1.5 !px-3">
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>CLEAR</span>
                      </button>
                    </div>
                  )}
                </div>

                {error && (
                  <CrosshairBox
                    className="p-6"
                    style={{
                      backgroundColor: 'var(--rp-error-bg)',
                      borderColor: 'var(--rp-error-border)',
                    }}
                  >
                    <div className="rp-font-mono text-[11px] tracking-[0.14em] uppercase mb-2" style={{ color: 'var(--rp-error-ink)' }}>
                      [ ! ] · UNABLE TO COMPLETE REQUEST
                    </div>
                    <p className="text-[15px]" style={{ color: 'var(--rp-error-ink)' }}>
                      {error}
                    </p>
                  </CrosshairBox>
                )}

                {loading && (
                  <CrosshairBox className="p-6 sm:p-8">
                    <div className="flex items-center gap-3 rp-font-mono text-[11px] tracking-[0.14em] uppercase text-[var(--rp-ink)] mb-4">
                      <Spinner className="w-4 h-4" />
                      <span>RETRIEVING SOURCES &amp; SYNTHESIZING...</span>
                    </div>
                    <div className="space-y-2.5 max-w-3xl">
                      <div className="h-3 bg-[var(--rp-border)] w-11/12 animate-pulse" />
                      <div className="h-3 bg-[var(--rp-border)] w-4/5 animate-pulse" />
                      <div className="h-3 bg-[var(--rp-border)] w-2/3 animate-pulse" />
                    </div>
                  </CrosshairBox>
                )}

                {results && !loading && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    <div className={normalizedSources.length > 0 ? 'lg:col-span-8' : 'lg:col-span-12'}>
                      <CrosshairBox className="p-6 sm:p-8">
                        {submittedQuery && (
                          <div className="pb-4 mb-6 border-b border-[var(--rp-border)] flex flex-wrap items-baseline justify-between gap-2">
                            <h2 className="rp-font-display uppercase text-2xl sm:text-3xl tracking-wide text-[var(--rp-ink)]">
                              {submittedQuery}
                            </h2>
                            <span className="rp-font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--rp-ink-dim)]">
                              [ {String(normalizedSources.length).padStart(2, '0')} SOURCES ]
                            </span>
                          </div>
                        )}

                        <div className="rp-prose">
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            components={{
                              a: ({ href, children }) => {
                                if (href && href.startsWith('#source-')) {
                                  const idx = Number.parseInt(href.replace('#source-', ''), 10);
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => handleCitationJump(idx)}
                                      className="rp-citation-pill"
                                      title={`Jump to source [${idx}]`}
                                    >
                                      [{children}]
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
                        </div>
                      </CrosshairBox>
                    </div>

                    {normalizedSources.length > 0 && (
                      <aside id="sources" className="lg:col-span-4">
                        <CrosshairBox className="p-5 sm:p-6">
                          <div className="flex items-center justify-between pb-3 mb-4 border-b border-[var(--rp-border)] rp-font-mono text-[10px] tracking-[0.16em] uppercase text-[var(--rp-ink-muted)]">
                            <span>SOURCES</span>
                            <span>[ {String(normalizedSources.length).padStart(2, '0')} ]</span>
                          </div>
                          <div className="space-y-2.5">
                            {normalizedSources.map((source, idx) => {
                              const num = idx + 1;
                              const isHighlighted = highlightedSource === num;
                              return (
                                <a
                                  key={`${source.url}-${idx}`}
                                  id={`source-${num}`}
                                  href={source.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={`rp-source-row ${isHighlighted ? 'is-highlighted' : ''}`}
                                >
                                  <div className="min-w-0">
                                    <div className="rp-font-mono text-[10px] tracking-[0.12em] uppercase text-[var(--rp-ink-dim)] mb-1">
                                      [ {String(num).padStart(2, '0')} ] · {getHostname(source.url)}
                                    </div>
                                    <div className="text-[13px] font-medium leading-snug text-[var(--rp-ink)] line-clamp-2">
                                      {source.title || source.url}
                                    </div>
                                  </div>
                                  <ArrowUpRight className="w-4 h-4 shrink-0 text-[var(--rp-ink-muted)]" />
                                </a>
                              );
                            })}
                          </div>
                        </CrosshairBox>
                      </aside>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* METHOD SECTION */}
          <section id="method" className="border-b border-[var(--rp-border)] py-16 sm:py-24">
            <div className="max-w-[1380px] mx-auto px-4 sm:px-8">
              <div className="rp-font-mono text-[10px] tracking-[0.18em] uppercase text-[var(--rp-ink-muted)] mb-5">
                | [ 01 / 02 ] · METHOD
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
                <div className="lg:col-span-7">
                  <h2 className="rp-font-display uppercase text-[clamp(2.8rem,6.5vw,5rem)] leading-[0.88] tracking-[-0.015em] font-semibold mb-7">
                    FROM QUERY TO <span className="rp-text-outline">TRUTH</span>
                  </h2>

                  <p className="rp-font-display text-[clamp(1.35rem,2.3vw,1.85rem)] leading-[1.3] text-[var(--rp-ink)] mb-5 max-w-2xl">
                    Live retrieval before generation. Every answer is grounded in current web
                    documents and anchored directly to its sources.
                  </p>

                  <p className="text-[14px] leading-[1.75] text-[var(--rp-ink-muted)] max-w-2xl mb-8">
                    Each search extracts clean page context, removes duplicate URLs, and maps claims
                    back to numbered references—built for rapid verification without bloated UI.
                  </p>

                  {history.length > 0 && (
                    <div>
                      <div className="rp-font-mono text-[10px] tracking-[0.16em] uppercase text-[var(--rp-ink-dim)] mb-3">
                        RECENT QUERIES
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {history.map((item) => (
                          <button
                            key={item}
                            type="button"
                            onClick={() => {
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                              executeSearch(item);
                            }}
                            className="rp-btn-ghost !py-1.5 !px-3 !text-[10px]"
                          >
                            {item}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5">
                  <CrosshairBox className="p-6 sm:p-7">
                    <div className="rp-font-mono text-[10px] tracking-[0.18em] uppercase text-[var(--rp-ink-dim)] pb-3 border-b border-[var(--rp-border)]">
                      PROFILE
                    </div>

                    <div className="rp-spec-row">
                      <span className="text-[var(--rp-ink-dim)]">RETRIEVAL</span>
                      <span className="text-[var(--rp-ink)]">LIVE WEB</span>
                    </div>
                    <div className="rp-spec-row">
                      <span className="text-[var(--rp-ink-dim)]">GROUNDING</span>
                      <span className="text-[var(--rp-ink)]">SOURCE-FIRST</span>
                    </div>
                    <div className="rp-spec-row">
                      <span className="text-[var(--rp-ink-dim)]">CITATIONS</span>
                      <span className="text-[var(--rp-ink)]">INLINE [1..N]</span>
                    </div>
                    <div className="rp-spec-row">
                      <span className="text-[var(--rp-ink-dim)]">SOURCES</span>
                      <span className="text-[var(--rp-ink)]">TOP 05 DEDUPED</span>
                    </div>
                    <div className="rp-spec-row">
                      <span className="text-[var(--rp-ink-dim)]">FOCUS</span>
                      <span className="text-[var(--rp-ink)]">SPEED · CLARITY</span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 mt-6">
                      <button
                        type="button"
                        onClick={() => {
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                          executeSearch(SAMPLE_QUERIES[0]);
                        }}
                        className="rp-btn-primary w-full"
                      >
                        <span>RUN SAMPLE</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                          window.setTimeout(() => inputRef.current?.focus(), 250);
                        }}
                        className="rp-btn-ghost w-full"
                      >
                        ASK CUSTOM
                      </button>
                    </div>
                  </CrosshairBox>
                </div>
              </div>
            </div>
          </section>

          {/* GLOBAL INDEX & 3D DOTTED GLOBE SECTION */}
          <section id="index" className="border-b border-[var(--rp-border)] py-16 sm:py-24">
            <div className="max-w-[1380px] mx-auto px-4 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-5">
                <div className="rp-font-mono text-[10px] tracking-[0.18em] uppercase text-[var(--rp-ink-muted)] mb-5">
                  [ INDEX ] · GLOBAL · REAL-TIME
                </div>

                <div className="rp-font-display uppercase text-[clamp(3.8rem,8.5vw,6.8rem)] leading-[0.86] font-semibold mb-8">
                  <span>05 </span>
                  <span className="rp-text-outline">SOURCES</span>
                </div>

                <div className="border-t border-[var(--rp-border)] pt-5 grid grid-cols-2 gap-4 rp-font-mono text-[10.5px] tracking-[0.1em] uppercase mb-6">
                  <div>
                    <div className="text-[var(--rp-ink-dim)]">FROM</div>
                    <div className="text-[var(--rp-ink)] font-semibold mt-1">OPEN WEB</div>
                    <div className="text-[var(--rp-ink-dim)] mt-0.5">FRESH EXTRACTION</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[var(--rp-ink-dim)]">TO</div>
                    <div className="text-[var(--rp-ink)] font-semibold mt-1">CITED BRIEF</div>
                    <div className="text-[var(--rp-ink-dim)] mt-0.5">VERIFIED LINKS</div>
                  </div>
                </div>

                <p className="text-[14px] leading-[1.7] text-[var(--rp-ink-muted)] max-w-md">
                  Drag to rotate the index globe. Every search scans live documents and links each
                  statement back to its original page.
                </p>
              </div>

              <div className="lg:col-span-7">
                <div className="relative h-[340px] sm:h-[460px] w-full">
                  <HalftoneGlobe active={loading} />
                </div>
              </div>
            </div>
          </section>
        </main>

        {/* Minimal Architectural Footer */}
        <footer className="relative z-10 py-6">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-8 flex flex-wrap items-center justify-between gap-4">
            <div className="rp-font-mono text-[10px] tracking-[0.16em] uppercase text-[var(--rp-ink-dim)]">
              RESEARCHPLEX · BUILT WITH PRECISION
            </div>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              aria-label="Scroll back to top"
              className="rp-btn-ghost !p-2.5"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </footer>
      </div>
    </ThemeProvider>
  );
}

export default App;
