import asyncio
import json
import logging
import uuid
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, BackgroundTasks, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import os
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete

from backend.app.config import settings
from backend.app.database import get_db, init_db, is_mock_db
from backend.app.memory_service import retrieve_context
from backend.app.redis_client import append_turns_to_session_history
from backend.app.gemini_client import get_chat_completion_stream
from backend.app.background_workers import execute_path_a_turn_embedding, execute_path_b_session_extraction
from backend.app.scheduler import start_scheduler, shutdown_scheduler
from backend.app.models import EpisodicMemory, CoreProfile, User
from backend.app.evaluator import run_evaluation_sequence
from backend.app.auth import get_current_user_id
from backend.app import auth_routes, integration_routes, journal_routes
from backend.app.journal_routes import persist_thread_turn
from backend.app.database import AsyncSessionLocal, mock_delete_selected_memories

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("amnesia.main")

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: init DB and start scheduler
    logger.info("Initializing database...")
    await init_db()
    logger.info("Starting scheduler...")
    start_scheduler()
    yield
    # Shutdown: stop scheduler
    logger.info("Shutting down scheduler...")
    shutdown_scheduler()

app = FastAPI(
    title="Amnesia.io API",
    description="Backend API for Gemini-powered Three-Tier Memory Agent",
    lifespan=lifespan
)

# Enable CORS for frontend Vite development server. No cookies/auth headers
# are used, so allow_credentials stays off — that's what makes a wildcard
# origin valid; browsers reject `allow_origins=["*"]` + `allow_credentials=True`.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_routes.router)
app.include_router(integration_routes.router)
app.include_router(journal_routes.router)

class ChatRequest(BaseModel):
    session_id: uuid.UUID
    message: str

class EndSessionRequest(BaseModel):
    session_id: uuid.UUID

class ProfileItemSelector(BaseModel):
    section: str  # "facts" | "preferences" | "events"
    content: str

class DeleteSelectedMemoriesRequest(BaseModel):
    episodic_ids: list[str] = []
    profile_items: list[ProfileItemSelector] = []

@app.get("/api/health")
async def health_check():
    return {"status": "ok", "version": "1.0.0"}

@app.get("/api/profile")
async def get_profile(user_id: uuid.UUID = Depends(get_current_user_id), db: AsyncSession = Depends(get_db)):
    if is_mock_db():
        from backend.app.database import mock_get_or_create_profile
        return mock_get_or_create_profile(user_id)
        
    profile_stmt = select(CoreProfile).where(CoreProfile.user_id == user_id)
    profile_result = await db.execute(profile_stmt)
    core_profile = profile_result.scalar_one_or_none()
    
    if not core_profile:
        return {"facts": [], "preferences": [], "events": []}
    return core_profile.profile

@app.get("/api/memories")
async def get_memories(user_id: uuid.UUID = Depends(get_current_user_id), db: AsyncSession = Depends(get_db)):
    if is_mock_db():
        from backend.app.database import mock_get_all_memories
        memories = mock_get_all_memories(user_id)
        return [
            {
                "id": str(m["id"]),
                "content": m["content"],
                "memory_type": m.get("memory_type", "chat_turn"),
                "confidence": m["confidence"],
                "access_count": m["access_count"],
                "ttl": m["ttl"].isoformat() if m["ttl"] else None,
                "last_accessed_at": m["last_accessed_at"].isoformat() if m["last_accessed_at"] else None,
                "source_session_id": str(m["source_session_id"]) if m["source_session_id"] else None,
                "created_at": m["created_at"].isoformat() if m["created_at"] else None
            }
            for m in memories
        ]
        
    stmt = (
        select(EpisodicMemory)
        .where(EpisodicMemory.user_id == user_id)
        .order_by(EpisodicMemory.created_at.desc())
    )
    result = await db.execute(stmt)
    memories = result.scalars().all()
    
    return [
        {
            "id": str(m.id),
            "content": m.content,
            "memory_type": getattr(m, "memory_type", "chat_turn"),
            "confidence": m.confidence,
            "access_count": m.access_count,
            "ttl": m.ttl.isoformat() if m.ttl else None,
            "last_accessed_at": m.last_accessed_at.isoformat() if m.last_accessed_at else None,
            "source_session_id": str(m.source_session_id) if m.source_session_id else None,
            "created_at": m.created_at.isoformat() if m.created_at else None
        }
        for m in memories
    ]

