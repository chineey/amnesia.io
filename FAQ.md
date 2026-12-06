# amnesia.io — FAQ: Usage, Deployment & Memory Architecture

This guide answers common questions about using **amnesia.io**, connecting it to **GenPost**, deploying it on free-tier hosting, and how its memory and RAG filters work.

---

## 💻 1. Using the App & UI

### How do I use the Chat Playground and Memory Inspector?
1. **Sign up or log in** using your email and password (8+ characters).
2. **Chat naturally** in the **Playground** about yourself, your work, or how you like to write.
   - On **desktop**, press `Enter` to send (`Shift+Enter` for a new line).
   - On **mobile**, `Enter` adds a new line so you can type multi-line messages easily, and the send button submits.
3. **Watch the Memory Inspector** (on the right side on desktop, or via the **Inspector** tab on mobile) to search and filter your stored `fact`, `preference`, `event`, and `episode` memories, plus see your prompt's token budget.
4. **Hover over `recalled N memories`** beneath an AI reply to highlight the exact memories used for that response.
5. **Click End Session** (power icon in the header) when you're done to extract key facts, resolve contradictions, and save them into your Core Profile.

### What themes are available?
You can switch between two color themes using the palette button in the top-right corner:
- **Mono**: Clean white and charcoal with a crisp red accent (default).
- **Folio**: Warm parchment, oxblood, and cobalt with editorial serif headings.

---

## 🚀 2. Deployment & Keep-Alive

### How does the Render deployment work?
The project is configured in [`render.yaml`](file:///c:/Users/HP/Documents/Projects/amnesia.io/render.yaml) for **Unified (Single-Service) Deployment**:
- **One Web Service**: During the build step, Render builds the React frontend (`cd frontend && npm install && npm run build`) and installs the Python backend (`pip install -r backend/requirements.txt`). FastAPI then serves both `/api/*` and the compiled frontend at `/`.
- **No CORS Hassles**: Because the frontend and backend share the same domain and port, there are no cross-origin headaches.

### How do I deploy on Render's Free tier?
1. Create a manual **Web Service** in the Render Dashboard and connect your GitHub repository.
2. Set:
   - **Language**: `Python`
   - **Build Command**: `cd frontend && npm install && npm run build && cd .. && pip install -r backend/requirements.txt`
   - **Start Command**: `python -m uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT`
   - **Instance Type**: `Free`
3. Add your environment variables (`GEMINI_API_KEY`, `GROQ_API_KEY`, `GROQ_MODEL=qwen/qwen3.8-27b`, `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`).

### How do I prevent the Render Free service from sleeping?
Render's Free tier sleeps after 15 minutes of inactivity. Use a free cron pinger (like [cron-job.org](https://cron-job.org/) or [UptimeRobot](https://uptimerobot.com/)) to send a `GET` request every 10 minutes to:
```http
https://your-app-name.onrender.com/api/health
```

---

## 🔒 3. Privacy, User Isolation & GenPost Connection

### If someone else visits my deployed link, will they see my memories?
**No.** Every user must sign up or log in. The backend issues a signed JWT token (stored in your browser's `localStorage` under `amnesia_token`—under 300 bytes), and every database query is strictly filtered by your `user_id`. Active chat threads are also isolated in Redis by `session_id`.

### How do I connect GenPost (or another external app) to my memory?
1. Click **Connect GenPost** (plug icon) in the header (or copy the key shown once when you sign up).
2. Click **Generate new key** to get your `ak_...` API key.
3. Paste that key into GenPost's **Settings → Connect Amnesia**.

### Are API keys stored safely?
**Yes.** Amnesia never stores your raw API key—only its SHA-256 hash (`api_key_hash`) and the last 4 characters (`api_key_prefix`) for display.

---

## 🧠 4. Token Budgets, Vector Search & Noise Filtering

### Why is there an 800-token cap in chat?
To keep responses fast and affordable, FastAPI packs each chat prompt within an **800-token** ceiling:
- **Core Profile** is always included first.
- **Working Memory (Redis)** reserves up to **150 tokens** of your current conversation.
- **Episodic Memories** fill the remaining space in order of relevance until the cap is reached.

### How does Amnesia stop irrelevant memories (like favorite food) from leaking into GenPost tech posts?
External calls to `GET /api/context` go through a **Two-Stage RAG Pipeline** ([`rag_architecture.md`](file:///c:/Users/HP/Documents/Projects/amnesia.io/rag_architecture.md)):
1. **Cosine Distance Cutoff**: `pgvector` drops weak matches (`distance > 0.48`) instead of padding results with unrelated memories, and strips out old AI assistant replies.
2. **Voice vs. Topic Separation**: A fast reranker separates always-on `voice_traits` (how you write) from `topic_facts` and `episodic_snippets` (facts relevant to the requested topic), discarding unrelated personal trivia.

### Do old memories ever get deleted?
An hourly background job reduces the confidence of episodic memories that haven't been accessed in 14 days by `0.05`, and deletes them if confidence drops below `0.1` (or if a `ttl` expires). Your **Core Profile** is never deleted by this decay job.

---

## 🧪 5. Evaluation Harness

### How do I run the 5-session evaluation harness?
The evaluation harness ([`evaluator.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/backend/app/evaluator.py)) has **no frontend UI**—it runs as a backend CLI/API test tool. Run it from the project root with:
```bash
python run_eval.py
```
It creates a temporary synthetic user (`Alex`), runs 5 simulated sessions (baseline, recall, Python-to-Go contradiction resolution, 20-day decay, and summary), and prints an accuracy score out of `10`.
