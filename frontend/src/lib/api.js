/**
 * Thin wrappers around the backend REST + SSE endpoints.
 */
import { authHeaders } from '@/lib/auth';

async function parseSSEStream(response, onEvent) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const dataStr = line.slice(6).trim();
      if (!dataStr) continue;
      try {
        onEvent(JSON.parse(dataStr));
      } catch {
        // Ignore occasional partial-buffer JSON parse glitches
      }
    }
  }
}

export async function getProfile() {
  const res = await fetch('/api/profile', { headers: { ...authHeaders() } });
  if (!res.ok) throw new Error('Failed to load profile');
  return res.json();
}

export async function getMemories() {
  const res = await fetch('/api/memories', { headers: { ...authHeaders() } });
  if (!res.ok) throw new Error('Failed to load memories');
  return res.json();
}

export async function purgeMemories() {
  const res = await fetch('/api/memories', { method: 'DELETE', headers: { ...authHeaders() } });
  if (!res.ok) throw new Error('Failed to purge memories');
  return res.json();
}

export async function deleteSelectedMemories({ episodicIds = [], profileItems = [] }) {
  const res = await fetch('/api/memories/delete-selected', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({
      episodic_ids: episodicIds,
      profile_items: profileItems,
    }),
  });
  if (!res.ok) throw new Error('Failed to delete selected memories');
  return res.json();
}

export async function endSession(sessionId) {
  const res = await fetch('/api/session/end', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ session_id: sessionId }),
  });
  if (!res.ok) throw new Error('Failed to end session');
  return res.json();
}

export async function streamChat({ sessionId, message }, onEvent) {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ session_id: sessionId, message }),
  });
  if (!response.ok) throw new Error(`Chat API error: ${response.statusText}`);
  await parseSSEStream(response, onEvent);
}

// ─── Journal Threads ──────────────────────────────────────────────────────────
export async function getThreads() {
  const res = await fetch('/api/threads', { headers: { ...authHeaders() } });
  if (!res.ok) throw new Error('Failed to load threads');
  return res.json();
}

export async function createThread(title = 'A fresh page') {
  const res = await fetch('/api/threads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ title }),
  });
  if (!res.ok) throw new Error('Failed to create thread');
  return res.json();
}

export async function deleteThread(threadId) {
  const res = await fetch(`/api/threads/${threadId}`, {
    method: 'DELETE',
    headers: { ...authHeaders() },
  });
  if (!res.ok) throw new Error('Failed to delete thread');
  return res.json();
}

// ─── User Lists (To-do & Bucket list) ─────────────────────────────────────────
export async function getLists() {
  const res = await fetch('/api/lists', { headers: { ...authHeaders() } });
  if (!res.ok) throw new Error('Failed to load lists');
  return res.json();
}

export async function addListItem(listType, text) {
  const res = await fetch('/api/lists', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ list_type: listType, text }),
  });
  if (!res.ok) throw new Error('Failed to add list item');
  return res.json();
}

export async function updateListItem(itemId, patch) {
  const res = await fetch(`/api/lists/${itemId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error('Failed to update list item');
  return res.json();
}

export async function deleteListItem(itemId) {
  const res = await fetch(`/api/lists/${itemId}`, {
    method: 'DELETE',
    headers: { ...authHeaders() },
  });
  if (!res.ok) throw new Error('Failed to delete list item');
  return res.json();
}