@app.delete("/api/memories")
async def clear_all_memories(user_id: uuid.UUID = Depends(get_current_user_id), db: AsyncSession = Depends(get_db)):
    """
    Resets both core profile and episodic memories for the user. Extremely useful for fresh testing.
    """
    try:
        if is_mock_db():
            from backend.app.database import mock_clear_memories
            mock_clear_memories(user_id)
            return {"status": "success", "message": "All user memory has been purged."}
            
        # Delete episodic memories
        del_episodic_stmt = delete(EpisodicMemory).where(EpisodicMemory.user_id == user_id)
        await db.execute(del_episodic_stmt)
        
        # Reset core profile to default schema
        profile_stmt = select(CoreProfile).where(CoreProfile.user_id == user_id)
        profile_res = await db.execute(profile_stmt)
        core_profile = profile_res.scalar_one_or_none()
        
        if core_profile:
            core_profile.profile = {"facts": [], "preferences": [], "events": []}
        else:
            core_profile = CoreProfile(
                user_id=user_id,
                profile={"facts": [], "preferences": [], "events": []}
            )
            db.add(core_profile)
            
        await db.commit()
        return {"status": "success", "message": "All user memory has been purged."}
    except Exception as e:
        logger.error(f"Failed to clear memories: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/memories/delete-selected")
