import { useState, useEffect, useCallback } from 'react';
import { Flag, KeyRound, ListChecks, Menu, Power } from 'lucide-react';
import { toast } from 'sonner';
import { Toaster } from '@/components/ui/sonner';
import { AuthGate, PrismMark } from '@/components/auth/AuthGate';
import { JournalDrawer } from '@/components/journal/JournalDrawer';
import { QuickList } from '@/components/journal/QuickList';
import { JournalPage } from '@/components/journal/JournalPage';
import { ConnectGenPostModal } from '@/components/journal/ConnectGenPostModal';
import { useMemoryInspector } from '@/hooks/useMemoryInspector';
import {
  addListItem,
  createThread,
  deleteListItem,
  deleteSelectedMemories,
  deleteThread,
  endSession as endSessionApi,
  getLists,
  getThreads,
  purgeMemories as purgeMemoriesApi,
  streamChat,
  updateListItem,
} from '@/lib/api';
import { getToken, clearToken, getMe } from '@/lib/auth';
import { generateUUID } from '@/lib/utils';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

const SESSION_TEARDOWN_DELAY_MS = 3500;

export default function App() {
  const [authUser, setAuthUser] = useState('checking');

  useEffect(() => {
    if (!getToken()) {
      setAuthUser('anonymous');
      return;
    }
    getMe()
      .then(setAuthUser)
      .catch(() => {
        clearToken();
        setAuthUser('anonymous');
      });
  }, []);

  const handleLogout = () => {
    clearToken();
    setAuthUser('anonymous');
  };

  if (authUser === 'checking') {
    return (
      <div
        data-theme="journal"
        className="flex h-dvh items-center justify-center bg-background text-sm text-muted-foreground"
      >
        Loading…
      </div>
    );
  }

  if (authUser === 'anonymous') {
    return (
      <>
        <AuthGate
          onAuthenticated={() => {
            getMe().then(setAuthUser).catch(() => setAuthUser('anonymous'));
          }}
        />
        <Toaster />
      </>
    );
  }

  return (
    <AuthenticatedJournal
      authUser={authUser}
      setAuthUser={setAuthUser}
      onLogout={handleLogout}
    />
  );
}

