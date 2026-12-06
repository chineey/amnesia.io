# amnesia.io — Long-Term Memory for AI Chat & Content Tools

**amnesia.io** is a full-stack AI chat app and memory engine that **actually remembers you across conversations**.

Most AI chatbots forget everything once you close a tab, or they dump all of your personal notes into every prompt—causing weird mistakes (like bringing up your favorite food when you ask for a Python coding post). **amnesia.io** solves this with a **three-tier memory system** and a **two-stage RAG filter** that learns who you are, resolves contradictions when you change your mind, and shares only the *right* context with connected apps like **GenPost**.

---

## ✨ What Was Built

- **Interactive Chat Playground & Live Memory Inspector** (`frontend/`):
  - Built with **React 18 + Vite + Tailwind CSS v4 + shadcn/ui** (`@base-ui/react`).
  - **Two built-in themes** (**Mono** and **Folio**) switchable from the login screen or top header.
  - **Split-screen desktop / tabbed mobile layout** (`100dvh` mobile fit): chat on one side, and a live **Memory Inspector** on the other showing your Core Profile facts, preferences, events, episodic memories, and prompt token budget.
  - **Smart input behavior**: `Enter` sends on desktop (`Shift+Enter` for a new line), while on mobile `Enter` inserts a new line and the send button submits.
  - **Recalled memory highlighting**: Hovering the `recalled N memories` pill on an AI reply highlights the exact memories used in the inspector.
- **Three-Tier Memory Engine** (`backend/`):
  1. **Working Memory (Redis)**: Fast, short-term memory for the active conversation (expires after 30 minutes of inactivity, with automatic in-memory fallback if Redis is unavailable).
  2. **Episodic Memory (PostgreSQL + `pgvector`)**: Vector-searchable history of chat turns, session events, and writing samples using 768-dimensional **Gemini (`gemini-embedding-2`)** embeddings and an HNSW index.
  3. **Core Profile (PostgreSQL JSONB)**: Structured, verified facts, preferences, and events categorized as `voice`, `identity`, or `topic`.
