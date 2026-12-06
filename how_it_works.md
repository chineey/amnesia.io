# How It Works: Amnesia.io Memory System

## The Short Version (In Plain English)

Imagine talking to an assistant that keeps **three notebooks**:
1. **A sticky note on its desk** (**Working Memory — Redis**): Tracks what you're talking about *right now* in this chat. When you end the session (or walk away for 30 minutes), the sticky note is cleared.
2. **A searchable diary** (**Episodic Memory — PostgreSQL + `pgvector`**): Saves individual messages and past events so the assistant can search for relevant moments later by *meaning*, not just exact keywords. Old diary entries that you never revisit slowly fade away.
3. **A permanent profile card** (**Core Profile — PostgreSQL JSONB**): Holds verified, long-term facts about you (your name, job, writing style, and current preferences). If you tell the assistant you switched from Python to Go, it updates the card so old contradictions don't stick around.

Under the hood, **Groq** (`qwen/qwen3.8-27b`, with automatic fallback to `openai/gpt-oss-120b` or Google **Gemini** `gemini-2.5-flash`) handles text generation and memory extraction, while **Gemini** (`gemini-embedding-2`) converts text into 768-dimensional vectors for semantic search.

---

## 🏗️ 1. Three-Tier Memory Architecture

```mermaid
graph TD
    User([User]) -->|1. Send Message| FastAPI[FastAPI App]

    subgraph Context assembly (per turn)
        FastAPI -->|2. Fetch| Profile[Core Profile: SQL JSONB]
        FastAPI -->|3. Fetch| Working[Working Memory: Redis]
        FastAPI -->|4. Embed query| GeminiEmbed[Gemini: gemini-embedding-2]
        GeminiEmbed -->|5. Query pgvector| Episodic[Episodic Memory: pgvector + HNSW index]
        Profile --> Prompt[Assemble System Prompt]
        Working --> Prompt
        Episodic --> Prompt
    end

    Prompt -->|6. Chat request| Groq[Groq: qwen/qwen3.8-27b]
    Groq -->|7. Stream response| User
```

### **A. Core Profile (PostgreSQL JSONB)**
- **Purpose**: Permanent, structured facts, preferences, and events about the user.
- **Categories**: Each item is tagged as `identity` (e.g., name, role), `voice` (tone, slang, writing style), or `topic` (specific interests or tools).
- **Lookup**: Always included first in the chat system prompt. Never automatically deleted by the decay job.

### **B. Episodic Memory (PostgreSQL `pgvector`)**
- **Purpose**: Stores past chat turns (`chat_turn`), extracted session events (`event`), and external writing samples (`post_sample`).
- **Lookup**: Embeds the user's message with `gemini-embedding-2` (`RETRIEVAL_QUERY`) and searches the HNSW-indexed `embedding` column using cosine distance, filtering out weak matches above `RAG_CHAT_MAX_COSINE_DISTANCE` (`0.52`).
- **Longevity**: Automatically decays and prunes unused rows over time via an hourly background job.

### **C. Working Memory (Redis)**
- **Purpose**: Short-term history for the active chat session.
- **Longevity**: Expires automatically 30 minutes after the last message (or immediately when you click **End Session**).

---

## ⏱️ 2. Retrieval & Context Assembly Loop

To keep replies fast and avoid bloated prompts, every chat turn has a strict **800-token budget**:

1. **Core Profile**: Injected first so verified facts always take priority.
2. **Working Memory**: Recent turns from Redis (up to a **150-token** reserve).
3. **Episodic Memories**: Semantically similar past snippets that pass the cosine distance cutoff are packed in until the remaining budget runs out.