function AuthenticatedJournal({ authUser, setAuthUser, onLogout }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState('history'); // 'history' | 'memory'
  const [activeList, setActiveList] = useState(null); // null | 'todo' | 'bucket'
  const [apiModalOpen, setApiModalOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const [ending, setEnding] = useState(false);

  // Threads & active chat state
  const [threads, setThreads] = useState([]);
  const [activeThreadId, setActiveThreadId] = useState(() => generateUUID());
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [retrievedEpisodes, setRetrievedEpisodes] = useState([]);

  // User lists (persisted in Postgres)
  const [todos, setTodos] = useState([]);
  const [bucket, setBucket] = useState([]);

  const inspector = useMemoryInspector(activeThreadId);

  const loadThreadsAndLists = useCallback(async () => {
    try {
      const [fetchedThreads, fetchedLists] = await Promise.all([getThreads(), getLists()]);
      setTodos(fetchedLists.todo || []);
      setBucket(fetchedLists.bucket || []);

      if (fetchedThreads.length > 0) {
        setThreads(fetchedThreads);
        setActiveThreadId(fetchedThreads[0].id);
        setMessages(fetchedThreads[0].messages || []);
      } else {
        const created = await createThread('A fresh page');
        setThreads([created]);
        setActiveThreadId(created.id);
        setMessages([]);
      }
    } catch (err) {
      console.error('Failed to initialize journal state:', err);
    }
  }, []);

  useEffect(() => {
    loadThreadsAndLists();
  }, [loadThreadsAndLists]);

  const activeThread = threads.find((t) => t.id === activeThreadId);

  const handleSelectThread = (threadId) => {
    const target = threads.find((t) => t.id === threadId);
    if (!target) return;
    setActiveThreadId(target.id);
    setMessages(target.messages || []);
    setRetrievedEpisodes([]);
  };

  const handleNewThread = async () => {
    try {
      const created = await createThread('A fresh page');
      setThreads((prev) => [created, ...prev]);
      setActiveThreadId(created.id);
      setMessages([]);
      setRetrievedEpisodes([]);
    } catch (err) {
      toast.error(`Could not create new chat: ${err.message}`);
    }
  };

  const handleDeleteThread = async (threadId) => {
    try {
      await deleteThread(threadId);
      const remaining = threads.filter((t) => t.id !== threadId);
      if (remaining.length > 0) {
        setThreads(remaining);
        setActiveThreadId(remaining[0].id);
        setMessages(remaining[0].messages || []);
      } else {
        const created = await createThread('A fresh page');
        setThreads([created]);
        setActiveThreadId(created.id);
        setMessages([]);
      }
      setRetrievedEpisodes([]);
      toast.success('Conversation deleted.');
    } catch (err) {
      toast.error(`Failed to delete conversation: ${err.message}`);
    }
  };

  const handleSendMessage = async (text) => {
    const trimmed = text.trim();
    if (!trimmed || isStreaming) return;

    const userMsg = { id: generateUUID(), role: 'user', content: trimmed };
    const assistantPlaceholder = { id: generateUUID(), role: 'assistant', content: '' };
    const isFirstTurn = messages.length === 0;
    const autoTitle = isFirstTurn ? trimmed.split(/\s+/).slice(0, 7).join(' ') : activeThread?.title;

    setMessages((prev) => [...prev, userMsg, assistantPlaceholder]);
    setIsStreaming(true);

    let assistantResponse = '';
    try {
      await streamChat({ sessionId: activeThreadId, message: trimmed }, (event) => {
        if (event.type === 'metadata') {
          setRetrievedEpisodes(event.retrieved_episodes || []);
          inspector.setCoreProfile(event.core_profile);
        } else if (event.type === 'token') {
          assistantResponse += event.content;
          setMessages((prev) => {
            const updated = [...prev];
            updated[updated.length - 1] = {
              ...assistantPlaceholder,
              content: assistantResponse,
            };
            return updated;
          });
        }
      });

      const finalAssistant = { ...assistantPlaceholder, content: assistantResponse };
      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThreadId
            ? {
                ...t,
                title: autoTitle || t.title,
                messages: [...(t.messages || []), userMsg, finalAssistant],
                updated_at: new Date().toISOString(),
              }
            : t
        )
      );
    } catch (err) {
      console.error(err);
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...assistantPlaceholder,
          content: '[Error: Failed to reach Amnesia backend. Please try again.]',
        };
        return updated;
      });
    } finally {
      setIsStreaming(false);
      inspector.refresh();
    }
  };

  const handleEndSession = async () => {
    setEnding(true);
    try {
      await endSessionApi(activeThreadId);
      toast.success('Session saved — extracting key facts into your Core Profile.');
      setTimeout(() => {
        inspector.refresh();
      }, SESSION_TEARDOWN_DELAY_MS);
    } catch (err) {
      toast.error(`Failed to end session: ${err.message}`);
    } finally {
      setEnding(false);
      setEndOpen(false);
    }
  };

  const handleDeleteSelectedMemories = async ({ episodicIds, profileItems }) => {
    try {
      await deleteSelectedMemories({ episodicIds, profileItems });
      await inspector.refresh();
      toast.success('Selected items removed from memory.');
    } catch (err) {
      toast.error(`Failed to delete selected items: ${err.message}`);
    }
  };

  const handlePurgeMemories = async () => {
    try {
      await purgeMemoriesApi();
      inspector.reset();
      setRetrievedEpisodes([]);
      toast.success('All stored memories purged.');
    } catch (err) {
      toast.error(`Purge failed: ${err.message}`);
    }
  };

  // List handlers (persisted in Postgres)
  const handleAddListItem = async (listType, text) => {
    try {
      const created = await addListItem(listType, text);
      if (listType === 'todo') setTodos((prev) => [...prev, created]);
      else setBucket((prev) => [...prev, created]);
    } catch (err) {
      toast.error(`Failed to add item: ${err.message}`);
    }
  };

  const handleToggleListItem = async (listType, item) => {
    const nextDone = !item.done;
    const setter = listType === 'todo' ? setTodos : setBucket;
    setter((prev) => prev.map((i) => (i.id === item.id ? { ...i, done: nextDone } : i)));
    try {
      await updateListItem(item.id, { done: nextDone });
    } catch (err) {
      setter((prev) => prev.map((i) => (i.id === item.id ? { ...i, done: item.done } : i)));
      toast.error(`Failed to update item: ${err.message}`);
    }
  };

  const handleDeleteListItem = async (listType, itemId) => {
    const setter = listType === 'todo' ? setTodos : setBucket;
    setter((prev) => prev.filter((i) => i.id !== itemId));
    try {
      await deleteListItem(itemId);
    } catch (err) {
      toast.error(`Failed to delete item: ${err.message}`);
      const refreshed = await getLists();
      setTodos(refreshed.todo || []);
      setBucket(refreshed.bucket || []);
    }
  };

  const openTodoCount = todos.filter((item) => !item.done).length;

  return (
    <div
      data-theme="journal"
      className="flex h-dvh overflow-hidden bg-background font-sans text-foreground"
    >
      <JournalDrawer
        open={drawerOpen}
        activeTab={drawerTab}
        setActiveTab={setDrawerTab}
        onClose={() => setDrawerOpen(false)}
        threads={threads}
        activeThreadId={activeThreadId}
        onSelectThread={handleSelectThread}
        onNewThread={handleNewThread}
        onDeleteThread={handleDeleteThread}
        coreProfile={inspector.coreProfile}
        allEpisodicMemories={inspector.allEpisodicMemories}
        retrievedEpisodes={retrievedEpisodes}
        onDeleteSelectedMemories={handleDeleteSelectedMemories}
        onPurgeMemories={handlePurgeMemories}
        onLogout={onLogout}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="relative z-30 flex h-16 shrink-0 items-center gap-2 border-b bg-card/90 px-3 backdrop-blur-xl sm:gap-3 sm:px-6">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setDrawerOpen(true)}
            className="journal-menu-button rounded-md p-2 text-foreground"
          >
            <Menu className="size-5" />
          </button>

          <div className="flex items-center gap-2.5">
            <PrismMark small />
            <span className="hidden text-sm font-semibold tracking-tight sm:inline">amnesia</span>
          </div>

          <span className="hidden h-4 w-px bg-border md:block" />
          <p className="hidden min-w-0 truncate text-xs text-muted-foreground md:block">
            {activeThread?.title ?? 'A fresh page'}
          </p>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            {/* To-do list */}
            <button
              type="button"
              aria-label="Open to-do list"
              aria-expanded={activeList === 'todo'}
              onClick={() => setActiveList(activeList === 'todo' ? null : 'todo')}
              className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
                activeList === 'todo'
                  ? 'border-primary/35 bg-journal-rose text-primary'
                  : 'bg-card hover:bg-secondary/60'
              }`}
            >
              <ListChecks className="size-4 text-primary" />
              <span className="hidden sm:inline">To-do</span>
              <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px]">
                {openTodoCount}
              </span>
            </button>

            {/* Bucket list */}
            <button
              type="button"
              aria-label="Open bucket list"
              aria-expanded={activeList === 'bucket'}
              onClick={() => setActiveList(activeList === 'bucket' ? null : 'bucket')}
              className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
                activeList === 'bucket'
                  ? 'border-journal-green/35 bg-accent-soft text-journal-green'
                  : 'bg-card hover:bg-secondary/60'
              }`}
            >
              <Flag className="size-4 text-journal-green" />
              <span className="hidden sm:inline">Bucket list</span>
            </button>

            {/* API Key / Connect GenPost */}
            <button
              type="button"
              aria-label="API Key and Connect GenPost"
              title="API Key / Connect GenPost"
              onClick={() => setApiModalOpen(true)}
              className="flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1.5 text-xs font-medium transition hover:border-primary/40 hover:bg-secondary/60"
            >
              <KeyRound className="size-3.5 text-primary" />
              <span className="hidden lg:inline">API Key</span>
            </button>

            {/* End Session (extract to Core Profile) */}
            <AlertDialog open={endOpen} onOpenChange={setEndOpen}>
              <AlertDialogTrigger
                render={
                  <button
                    type="button"
                    title="End session & extract memories to Core Profile"
                    className="journal-gloss flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-primary-foreground"
                  >
                    <Power className="size-3.5" />
                    <span className="hidden md:inline">Save memory</span>
                  </button>
                }
              />
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Save session to Core Profile?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This runs Amnesia&apos;s extraction &amp; contradiction-resolution pass on this
                    conversation to update your stored facts, preferences, and events.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={ending}>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleEndSession} disabled={ending}>
                    {ending ? 'Saving…' : 'Save & Extract'}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>

          {activeList && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setActiveList(null)} />
              <QuickList
                kind={activeList}
                items={activeList === 'todo' ? todos : bucket}
                onAdd={handleAddListItem}
                onToggle={handleToggleListItem}
                onDelete={handleDeleteListItem}
                onClose={() => setActiveList(null)}
              />
            </>
          )}
        </header>

        <JournalPage
          thread={activeThread}
          messages={messages}
          isStreaming={isStreaming}
          inputText={inputText}
          setInputText={setInputText}
          onSend={handleSendMessage}
          retrievedEpisodes={retrievedEpisodes}
          onOpenMemoryTab={() => {
            setDrawerTab('memory');
            setDrawerOpen(true);
          }}
        />
      </div>

      <ConnectGenPostModal
        open={apiModalOpen}
        onClose={() => setApiModalOpen(false)}
        apiKeyPrefix={authUser?.api_key_prefix}
        onKeyRegenerated={(prefix) =>
          setAuthUser((prev) => (typeof prev === 'object' ? { ...prev, api_key_prefix: prefix } : prev))
        }
      />

      <Toaster />
    </div>
  );
}