- **Two-Stage RAG Pipeline for External Apps (GenPost)** ([`rag_architecture.md`](file:///c:/Users/HP/Documents/Projects/amnesia.io/rag_architecture.md)):
  - Connects via long-lived `ak_...` API keys (`Connect GenPost` in the header).
  - Separates **how you speak** (`voice_traits`) from **what you know about a topic** (`topic_facts` & `episodic_snippets`), filtering out off-topic personal trivia before generating drafts.
- **Automatic Conflict Resolution & Memory Decay**:
  - Clicking **End Session** runs a background job that mines facts from the chat, resolves contradictions (e.g., if you switched from Python to Go, Python is removed), and clears the short-term Redis cache.
  - An hourly background scheduler decays old, unused episodic memories and deletes expired ones.
- **Headless Evaluation Harness** (`backend/app/evaluator.py`, `run_eval.py`):
  - A 5-session automated test suite (CLI and `POST /api/eval/run` API only; no frontend UI) that verifies recall, contradiction resolution, and memory decay.

---

## 🤖 AI Providers

amnesia.io uses a **hybrid two-provider setup**:
- **[Groq](https://groq.com)** (`qwen/qwen3.8-27b` by default, with automatic model fallback to `openai/gpt-oss-120b` / `llama-3.3-70b-versatile`): Powers streaming chat replies, session-end fact extraction, contradiction resolution, and Stage 2 RAG filtering.
- **[Google Gemini](https://ai.google.dev)**:
  - `gemini-embedding-2`: Generates 768-dimensional asymmetric embeddings (`RETRIEVAL_DOCUMENT` for storage, `RETRIEVAL_QUERY` for search).
  - `gemini-2.5-flash`: Acts as an automatic fallback for chat/extraction if Groq is unconfigured or unavailable.

---

## 🛠️ Setup Instructions

### 1. Prerequisites
- **Python**: Version 3.10 or higher.
- **Node.js**: Version 18 or higher (for building/running the frontend).
- **PostgreSQL** with `pgvector` (e.g., [Neon](https://neon.tech) free tier) — or leave unconfigured to use the automatic in-memory mock mode.
- **Redis** (e.g., [Redis Cloud](https://redis.io/) free tier) — or leave unconfigured to use the automatic in-memory session cache.

### 2. Environment Configuration
Copy `.env.template` to `.env` in the root directory and fill in your values:

```env
# Google Gemini API (embeddings + chat fallback)
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash

# Groq API (primary chat, extraction, contradiction resolution & RAG reranker)
GROQ_API_KEY=your_groq_api_key_here
GROQ_MODEL=qwen/qwen3.8-27b

# Databases (Neon PostgreSQL + Redis)
DATABASE_URL=postgresql+asyncpg://[user]:[password]@[hostname]/neondb?sslmode=require
DATABASE_URL_SYNC=postgresql://[user]:[password]@[hostname]/neondb?sslmode=require
REDIS_URL=redis://localhost:6379/0

# Optional RAG Tuning
RAG_MAX_COSINE_DISTANCE=0.48
RAG_CHAT_MAX_COSINE_DISTANCE=0.52
RAG_PROFILE_MIN_SIMILARITY=0.54
RAG_RERANK_ENABLED=true

# App Config & Security
JWT_SECRET=your_jwt_secret_here
PORT=8000
HOST=127.0.0.1
```

### 3. Install Dependencies
```bash
# Backend
pip install -r backend/requirements.txt

# Frontend
cd frontend
npm install
cd ..
```

---

## 🚀 Running Locally

1. **Start the FastAPI Backend** (from the root directory):
   ```bash
   python -m uvicorn backend.app.main:app --reload --port 8000
   ```
   Interactive API docs: `http://127.0.0.1:8000/docs`

2. **Start the Vite Frontend** (in a second terminal):
   ```bash
   cd frontend
   npm run dev
   ```
   Open `http://localhost:5173/` in your browser.

3. **Sign Up & Start Chatting**:
   - Create an account (email + 8+ character password). On signup, you'll receive a one-time `ak_...` API key for GenPost (you can also regenerate one anytime from **Connect GenPost** in the header).
   - Chat in the **Playground**, inspect live memories in the **Memory Inspector**, and click **End Session** when finished to consolidate what the AI learned into your Core Profile.

---

## 🧪 Running the Evaluation Harness (CLI / API Only)

The evaluation harness has **no frontend UI**; run it from the command line in the root directory:
```bash
python run_eval.py
```
It creates a temporary synthetic user, runs 5 simulated sessions (baseline, recall, contradiction, 20-day decay, and summary), and prints a `0–10` personalization score.

---

## 📚 Further Reading

- [**How It Works**](file:///c:/Users/HP/Documents/Projects/amnesia.io/how_it_works.md) — Plain-English + developer walkthrough of the three-tier memory lifecycle.
- [**RAG Architecture**](file:///c:/Users/HP/Documents/Projects/amnesia.io/rag_architecture.md) — How Amnesia filters and reranks context for GenPost so unrelated facts never leak into posts.
- [**FAQ**](file:///c:/Users/HP/Documents/Projects/amnesia.io/FAQ.md) — Answers on Render deployment, security, token limits, and database free-tier resilience.

---

## 📂 Key Source Files

- **Backend**
  - [`backend/app/main.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/backend/app/main.py): FastAPI endpoints, SSE chat streaming, and static frontend serving.
  - [`backend/app/memory_service.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/backend/app/memory_service.py): Context retrieval, 800-token budget packing, and the two-stage RAG filter/reranker.
  - [`backend/app/background_workers.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/backend/app/background_workers.py): Path A (turn embedding) and Path B (session extraction + contradiction resolution + self-healing JSON parsing).
  - [`backend/app/gemini_client.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/backend/app/gemini_client.py): Groq chat client with model fallback, Gemini `v1beta` chat fallback, and Gemini embeddings.
  - [`backend/app/integration_routes.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/backend/app/integration_routes.py): External API routes (`GET /api/context`, `POST /api/memory/ingest`, `POST /api/profile/facts`).
  - [`backend/app/auth.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/backend/app/auth.py) & [`backend/app/auth_routes.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/backend/app/auth_routes.py): JWT authentication and SHA-256 hashed `ak_...` API keys.
  - [`backend/app/database.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/backend/app/database.py) & [`backend/app/redis_client.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/backend/app/redis_client.py): Neon Postgres + Redis connections with automatic in-memory mock fallbacks.
  - [`backend/app/scheduler.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/backend/app/scheduler.py): Hourly background job for memory decay and TTL cleanup.
  - [`backend/app/evaluator.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/backend/app/evaluator.py): Headless 5-session evaluation pipeline (no UI).
- **Frontend**
  - [`frontend/src/App.jsx`](file:///c:/Users/HP/Documents/Projects/amnesia.io/frontend/src/App.jsx): Main app shell, theme state (`mono` / `folio`), and responsive desktop/mobile layout.
  - [`frontend/src/components/auth/AuthGate.jsx`](file:///c:/Users/HP/Documents/Projects/amnesia.io/frontend/src/components/auth/AuthGate.jsx): Split-screen login/signup page and one-time API key reveal.
  - [`frontend/src/components/layout/AppHeader.jsx`](file:///c:/Users/HP/Documents/Projects/amnesia.io/frontend/src/components/layout/AppHeader.jsx) & [`DesignSwitcher.jsx`](file:///c:/Users/HP/Documents/Projects/amnesia.io/frontend/src/components/layout/DesignSwitcher.jsx): Sticky header, Connect GenPost modal, End Session, Purge Memory, and theme switcher.
  - [`frontend/src/components/chat/ChatPanel.jsx`](file:///c:/Users/HP/Documents/Projects/amnesia.io/frontend/src/components/chat/ChatPanel.jsx): Streaming chat thread, onboarding `WelcomeMessage`, recalled-memory pills, and auto-resizing composer.
  - [`frontend/src/components/inspector/MemoryInspector.jsx`](file:///c:/Users/HP/Documents/Projects/amnesia.io/frontend/src/components/inspector/MemoryInspector.jsx): Searchable, filterable view of Core Profile items, episodic memories, and token usage.
