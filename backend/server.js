const path = require('path')
const express = require('express')
const cors = require('cors')

require('dotenv').config({ path: path.join(__dirname, '.env') })

const app = express()
const PORT = process.env.PORT || 3001

const TAVILY_API_URL = 'https://api.tavily.com/search'
const TAVILY_SEARCH_DEPTH = process.env.TAVILY_SEARCH_DEPTH || 'basic'
const TAVILY_MAX_RESULTS = Math.min(
  Math.max(Number.parseInt(process.env.TAVILY_MAX_RESULTS || '5', 10) || 5, 1),
  10
)
const REQUEST_TIMEOUT_MS = Number.parseInt(process.env.REQUEST_TIMEOUT_MS || '20000', 10) || 20000
const MAX_SNIPPET_CHARS = 1500
const MAX_QUERY_CHARS = 1000

function redactSecrets(text) {
  if (!text || typeof text !== 'string') return ''
  return text
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/\b(?:tvly|gsk|sk-or-v1|pplx)-[A-Za-z0-9_-]+/g, '[REDACTED]')
    .slice(0, 500)
}

const SYSTEM_PROMPT = [
  'You are ResearchPlex, a concise and accurate research assistant.',
  'Answer the user question using only the numbered web search sources provided.',
  'Cite facts inline with bracketed numbers like [1] or [1][2] matching those sources.',
  'Never invent URLs, facts, or citation numbers not present in the sources.',
  'If the sources do not fully answer the question, state clearly what is missing.',
  'Write in clear plain prose without markdown headings or heavy formatting.'
].join(' ')

const LLM_PROVIDERS = {
  groq: {
    name: 'Groq',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    apiKeyEnv: 'GROQ_API_KEY',
    modelEnv: 'GROQ_MODEL',
    defaultModel: 'openai/gpt-oss-120b'
  },
  openrouter: {
    name: 'OpenRouter',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    apiKeyEnv: 'OPENROUTER_API_KEY',
    modelEnv: 'OPENROUTER_MODEL',
    defaultModel: 'openrouter/free',
    extraHeaders: () => ({
      'HTTP-Referer': process.env.OPENROUTER_SITE_URL || 'http://localhost:5173',
      'X-Title': 'ResearchPlex'
    })
  }
}

const DEFAULT_CORS_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:3000',
  'https://researchpal.vercel.app',
  'https://researchplex.vercel.app'
]

const extraOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

const corsOptions = {
  origin: [...new Set([...DEFAULT_CORS_ORIGINS, ...extraOrigins])],
  credentials: true,
  optionsSuccessStatus: 200,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}

app.use(cors(corsOptions))
app.options('*', cors(corsOptions))
app.use(express.json())

class UpstreamApiError extends Error {
  constructor(message, statusCode = 502, retryable = false) {
    super(message)
    this.name = 'UpstreamApiError'
    this.statusCode = statusCode
    this.retryable = retryable
  }
}

function getMissingConfigMessage() {
  if (!process.env.TAVILY_API_KEY) {
    return 'Search service not configured: missing TAVILY_API_KEY.'
  }
  if (!process.env.GROQ_API_KEY && !process.env.OPENROUTER_API_KEY) {
    return 'AI service not configured: set GROQ_API_KEY (or OPENROUTER_API_KEY for fallback).'
  }
  return null
}

function normalizeTavilyResults(rawResults) {
  if (!Array.isArray(rawResults)) return []

  const seenUrls = new Set()
  const normalized = []

  for (const item of rawResults) {
    const url = typeof item?.url === 'string' ? item.url.trim() : ''
    if (!url || seenUrls.has(url)) continue
    seenUrls.add(url)

    const title = typeof item?.title === 'string' && item.title.trim()
      ? item.title.trim()
      : url
    const rawSnippet = typeof item?.content === 'string' ? item.content.trim() : ''
    const snippet = rawSnippet.slice(0, MAX_SNIPPET_CHARS)

    normalized.push({ title, url, snippet })
  }

  return normalized
}

async function searchTavily(query) {
  const apiKey = process.env.TAVILY_API_KEY
  if (!apiKey) {
    throw new UpstreamApiError('Search service not configured: missing TAVILY_API_KEY.', 500)
  }

  let response
  try {
    response = await fetch(TAVILY_API_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        query,
        search_depth: TAVILY_SEARCH_DEPTH,
        max_results: TAVILY_MAX_RESULTS,
        include_answer: false,
        include_raw_content: false
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    })
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      throw new UpstreamApiError('Web search timed out. Please try again.', 504, true)
    }
    throw new UpstreamApiError('Could not reach web search service. Please try again.', 502, true)
  }

  if (!response.ok) {
    const errorText = await response.text().catch(() => '')
    console.error(`Tavily API error (${response.status}):`, redactSecrets(errorText))

    if (response.status === 401 || response.status === 403) {
      throw new UpstreamApiError('Tavily API key is invalid or unauthorized.', 502)
    }
    if (response.status === 429) {
      throw new UpstreamApiError('Search rate limit or monthly quota reached. Please try again later.', 429, true)
    }
    throw new UpstreamApiError(`Web search failed (HTTP ${response.status}).`, 502, response.status >= 500)
  }

  const data = await response.json()
  return normalizeTavilyResults(data?.results)
}

function buildSourceContext(sources) {
  return sources
    .map((source, index) => {
      const snippetText = source.snippet || 'No snippet available.'
      return `[${index + 1}] Title: ${source.title}\nURL: ${source.url}\nSnippet: ${snippetText}`
    })
    .join('\n\n')
}

