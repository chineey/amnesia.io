import { useState, useEffect } from 'react';
import { Database } from 'lucide-react';
import { Toaster } from '@/components/ui/sonner';
import { AppHeader } from '@/components/layout/AppHeader';
import { AuthGate } from '@/components/auth/AuthGate';
import { ChatPanel } from '@/components/chat/ChatPanel';
import { MemoryInspector } from '@/components/inspector/MemoryInspector';
import { useChat } from '@/hooks/useChat';
import { useMemoryInspector } from '@/hooks/useMemoryInspector';
import { endSession as endSessionApi, purgeMemories as purgeMemoriesApi } from '@/lib/api';
import { getToken, clearToken, getMe } from '@/lib/auth';
import { generateUUID } from '@/lib/utils';

const SESSION_TEARDOWN_DELAY_MS = 3500;
const THEME_KEY = 'amnesia_theme';
const VALID_THEMES = new Set(['mono', 'folio']);

function getInitialTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  return VALID_THEMES.has(saved) ? saved : 'mono';
}

export default function App() {
  // 'checking' | 'anonymous' | user object
  const [authUser, setAuthUser] = useState('checking');
  const [theme, setTheme] = useState(getInitialTheme);

  const handleThemeChange = (nextTheme) => {
    const valid = VALID_THEMES.has(nextTheme) ? nextTheme : 'mono';
    setTheme(valid);
    localStorage.setItem(THEME_KEY, valid);
  };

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
        data-theme={theme}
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
          theme={theme}
          onThemeChange={handleThemeChange}
          onAuthenticated={() => {
            getMe().then(setAuthUser).catch(() => setAuthUser('anonymous'));
          }}
        />
        <Toaster />
      </>
    );
  }

  return (
    <AuthenticatedApp
      authUser={authUser}
      onLogout={handleLogout}
      theme={theme}
      onThemeChange={handleThemeChange}
    />
  );
}

function AuthenticatedApp({ authUser, onLogout, theme, onThemeChange }) {
  const [sessionId, setSessionId] = useState(() => generateUUID());
  const [sessionCount, setSessionCount] = useState(1);
  const [mobileView, setMobileView] = useState('play'); // 'play' | 'inspect'
  const [inputText, setInputText] = useState('');
  const [highlighted, setHighlighted] = useState([]);

  const inspector = useMemoryInspector(sessionId);
  const chat = useChat({
    sessionId,
    onMetadata: inspector.setCoreProfile,
    onSettled: inspector.refresh,
  });

  const handleEndSession = async () => {
    await endSessionApi(sessionId);
    setTimeout(() => {
      setSessionId(generateUUID());
      setSessionCount((c) => c + 1);
      chat.resetChat();
      inspector.refresh();
    }, SESSION_TEARDOWN_DELAY_MS);
  };

  const handlePurgeMemories = async () => {
    await purgeMemoriesApi();
    chat.resetChat();
    inspector.reset();
  };

  return (
    <div data-theme={theme} className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      <AppHeader
        authUser={authUser}
        sessionCount={sessionCount}
        onEndSession={handleEndSession}
        onPurgeMemories={handlePurgeMemories}
        onLogout={onLogout}
        theme={theme}
        onThemeChange={onThemeChange}
      />

      <div className="flex shrink-0 gap-1 border-b p-2 md:hidden">
        {['play', 'inspect'].map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setMobileView(v)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-sm font-medium ${
              mobileView === v
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground'
            }`}
          >
            {v === 'inspect' && <Database className="size-3.5" />}
            {v === 'play' ? 'Playground' : 'Inspector'}
          </button>
        ))}
      </div>

      <main className="flex min-h-0 flex-1 flex-col md:grid md:grid-cols-[3fr_2fr]">
        <div
          className={`min-h-0 flex-1 md:border-r ${
            mobileView === 'play' ? 'flex flex-col' : 'hidden'
          } md:flex md:flex-col`}
        >
          <ChatPanel
            messages={chat.messages}
            isStreaming={chat.isStreaming}
            inputText={inputText}
            setInputText={setInputText}
            onSend={chat.sendMessage}
            retrievedEpisodes={chat.retrievedEpisodes}
            onHighlight={setHighlighted}
          />
        </div>
        <div
          className={`min-h-0 flex-1 ${
            mobileView === 'inspect' ? 'flex flex-col' : 'hidden'
          } md:flex md:flex-col`}
        >
          <MemoryInspector
            coreProfile={inspector.coreProfile}
            retrievedEpisodes={chat.retrievedEpisodes}
            tokenStats={chat.tokenStats}
            allEpisodicMemories={inspector.allEpisodicMemories}
            highlighted={highlighted}
          />
        </div>
      </main>

      <Toaster />
    </div>
  );
}