*Implementation: [`memory_service.py:retrieve_context`](file:///c:/Users/HP/Documents/Projects/amnesia.io/backend/app/memory_service.py#L158-L296)*

---

## 🔄 3. What Happens When You Chat & End a Session

### **Action A: Sending a Message**

```mermaid
sequenceDiagram
    autonumber
    actor User as Chat UI
    participant API as FastAPI Backend
    participant DB as PostgreSQL (pgvector)
    participant Redis as Redis Cache
    participant Gemini as Gemini (embeddings)
    participant Groq as Groq (chat)

    User->>API: POST /api/chat {session_id, message} (Bearer JWT)
    API->>API: Verify JWT -> user_id
    API->>Gemini: Embed message (RETRIEVAL_QUERY)
    API->>DB: Load Core Profile & matching Episodic Memories (cosine distance <= 0.52)
    API->>Redis: Load active session turns
    API->>API: Pack prompt within 800-token budget
    API->>User: Stream SSE metadata (updates Memory Inspector)
    API->>Groq: Stream chat completion
    Groq-->>API: Token chunks
    API-->>User: Stream SSE token events
    API->>Redis: Append user + assistant turns in one pipelined call
    API->>API: Queue Background Task (Path A)
    Note over API,DB: Path A embeds turn (RETRIEVAL_DOCUMENT) & saves to episodic_memories
```

### **Action B: Clicking "End Session"**

```mermaid
sequenceDiagram
    autonumber
    actor User as Chat UI
    participant API as FastAPI Backend
    participant Redis as Redis Cache
    participant Groq as Groq (LLM)
    participant Gemini as Gemini (embeddings)
    participant DB as PostgreSQL (pgvector)

    User->>API: POST /api/session/end {session_id} (Bearer JWT)
    API-->>User: HTTP 200 {"status": "triggered"}
    API->>API: Queue Background Task (Path B)
    API->>Redis: Fetch full session transcript
    API->>Groq: Extract facts, preferences & events (with category tags)
    Groq-->>API: Return JSON (repaired by safe_parse_json if truncated)
    API->>DB: Load existing Core Profile
    API->>Groq: Resolve contradictions & merge duplicates
    Groq-->>API: Return consolidated Core Profile JSON
    API->>Gemini: Embed any new events concurrently (asyncio.gather)
    API->>DB: Overwrite Core Profile & insert event rows in one transaction
    API->>Redis: Delete session history key
```

---

## 🛠️ 4. Background Memory Workers (Path A & Path B)

Running heavy LLM extraction on every message would make chatting feel slow. Amnesia splits memory writing into two background paths ([`background_workers.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/backend/app/background_workers.py)):

- **Path A (Per Turn)**: Immediately after a reply finishes streaming, embeds `"User: ...\nAssistant: ..."` (`memory_type="chat_turn"`) and saves it to `episodic_memories`.
- **Path B (Session End)**: Reads the full Redis transcript, extracts categorized `facts`, `preferences`, and `events` (`max_tokens=4000` with `safe_parse_json` truncation recovery), resolves conflicts against the existing Core Profile, embeds new events concurrently, saves everything in a single DB transaction, and clears Redis.

---

## 🧹 5. Pruning & Forgetting Layer

An hourly APScheduler job ([`scheduler.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/backend/app/scheduler.py)) keeps the database clean:
- Deletes rows whose `ttl` has expired.
- Reduces `confidence` by `0.05` on episodic memories not accessed in the last 14 days.
- Permanently deletes episodic memories whose `confidence` drops below `0.1`.
- *The Core Profile is never touched by this decay job.*

---

## 🔌 6. Free-Tier Connection Resilience

Designed to run reliably on free-tier Neon Postgres and Redis Cloud:
- **Neon Postgres** ([`database.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/backend/app/database.py)): Uses `pool_pre_ping=True`, `pool_recycle=280`, and `statement_cache_size=0` for PgBouncer compatibility.
- **Redis** ([`redis_client.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/backend/app/redis_client.py)): Pipelines turn writes and caps `max_connections=10`.
- **Automatic Mock Fallback**: If Postgres or Redis is unreachable, Amnesia switches to in-memory stores so the app stays usable.

---

## 🧪 7. Headless Evaluation Harness

[`evaluator.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/backend/app/evaluator.py) (run via `python run_eval.py` or `POST /api/eval/run`) tests the memory pipeline across 5 simulated sessions using a disposable synthetic user (`Alex`)—checking baseline recall, preference updates, Python-to-Go contradiction resolution, 20-day decay, and an LLM-as-a-judge score out of 10. *This harness has no frontend UI.*

---

## 🔐 8. Auth, Multi-Tenant Isolation & GenPost API

- **User Auth** ([`auth.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/backend/app/auth.py)): Passwords are `bcrypt`-hashed, sessions use HS256 JWTs, and every database query is scoped to `user_id`.
- **External Integrations** ([`integration_routes.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/backend/app/integration_routes.py)): Long-lived `ak_...` API keys (stored as SHA-256 hashes) let **GenPost** call:
  - `GET /api/context`: Runs the Two-Stage RAG pipeline to return `voice_traits`, `topic_facts`, and `episodic_snippets`.
  - `POST /api/memory/ingest`: Saves approved posts (`memory_type="post_sample"`).
  - `POST /api/profile/facts`: Merges onboarding facts/voice notes directly into the Core Profile.