async def delete_selected_memories(
    request: DeleteSelectedMemoriesRequest,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """
    Deletes specific episodic memory rows and/or Core Profile entries selected by the user.
    """
    try:
        profile_items_dicts = [p.model_dump() for p in request.profile_items]
        if is_mock_db():
            mock_delete_selected_memories(user_id, request.episodic_ids, profile_items_dicts)
            return {"status": "success"}

        if request.episodic_ids:
            valid_uuids = []
            for raw_id in request.episodic_ids:
                try:
                    valid_uuids.append(uuid.UUID(raw_id))
                except ValueError:
                    continue
            if valid_uuids:
                await db.execute(
                    delete(EpisodicMemory).where(
                        EpisodicMemory.user_id == user_id,
                        EpisodicMemory.id.in_(valid_uuids),
                    )
                )

        if profile_items_dicts:
            profile_res = await db.execute(select(CoreProfile).where(CoreProfile.user_id == user_id))
            core_profile = profile_res.scalar_one_or_none()
            if core_profile and isinstance(core_profile.profile, dict):
                updated = {
                    "facts": list(core_profile.profile.get("facts", [])),
                    "preferences": list(core_profile.profile.get("preferences", [])),
                    "events": list(core_profile.profile.get("events", [])),
                }
                for section in ("facts", "preferences", "events"):
                    to_remove = {
                        item["content"]
                        for item in profile_items_dicts
                        if item.get("section") == section and item.get("content")
                    }
                    if to_remove:
                        updated[section] = [
                            entry for entry in updated[section]
                            if entry.get("content") not in to_remove
                        ]
                core_profile.profile = updated

        await db.commit()
        return {"status": "success"}
    except Exception as e:
        logger.error(f"Failed to delete selected memories: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/session/end")
async def end_session(
    request: EndSessionRequest,
    background_tasks: BackgroundTasks,
    user_id: uuid.UUID = Depends(get_current_user_id),
):
    """
    Triggers Path B session extraction & contradiction resolution in the background.
    """
    # Enqueue Path B background worker
    background_tasks.add_task(
        execute_path_b_session_extraction,
        user_id=user_id,
        session_id=request.session_id
    )
    return {
        "status": "triggered",
        "message": "Session teardown and contradiction resolution queued in the background."
    }

@app.post("/api/chat")
async def chat_stream(
    request: ChatRequest,
    background_tasks: BackgroundTasks,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """
    Handles turn-by-turn chat. Injects profile & episodic context, streams response,
    then updates session history (Redis) and enqueues Path A (turn-embedding) in background.
    """
    try:
        # 1. Retrieve Context (Profile, Semantic Episodes, Redis history, Token cap)
        context = await retrieve_context(
            user_id=user_id,
            session_id=request.session_id,
            query=request.message,
            db=db
        )
        
        system_prompt = context["system_prompt"]
        redis_history = context["redis_history"]
        
        # 2. Build Message List for Gemini
        messages = [{"role": "system", "content": system_prompt}]
        for turn in redis_history:
            messages.append({"role": turn["role"], "content": turn["content"]})
        
        messages.append({"role": "user", "content": request.message})
        
        async def event_generator():
            # Send context metadata first for the Memory Inspector UI
            metadata_payload = {
                "type": "metadata",
                "core_profile": context["core_profile"],
                "retrieved_episodes": context["retrieved_episodes"],
                "token_stats": context["token_stats"],
                "redis_history": redis_history
            }
            yield f"data: {json.dumps(metadata_payload)}\n\n"
            
            # Start streaming assistant response
            full_response_parts = []
            async for token in get_chat_completion_stream(messages):
                full_response_parts.append(token)
                yield f"data: {json.dumps({'type': 'token', 'content': token})}\n\n"
                
            full_response = "".join(full_response_parts)
            
            # 3. Post-stream processing
            # A. Append this exchange to Redis (Working Memory) in a single
            # pipelined round trip instead of two separate ones.
            await append_turns_to_session_history(
                session_id=str(request.session_id),
                turns=[("user", request.message), ("assistant", full_response)]
            )

            # A2. Persist the exchange into JournalThread so multi-thread history survives reloads
            try:
                if is_mock_db():
                    await persist_thread_turn(user_id, request.session_id, request.message, full_response, None)
                else:
                    async with AsyncSessionLocal() as thread_db:
                        await persist_thread_turn(user_id, request.session_id, request.message, full_response, thread_db)
            except Exception as thread_err:
                logger.warning(f"Failed to persist journal thread turn: {thread_err}")
            
            # B. Launch Path A as background task to embed the raw turn and save it to episodic_memories
            background_tasks.add_task(
                execute_path_a_turn_embedding,
                user_id=user_id,
                session_id=request.session_id,
                user_msg=request.message,
                assistant_msg=full_response
            )
            
            yield "data: {\"type\": \"done\"}\n\n"
            
        return StreamingResponse(event_generator(), media_type="text/event-stream")
        
    except Exception as e:
        logger.error(f"Error in chat_stream endpoint: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/eval/run")
async def run_eval(user_id: uuid.UUID = Depends(get_current_user_id)):
    """
    Runs the 5-session evaluation pipeline and streams log outputs back to the client in real-time.
    Requires auth just to keep this (Gemini/Groq-cost-incurring) harness from being run by anyone
    who finds the URL — the pipeline always operates on a disposable synthetic persona, generated
    fresh below, never on the caller's own account, since it deletes and overwrites whatever user_id
    it's given.
    """
    eval_user_id = uuid.uuid4()

    async def log_stream():
        queue = asyncio.Queue()

        async def log_callback(msg_type: str, message: str):
            await queue.put({"type": msg_type, "message": message})

        # Run evaluation in background task
        task = asyncio.create_task(run_evaluation_sequence(eval_user_id, log_callback))
        
        while not task.done() or not queue.empty():
            try:
                item = await asyncio.wait_for(queue.get(), timeout=0.5)
                if item["type"] == "result":
                    data = json.loads(item["message"])
                    yield f"data: {json.dumps({'type': 'result', 'avg_score': data['avg_score']})}\n\n"
                elif item["type"] == "progress":
                    yield f"data: {json.dumps({'type': 'progress', 'percent': int(item['message'])})}\n\n"
                else:
                    yield f"data: {json.dumps({'type': 'log', 'message': item['message']})}\n\n"
            except asyncio.TimeoutError:
                continue
                
        # Raise exceptions if task failed
        await task
        
    return StreamingResponse(log_stream(), media_type="text/event-stream")

# Serve static frontend files if build directory exists (for single-service deployment)
frontend_dist_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "dist"))
if os.path.exists(frontend_dist_path):
    app.mount("/", StaticFiles(directory=frontend_dist_path, html=True), name="frontend")
else:
    logger.warning(f"Frontend dist directory not found at {frontend_dist_path}. Static files will not be served.")

