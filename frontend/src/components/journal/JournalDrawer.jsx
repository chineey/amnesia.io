import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Database,
  LogOut,
  MessageSquare,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { PrismMark } from '@/components/auth/AuthGate';

const MEMORY_KINDS = ['all', 'fact', 'preference', 'event', 'episode'];

function formatDateLabel(isoString) {
  if (!isoString) return 'Today';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Today';
  const now = new Date();
  const diffDays = Math.floor((now - date) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function JournalDrawer({
  open,
  activeTab,
  setActiveTab,
  onClose,
  threads,
  activeThreadId,
  onSelectThread,
  onNewThread,
  onDeleteThread,
  coreProfile,
  allEpisodicMemories,
  retrievedEpisodes = [],
  onDeleteSelectedMemories,
  onPurgeMemories,
  onLogout,
}) {
  const [threadSearch, setThreadSearch] = useState('');
  const [confirmDeleteThread, setConfirmDeleteThread] = useState(false);

  // Stored memory tab state
  const [memorySearch, setMemorySearch] = useState('');
  const [memoryKind, setMemoryKind] = useState('all');
  const [selectedKeys, setSelectedKeys] = useState(() => new Set());
  const [confirmPurgeAll, setConfirmPurgeAll] = useState(false);
  const [deletingMemories, setDeletingMemories] = useState(false);

  const activeThread = threads.find((t) => t.id === activeThreadId);

  const visibleThreads = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    return threads.filter((item) => !q || (item.title || '').toLowerCase().includes(q));
  }, [threads, threadSearch]);

  const unifiedMemories = useMemo(() => {
    const items = [];
    (coreProfile?.facts || []).forEach((f, i) => {
      items.push({
        key: `facts::${f.content}`,
        id: `fact-${i}`,
        kind: 'fact',
        section: 'facts',
        source: f.category ? `profile · ${f.category}` : 'core profile',
        text: f.content || '',
        score: typeof f.confidence === 'number' ? f.confidence : 1.0,
      });
    });
    (coreProfile?.preferences || []).forEach((p, i) => {
      items.push({
        key: `preferences::${p.content}`,
        id: `pref-${i}`,
        kind: 'preference',
        section: 'preferences',
        source: p.category ? `profile · ${p.category}` : 'core profile',
        text: p.content || '',
        score: typeof p.confidence === 'number' ? p.confidence : 1.0,
      });
    });
    (coreProfile?.events || []).forEach((ev, i) => {
      items.push({
        key: `events::${ev.content}`,
        id: `event-${i}`,
        kind: 'event',
        section: 'events',
        source: ev.category ? `profile · ${ev.category}` : 'core profile',
        text: ev.content || '',
        score: typeof ev.confidence === 'number' ? ev.confidence : 1.0,
      });
    });
    (allEpisodicMemories || []).forEach((m) => {
      items.push({
        key: `episodic::${m.id}`,
        id: m.id,
        kind: 'episode',
        episodicId: m.id,
        source: m.memory_type || 'episodic',
        text: m.content || '',
        score: typeof m.confidence === 'number' ? m.confidence : 1.0,
      });
    });
    return items;
  }, [coreProfile, allEpisodicMemories]);

  const visibleMemories = useMemo(() => {
    const q = memorySearch.trim().toLowerCase();
    return unifiedMemories.filter(
      (m) => (memoryKind === 'all' || m.kind === memoryKind) && (!q || m.text.toLowerCase().includes(q))
    );
  }, [unifiedMemories, memoryKind, memorySearch]);

  if (!open) return null;

  const toggleSelect = (key) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleDeleteSelected = async () => {
    if (selectedKeys.size === 0 || deletingMemories) return;
    setDeletingMemories(true);
    try {
      const episodicIds = [];
      const profileItems = [];
      unifiedMemories.forEach((m) => {
        if (!selectedKeys.has(m.key)) return;
        if (m.episodicId) {
          episodicIds.push(m.episodicId);
        } else if (m.section) {
          profileItems.push({ section: m.section, content: m.text });
        }
      });
      await onDeleteSelectedMemories({ episodicIds, profileItems });
      setSelectedKeys(new Set());
    } finally {
      setDeletingMemories(false);
    }
  };

  const handlePurgeAll = async () => {
    if (deletingMemories) return;
    setDeletingMemories(true);
    try {
      await onPurgeMemories();
      setSelectedKeys(new Set());
      setConfirmPurgeAll(false);
    } finally {
      setDeletingMemories(false);
    }
  };

  return (
    <>
      <div
        className="journal-backdrop fixed inset-0 z-40 bg-journal-ink/20 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <aside
        className="journal-drawer fixed inset-y-0 left-0 z-50 flex w-[min(90vw,23rem)] flex-col border-r bg-card shadow-soft"
        aria-label="Journal menu"
      >
        {/* Top bar */}
        <div className="flex items-center gap-3 border-b px-5 py-4">
          <PrismMark small />
          <span className="text-base font-semibold tracking-tight">amnesia</span>
          <button
            type="button"
            aria-label="Close menu"
            onClick={onClose}
            className="ml-auto rounded-md p-1.5 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Left menu tabs: Chat history | Stored memory */}
        <div className="grid grid-cols-2 gap-1 border-b bg-secondary/40 p-2">
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition ${
              activeTab === 'history'
                ? 'bg-card text-foreground shadow-soft'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <MessageSquare className="size-3.5" />
            <span>Chat history</span>
            <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px]">{threads.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('memory')}
            className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition ${
              activeTab === 'memory'
                ? 'bg-card text-foreground shadow-soft'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Database className="size-3.5 text-journal-green" />
            <span>Stored info</span>
            <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px]">
              {unifiedMemories.length}
            </span>
          </button>
        </div>

        {/* TAB 1: CHAT HISTORY */}
        {activeTab === 'history' && (
          <>
            <div className="border-b px-4 py-3">
              {confirmDeleteThread && activeThread ? (
                <div className="journal-enter rounded-md bg-destructive/10 p-3">
                  <p className="text-xs font-medium">Delete &ldquo;{activeThread.title}&rdquo;?</p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteThread(false)}
                      className="flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium hover:bg-secondary"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteThread(activeThread.id);
                        setConfirmDeleteThread(false);
                      }}
                      className="flex-1 rounded-md bg-destructive px-2.5 py-1.5 text-xs font-medium text-destructive-foreground"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!activeThread}
                  onClick={() => setConfirmDeleteThread(true)}
                  className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-destructive transition hover:bg-destructive/10 disabled:opacity-40"
                >
                  <Trash2 className="size-3.5" /> Delete conversation
                </button>
              )}
            </div>

            <div className="flex min-h-0 flex-1 flex-col px-4 py-4">
              <div className="relative">
                <Search className="absolute left-3 top-3 size-3.5 text-muted-foreground" />
                <input
                  aria-label="Search conversations"
                  placeholder="Search conversations…"
                  value={threadSearch}
                  onChange={(event) => setThreadSearch(event.target.value)}
                  className="h-9 w-full rounded-md border bg-background pl-9 pr-3 text-xs outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
                />
              </div>

              <div className="mt-3 min-h-0 flex-1 space-y-1 overflow-y-auto">
                {visibleThreads.map((item) => {
                  const isActive = item.id === activeThreadId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectThread(item.id);
                        onClose();
                      }}
                      className={`journal-history-item group flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left ${
                        isActive ? 'is-active bg-secondary' : 'hover:bg-secondary/60'
                      }`}
                    >
                      <span
                        className={`grid size-8 shrink-0 place-items-center rounded-md ${
                          isActive
                            ? 'bg-journal-rose text-primary'
                            : 'bg-background text-muted-foreground'
                        }`}
                      >
                        <MessageSquare className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium">{item.title}</span>
                        <span className="mt-0.5 block text-[10px] text-muted-foreground">
                          {formatDateLabel(item.updated_at || item.created_at)}
                        </span>
                      </span>
                      <ArrowUpRight className="size-3.5 text-muted-foreground opacity-0 transition group-hover:opacity-100" />
                    </button>
                  );
                })}
                {!visibleThreads.length && (
                  <div className="px-3 py-10 text-center">
                    <Search className="mx-auto size-5 text-muted-foreground" />
                    <p className="mt-3 text-xs text-muted-foreground">No conversations found.</p>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* TAB 2: STORED MEMORY (Selective delete + Purge all) */}
        {activeTab === 'memory' && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="space-y-2.5 border-b px-4 py-3">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 size-3.5 text-muted-foreground" />
                <input
                  aria-label="Search stored info"
                  placeholder="Search stored facts & memories…"
                  value={memorySearch}
                  onChange={(e) => setMemorySearch(e.target.value)}
                  className="h-9 w-full rounded-md border bg-background pl-9 pr-3 text-xs outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
                />
              </div>

              <div className="flex flex-wrap gap-1">
                {MEMORY_KINDS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setMemoryKind(k)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize transition ${
                      memoryKind === k
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-secondary text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>

              {/* Action bar: Delete selected or Purge all */}
              {confirmPurgeAll ? (
                <div className="journal-enter rounded-md bg-destructive/10 p-2.5">
                  <p className="text-[11px] font-medium text-destructive">
                    Purge every stored fact &amp; memory? This cannot be undone.
                  </p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      disabled={deletingMemories}
                      onClick={() => setConfirmPurgeAll(false)}
                      className="flex-1 rounded-md px-2 py-1.5 text-xs font-medium hover:bg-secondary"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={deletingMemories}
                      onClick={handlePurgeAll}
                      className="flex-1 rounded-md bg-destructive px-2 py-1.5 text-xs font-medium text-destructive-foreground disabled:opacity-50"
                    >
                      {deletingMemories ? 'Purging…' : 'Purge all'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={selectedKeys.size === 0 || deletingMemories}
                    onClick={handleDeleteSelected}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-[11px] font-medium text-destructive transition hover:bg-destructive/15 disabled:opacity-40"
                  >
                    <Trash2 className="size-3" />
                    Delete selected ({selectedKeys.size})
                  </button>
                  <button
                    type="button"
                    disabled={unifiedMemories.length === 0 || deletingMemories}
                    onClick={() => setConfirmPurgeAll(true)}
                    className="rounded-md px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                  >
                    Purge all
                  </button>
                </div>
              )}
            </div>

            <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
              {visibleMemories.map((m) => {
                const isSelected = selectedKeys.has(m.key);
                const isRecalled = retrievedEpisodes.includes(m.text);
                return (
                  <li
                    key={m.key}
                    onClick={() => toggleSelect(m.key)}
                    className={`cursor-pointer rounded-lg border p-3 transition ${
                      isSelected
                        ? 'border-destructive/50 bg-destructive/5'
                        : isRecalled
                        ? 'border-journal-green/50 bg-accent-soft/50'
                        : 'bg-background/70 hover:bg-secondary/50'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded border transition ${
                          isSelected
                            ? 'border-destructive bg-destructive text-destructive-foreground'
                            : 'border-muted-foreground/40 bg-card'
                        }`}
                      >
                        {isSelected && <Check className="size-2.5 stroke-[3]" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                            {m.kind} · {m.source}
                          </span>
                          {isRecalled && (
                            <span className="rounded bg-accent-soft px-1.5 py-0.5 font-mono text-[9px] text-journal-green">
                              recalled
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed whitespace-pre-wrap break-words">
                          {m.text}
                        </p>
                      </div>
                    </div>
                  </li>
                );
              })}
              {!visibleMemories.length && (
                <p className="py-10 text-center text-xs text-muted-foreground">
                  {unifiedMemories.length === 0
                    ? 'Nothing stored yet. Chat and end a session to save memories.'
                    : 'No stored items match your filter.'}
                </p>
              )}
            </ul>
          </div>
        )}

        {/* Drawer footer */}
        <div className="grid grid-cols-2 gap-2 border-t p-4">
          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"
          >
            <LogOut className="size-3.5" /> Sign out
          </button>
          <button
            type="button"
            onClick={() => {
              onNewThread();
              onClose();
            }}
            className="journal-gloss flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium text-primary-foreground"
          >
            <Plus className="size-3.5" /> New chat
          </button>
        </div>
      </aside>
    </>
  );
}
