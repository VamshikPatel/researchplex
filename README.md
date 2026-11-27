# ResearchPlex

Minimal AI search engine pairing live web retrieval with inline-cited synthesis.

## Stack

- **Frontend**: React, Vite, Tailwind CSS
- **Backend**: Node.js (`>=18`), Express
- **Search**: Tavily Search API (`TAVILY_API_KEY`)
- **Synthesis**: Groq Chat Completions (`GROQ_API_KEY`, default `openai/gpt-oss-120b`), optional OpenRouter `:free` fallback (`OPENROUTER_API_KEY`)

## Setup

### 1. Environment

Copy `backend/.env.example` to `backend/.env` and add your keys:

```env
TAVILY_API_KEY=tvly-...
GROQ_API_KEY=gsk_...
GROQ_MODEL=openai/gpt-oss-120b
```

Optional: `TAVILY_SEARCH_DEPTH`, `TAVILY_MAX_RESULTS`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `LLM_PROVIDER`, `CORS_ORIGIN`.

### 2. Run Locally

```bash
# Backend (http://localhost:3001)
cd backend && npm install && npm run dev

# Frontend (http://localhost:5173)
cd frontend && npm install && npm run dev
```

## Vercel

`backend/vercel.json` routes `/(.*)` to `backend/server.js`. Set `TAVILY_API_KEY` and `GROQ_API_KEY` (and optional `GROQ_MODEL` / `CORS_ORIGIN`) in your Vercel backend project settings.
