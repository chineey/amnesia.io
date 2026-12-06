# Amnesia.io DB Bridge

The **Amnesia.io DB Bridge** is a lightweight, zero-dependency integration helper designed to connect any third-party software application's database (SQLite, PostgreSQL, MySQL) to Amnesia.io. 

This bridge enables a plug-and-play personalization ecosystem where third-party software can:
1. **Sync memory data asynchronously** from their own tables (e.g., posts, blogs, notes, messages) into Amnesia.
2. **Fetch and cache user context locally** (Core Profile facts, preferences, events) in their own database, allowing the software to read user-specific tailoring rules using standard SQL queries without making external HTTP requests.

---

## 🏗️ Architecture

```
┌─────────────────────────────────┐
│     Target Software Database    │
│                                 │
│  ┌─────────┐       ┌─────────┐  │
│  │  Posts  │       │  Notes  │  │
│  └────┬────┘       └────┬────┘  │
│       │                 │       │
│       ▼                 ▼       │
│  ┌───────────────────────────┐  │
│  │   Amnesia Sync Metadata   │  │
│  └─────────────┬─────────────┘  │
│                │                │
│                ▼                │
│       [ amnesia_db_bridge ]     │        HTTP Request
│                │ ───────────────────────────────┐
│                │                                │
│  ┌─────────────▼─────────────┐                  ▼
│  │   Amnesia Context Cache   │ ◄─────── [ Amnesia.io Service ]
│  └───────────────────────────┘            (FastAPI + LLM)
└─────────────────────────────────┘
```

---

## 🚀 Setup & Installation

### 1. Install Dependencies
Ensure you have Python 3 and the required libraries installed:
```bash
pip install requests sqlalchemy psycopg2-binary
```
*(Note: If you are only using SQLite, you do not need `psycopg2-binary`).*

### 2. Configure the Bridge
Copy the template configuration file:
```bash
cp scripts/bridge/bridge_config.json.template scripts/bridge/bridge_config.json
```

Open `bridge_config.json` and configure the settings:
```json
{
  "amnesia_api_url": "http://localhost:8000",
  "amnesia_api_key": "ak_abc123...",
  "target_db_uri": "sqlite:///c:/path/to/your/software.db",
  "sync_interval_seconds": 60,
  "writeback_interval_seconds": 300,
  "tables_to_sync": [
    {
      "table_name": "posts",
      "id_column": "id",
      "content_column": "content",
      "timestamp_column": "created_at",
      "confidence": 1.0
    }
  ]
}
```

#### Configuration Options:
- **`amnesia_api_url`**: The URL of your running Amnesia backend instance.
- **`amnesia_api_key`**: Your raw API key obtained from your Amnesia account page.
- **`target_db_uri`**: The SQLAlchemy connection string for the database of the software you want to integrate. Examples:
  - SQLite: `sqlite:///C:/path/to/app.db`
  - PostgreSQL: `postgresql://user:password@localhost:5432/dbname`
  - MySQL: `mysql+pymysql://user:password@localhost:3306/dbname`
- **`sync_interval_seconds`**: How often the daemon polls the target database for new records to sync.
- **`writeback_interval_seconds`**: How often the daemon fetches the user's latest profile context from Amnesia and updates the local cache.
- **`tables_to_sync`**: Array of table configurations to sync:
  - `table_name`: The table in the target database.
  - `id_column`: The primary key column of the table (must be sequential/comparable, e.g., numeric ID).
  - `content_column`: The column containing the text you want to sync into Amnesia's episodic memory (e.g. body text, note body, post content).
  - `timestamp_column`: (Optional) The timestamp column used for sorting or fallback filtering.
  - `confidence`: (Optional) The confidence level to assign to memories ingested from this source (defaults to `1.0`).

---

## 🏃 Running the Bridge

### Test Connections
Verify that the bridge can connect to both your target database and the Amnesia API:
```bash
python scripts/bridge/amnesia_db_bridge.py --config scripts/bridge/bridge_config.json --test-connection
```

### Run One-Time Sync
Sync any unsynced records and write back the profile context immediately, then exit:
```bash
python scripts/bridge/amnesia_db_bridge.py --config scripts/bridge/bridge_config.json --sync-now
```

### Run in Daemon Mode
Start a continuous background loop that watches the database and keeps the cache warm:
```bash
python scripts/bridge/amnesia_db_bridge.py --config scripts/bridge/bridge_config.json --daemon
```

*Note: For production, you can run this command using tools like `pm2`, systemd services, or simple background processes (`nohup ... &`).*

---

## ☁️ Serverless & Vercel Deployment (Cron Mode)

If your target application is hosted on serverless platforms like Vercel, you cannot run a persistent background Python daemon. Instead, you can run a scheduled serverless cron job route using the provided templates:

### Option A: Next.js / Node.js
Copy [`vercel_cron_route.js`](file:///c:/Users/HP/Documents/Projects/amnesia.io/scripts/bridge/vercel_cron_route.js) into your project as an API Route (e.g. `app/api/cron/sync/route.js`).

### Option B: Python (Vercel Serverless Function)
Copy [`vercel_cron_handler.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/scripts/bridge/vercel_cron_handler.py) and [`amnesia_db_bridge.py`](file:///c:/Users/HP/Documents/Projects/amnesia.io/scripts/bridge/amnesia_db_bridge.py) into your serverless functions directory.

### Environment Variables
Configure these in your Vercel Dashboard:
- `AMNESIA_API_URL`: The URL of your Amnesia API.
- `AMNESIA_API_KEY`: Your Amnesia API key.
- `DATABASE_URL`: Connection string to your target application database (e.g. Supabase, Neon).
- `CRON_SECRET`: Optional secret key generated by Vercel for securing your cron route.

Trigger the route by configuring `vercel.json` in your project root:
```json
{
  "crons": [
    {
      "path": "/api/cron/sync",
      "schedule": "*/5 * * * *"
    }
  ]
}
```

---

## 🔌 Querying Amnesia Context in Your Third-Party App

When the bridge runs, it creates a local table in the target software's database called `amnesia_context_cache`.

Your host software can query the user's personalization context directly via SQL without writing any HTTP request logic.

### Fetch Core Profile (Facts & Preferences)
The Core Profile is saved as a JSON string under the key `'core_profile'`:
```sql
SELECT value FROM amnesia_context_cache WHERE key = 'core_profile';
```

**Returned JSON structure:**
```json
{
  "facts": [
    {"content": "User's name is Alex.", "confidence": 1.0},
    {"content": "User is a Software Engineer.", "confidence": 1.0}
  ],
  "preferences": [
    {"content": "User prefers writing in a concise, technical tone.", "confidence": 1.0},
    {"content": "User likes dark mode UI.", "confidence": 1.0}
  ],
  "events": []
}
```

### Fetch Synced Memories
The episodic memory snippets are saved as a JSON string under the key `'memories'`:
```sql
SELECT value FROM amnesia_context_cache WHERE key = 'memories';
```

### Fetch Last Sync Timestamp
To check when the local cache was last synchronized:
```sql
SELECT value FROM amnesia_context_cache WHERE key = 'last_sync_time';
```
