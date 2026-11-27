# ResearchPlex - AI Research Assistant

> An intelligent research companion powered by **Tavily** (live web search) and **Groq** (fast, cited answer synthesis), with optional **OpenRouter `:free`** fallback.

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-43853D?style=for-the-badge&logo=node.js&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)

## Overview

ResearchPlex fetches live web snippets and URLs via the Tavily Search API and synthesizes concise, inline-cited answers (`[1]`, `[2]`, ...) using Groq's free-tier Chat Completions API—requiring no credit card for local tinkering.

## Features

- **Live Web Search**: Fetches up-to-date snippets and source URLs via Tavily Search API
- **Fast Cited Answers**: Synthesizes concise answers with inline `[1]` citations via Groq (`openai/gpt-oss-120b`)
- **Provider Fallback**: Optional automatic fallback to OpenRouter `:free` models (`openrouter/free`) if Groq hits a rate limit
- **Clean Error Handling**: Clear feedback for missing keys, rate limits, empty results, and timeouts
- **Modern UI**: Responsive React + Vite frontend with light/dark mode

## Tech Stack

### Frontend
- **React 19** + **Vite**
- **Tailwind CSS** + custom styling

### Backend
- **Node.js (>= 18)** + **Express**
- **Tavily Search API** (`TAVILY_API_KEY`)
- **Groq Chat Completions API** (`GROQ_API_KEY`)
- **OpenRouter API** (`OPENROUTER_API_KEY`, optional `:free` fallback)

## Free API Setup (No Credit Card Required)

1. **Tavily** (1,000 free search credits/month): Create a key at [app.tavily.com](https://app.tavily.com)
2. **Groq** (free tier): Create a key at [console.groq.com](https://console.groq.com)
3. *(Optional)* **OpenRouter** (`:free` fallback): Create a key at [openrouter.ai](https://openrouter.ai)

## Local Development

### 1. Configure Backend Environment

Copy `backend/.env.example` to `backend/.env` and add your keys:

```bash
cp backend/.env.example backend/.env
```

Required variables in `backend/.env`:
- `TAVILY_API_KEY`
- `GROQ_API_KEY`

Optional configuration variables:
- `GROQ_MODEL` (default: `openai/gpt-oss-120b`)
- `TAVILY_SEARCH_DEPTH` (default: `basic`)
- `TAVILY_MAX_RESULTS` (default: `5`)
- `OPENROUTER_API_KEY` (optional fallback if Groq is rate-limited or unavailable)
- `OPENROUTER_MODEL` (default: `openrouter/free`)
- `LLM_PROVIDER` (`groq` or `openrouter`, default: `groq`)
- `CORS_ORIGIN` (comma-separated extra allowed origins)

### 2. Run the Backend

```bash
cd backend
npm install
npm run dev
```

The API runs on `http://localhost:3001` (`GET /` health check, `POST /api/search`).

### 3. Run the Frontend

```bash
cd frontend
npm install
npm run dev
```

The frontend runs on `http://localhost:5173` and uses `VITE_API_URL` (defaults to `http://localhost:3001`).

## Vercel Deployment

The Express backend includes `backend/vercel.json` routing `/(.*)` to `backend/server.js`.
In your Vercel project settings for the backend, set:
- `TAVILY_API_KEY`
- `GROQ_API_KEY`
- *(Optional)* `OPENROUTER_API_KEY`, `GROQ_MODEL`, `CORS_ORIGIN`