async function callChatProvider(providerKey, query, sources) {
  const config = LLM_PROVIDERS[providerKey]
  const apiKey = config ? process.env[config.apiKeyEnv] : null
  if (!config || !apiKey) {
    throw new UpstreamApiError(`${config?.name || providerKey} API key is not configured.`, 500)
  }

  const model = process.env[config.modelEnv] || config.defaultModel
  const extraHeaders = typeof config.extraHeaders === 'function' ? config.extraHeaders() : {}

  let response
  try {
    response = await fetch(config.endpoint, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...extraHeaders
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 1024,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: `Question: ${query}\n\nWeb Search Sources:\n${buildSourceContext(sources)}`
          }
        ]
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    })
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      throw new UpstreamApiError(`${config.name} request timed out. Please try again.`, 504, true)
    }
    throw new UpstreamApiError(`Could not reach ${config.name} API. Please try again.`, 502, true)
  }

  if (!response.ok) {
    const errorText = await response.text().catch(() => '')
    console.error(`${config.name} API error (${response.status}):`, redactSecrets(errorText))

    if (response.status === 401 || response.status === 403) {
      throw new UpstreamApiError(`${config.name} API key is invalid or unauthorized.`, 502)
    }
    if (response.status === 429) {
      throw new UpstreamApiError(`${config.name} rate limit reached. Please wait a moment and try again.`, 429, true)
    }
    if (response.status === 404) {
      throw new UpstreamApiError(`${config.name} model "${model}" is unavailable (HTTP 404).`, 502, true)
    }
    throw new UpstreamApiError(`${config.name} failed to generate an answer (HTTP ${response.status}).`, 502, response.status >= 500)
  }

  const data = await response.json()
  const content = data?.choices?.[0]?.message?.content?.trim()
  if (!content) {
    throw new UpstreamApiError(`${config.name} returned an empty response.`, 502, true)
  }

  return { content, provider: providerKey, model }
}

function getProviderOrder() {
  const preferred = (process.env.LLM_PROVIDER || 'groq').toLowerCase()
  const candidates = preferred === 'openrouter'
    ? ['openrouter', 'groq']
    : ['groq', 'openrouter']

  return candidates.filter((key) => Boolean(process.env[LLM_PROVIDERS[key].apiKeyEnv]))
}

async function generateCitedAnswer(query, sources) {
  const providers = getProviderOrder()
  if (providers.length === 0) {
    throw new UpstreamApiError(
      'AI service not configured: set GROQ_API_KEY (or OPENROUTER_API_KEY for fallback).',
      500
    )
  }

  let lastError = null
  for (let i = 0; i < providers.length; i++) {
    const providerKey = providers[i]
    try {
      return await callChatProvider(providerKey, query, sources)
    } catch (error) {
      lastError = error
      const hasFallback = i < providers.length - 1
      if (hasFallback && error.retryable) {
        console.warn(`${providerKey} failed (${error.message}); falling back to ${providers[i + 1]}...`)
        continue
      }
      throw error
    }
  }

  throw lastError
}

app.post('/api/search', async (req, res) => {
  try {
    const rawQuery = req.body?.query
    const query = typeof rawQuery === 'string' ? rawQuery.trim() : ''

    if (!query) {
      return res.status(400).json({
        error: 'Please enter a search query.',
        content: 'Please enter a search query.',
        sources: []
      })
    }

    if (query.length > MAX_QUERY_CHARS) {
      return res.status(400).json({
        error: `Query is too long (max ${MAX_QUERY_CHARS} characters).`,
        content: `Query is too long (max ${MAX_QUERY_CHARS} characters).`,
        sources: []
      })
    }

    const configError = getMissingConfigMessage()
    if (configError) {
      return res.status(500).json({
        error: configError,
        content: configError,
        sources: []
      })
    }

    const searchResults = await searchTavily(query)
    if (searchResults.length === 0) {
      return res.json({
        content: 'No relevant web results were found for your query. Try rephrasing or using broader keywords.',
        sources: [],
        sourceDetails: []
      })
    }

    const { content, provider, model } = await generateCitedAnswer(query, searchResults)

    return res.json({
      content,
      sources: searchResults.map((item) => item.url),
      sourceDetails: searchResults.map(({ title, url }) => ({ title, url })),
      provider,
      model
    })
  } catch (error) {
    console.error('Search endpoint error:', error.message)
    const statusCode = error instanceof UpstreamApiError ? error.statusCode : 500
    const message = error instanceof UpstreamApiError
      ? error.message
      : 'Sorry, something went wrong. Please try again.'

    return res.status(statusCode).json({
      error: message,
      content: message,
      sources: []
    })
  }
})

// Health check endpoint
app.get('/', (req, res) => {
  res.json({
    message: 'ResearchPlex API is running!',
    providers: {
      search: process.env.TAVILY_API_KEY ? 'tavily:configured' : 'tavily:missing',
      llm: getProviderOrder()
    }
  })
})

// For local development
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`)
    console.log('TAVILY_API_KEY:', process.env.TAVILY_API_KEY ? 'LOADED' : 'MISSING')
    console.log('GROQ_API_KEY:', process.env.GROQ_API_KEY ? 'LOADED' : 'MISSING')
    console.log('OPENROUTER_API_KEY:', process.env.OPENROUTER_API_KEY ? 'LOADED' : 'NOT SET (optional fallback)')
  })
}

// Export for Vercel
module.exports = app
