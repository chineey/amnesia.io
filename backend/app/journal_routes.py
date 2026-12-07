import uuid
from typing import Optional
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select, delete
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.auth import get_current_user_id
from backend.app.database import (
    get_db,
    is_mock_db,
    mock_get_threads,
    mock_create_thread,
    mock_delete_thread,
    mock_get_list_items,
    mock_add_list_item,
    mock_update_list_item,
    mock_delete_list_item,
)
from backend.app.models import JournalThread, UserListItem

router = APIRouter(prefix="/api", tags=["journal"])


def _serialize_thread(t) -> dict:
    if isinstance(t, dict):
        return {
            "id": str(t["id"]),
            "title": t["title"],
            "messages": t["messages"],
            "created_at": t["created_at"].isoformat() if t.get("created_at") else None,
            "updated_at": t["updated_at"].isoformat() if t.get("updated_at") else None,
        }
    return {
        "id": str(t.id),
        "title": t.title,
        "messages": t.messages or [],
        "created_at": t.created_at.isoformat() if t.created_at else None,
        "updated_at": t.updated_at.isoformat() if t.updated_at else None,
    }


def _serialize_list_item(item) -> dict:
    if isinstance(item, dict):
        return {
            "id": str(item["id"]),
            "list_type": item["list_type"],
            "text": item["text"],
            "done": bool(item["done"]),
            "created_at": item["created_at"].isoformat() if item.get("created_at") else None,
        }
    return {
        "id": str(item.id),
        "list_type": item.list_type,
        "text": item.text,
        "done": bool(item.done),
        "created_at": item.created_at.isoformat() if item.created_at else None,
    }


class CreateThreadRequest(BaseModel):
    title: str = "A fresh page"


@router.get("/threads")
async def list_threads(
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    if is_mock_db():
        return [_serialize_thread(t) for t in mock_get_threads(user_id)]

    stmt = (
        select(JournalThread)
        .where(JournalThread.user_id == user_id)
        .order_by(JournalThread.updated_at.desc())
    )
    result = await db.execute(stmt)
    return [_serialize_thread(t) for t in result.scalars().all()]


@router.post("/threads")
async def create_thread(
    request: CreateThreadRequest = CreateThreadRequest(),
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    title = (request.title or "A fresh page").strip() or "A fresh page"
    if is_mock_db():
        return _serialize_thread(mock_create_thread(user_id, title=title))

    thread = JournalThread(user_id=user_id, title=title, messages=[])
    db.add(thread)
    await db.commit()
    await db.refresh(thread)
    return _serialize_thread(thread)


@router.delete("/threads/{thread_id}")
async def delete_thread(
    thread_id: uuid.UUID,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    if is_mock_db():
        mock_delete_thread(user_id, thread_id)
        return {"status": "deleted"}

    stmt = delete(JournalThread).where(
        JournalThread.id == thread_id,
        JournalThread.user_id == user_id,
    )
    await db.execute(stmt)
    await db.commit()
    return {"status": "deleted"}


class CreateListItemRequest(BaseModel):
    list_type: str  # "todo" | "bucket"
    text: str


class UpdateListItemRequest(BaseModel):
    done: Optional[bool] = None
    text: Optional[str] = None


@router.get("/lists")
async def get_lists(
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    if is_mock_db():
        items = [_serialize_list_item(i) for i in mock_get_list_items(user_id)]
    else:
        stmt = (
            select(UserListItem)
            .where(UserListItem.user_id == user_id)
            .order_by(UserListItem.created_at.asc())
        )
        result = await db.execute(stmt)
        items = [_serialize_list_item(i) for i in result.scalars().all()]

    return {
        "todo": [i for i in items if i["list_type"] == "todo"],
        "bucket": [i for i in items if i["list_type"] == "bucket"],
    }


@router.post("/lists")
async def add_list_item(
    request: CreateListItemRequest,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    if request.list_type not in ("todo", "bucket"):
        raise HTTPException(status_code=400, detail="list_type must be 'todo' or 'bucket'.")
    text_val = request.text.strip()
    if not text_val:
        raise HTTPException(status_code=400, detail="Item text cannot be empty.")

    if is_mock_db():
        return _serialize_list_item(mock_add_list_item(user_id, request.list_type, text_val))

    item = UserListItem(user_id=user_id, list_type=request.list_type, text=text_val, done=False)
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return _serialize_list_item(item)


@router.patch("/lists/{item_id}")
async def update_list_item(
    item_id: uuid.UUID,
    request: UpdateListItemRequest,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    if is_mock_db():
        updated = mock_update_list_item(user_id, item_id, done=request.done, text_val=request.text)
        if not updated:
            raise HTTPException(status_code=404, detail="List item not found.")
        return _serialize_list_item(updated)

    stmt = select(UserListItem).where(
        UserListItem.id == item_id,
        UserListItem.user_id == user_id,
    )
    res = await db.execute(stmt)
    item = res.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="List item not found.")

    if request.done is not None:
        item.done = request.done
    if request.text is not None and request.text.strip():
        item.text = request.text.strip()

    await db.commit()
    await db.refresh(item)
    return _serialize_list_item(item)


@router.delete("/lists/{item_id}")
async def delete_list_item(
    item_id: uuid.UUID,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    if is_mock_db():
        mock_delete_list_item(user_id, item_id)
        return {"status": "deleted"}

    stmt = delete(UserListItem).where(
        UserListItem.id == item_id,
        UserListItem.user_id == user_id,
    )
    await db.execute(stmt)
    await db.commit()
    return {"status": "deleted"}


async def persist_thread_turn(
    user_id: uuid.UUID,
    thread_id: uuid.UUID,
    user_msg: str,
    assistant_msg: str,
    db: AsyncSession,
):
    """
    Appends the completed user + assistant turn to the corresponding JournalThread
    (creating one if needed) and auto-titles it from the first user message.
    """
    if is_mock_db():
        from backend.app.database import mock_append_thread_turns
        mock_append_thread_turns(user_id, thread_id, user_msg, assistant_msg)
        return

    stmt = select(JournalThread).where(
        JournalThread.id == thread_id,
        JournalThread.user_id == user_id,
    )
    res = await db.execute(stmt)
    thread = res.scalar_one_or_none()

    new_turns = [
        {"id": str(uuid.uuid4()), "role": "user", "content": user_msg},
        {"id": str(uuid.uuid4()), "role": "assistant", "content": assistant_msg},
    ]

    if not thread:
        title = " ".join(user_msg.strip().split()[:7]) or "A fresh page"
        thread = JournalThread(
            id=thread_id,
            user_id=user_id,
            title=title,
            messages=new_turns,
            updated_at=datetime.utcnow(),
        )
        db.add(thread)
    else:
        existing = list(thread.messages or [])
        if not existing and user_msg.strip():
            thread.title = " ".join(user_msg.strip().split()[:7])
        thread.messages = existing + new_turns
        thread.updated_at = datetime.utcnow()

    await db.commit()
