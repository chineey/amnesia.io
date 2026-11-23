import { useState, useEffect } from 'react';
import { Toaster } from '@/components/ui/sonner';
import { AppHeader } from '@/components/layout/AppHeader';
import { AuthGate } from '@/components/auth/AuthGate';
import { ChatPanel } from '@/components/chat/ChatPanel';
import { MemoryInspector } from '@/components/inspector/MemoryInspector';
import { EvalPanel } from '@/components/eval/EvalPanel';
import { useChat } from '@/hooks/useChat';
import { useMemoryInspector } from '@/hooks/useMemoryInspector';
import { useEvalRun } from '@/hooks/useEvalRun';
import { endSession as endSessionApi, purgeMemories as purgeMemoriesApi } from '@/lib/api';
import { getToken, clearToken, getMe } from '@/lib/auth';
import { generateUUID } from '@/lib/utils';

const SESSION_TEARDOWN_DELAY_MS = 3500;
const THEME_KEY = 'amnesia_theme';

export default function App() {
  // 'checking' | 'anonymous' | user object
  const [authUser, setAuthUser] = useState('checking');
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_KEY) || 'mono');

  const handleThemeChange = (nextTheme) => {
    setTheme(nextTheme);
    localStorage.setItem(THEME_KEY, nextTheme);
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
        className="flex h-screen items-center justify-center bg-background text-sm text-muted-foreground"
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
  const [tab, setTab] = useState('chat');
  const [mobileView, setMobileView] = useState('play'); // 'play' | 'inspect'
  const [inputText, setInputText] = useState('');
  const [highlighted, setHighlighted] = useState([]);

  const inspector = useMemoryInspector(sessionId);
  const chat = useChat({
    sessionId,
    onMetadata: inspector.setCoreProfile,
    onSettled: inspector.refresh,
  });
  const evalRun = useEvalRun({ onSettled: inspector.refresh });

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
    <div data-theme={theme} className="flex h-screen flex-col bg-background text-foreground">
      <AppHeader
        authUser={authUser}
        tab={tab}
        setTab={setTab}
        sessionCount={sessionCount}
        onEndSession={handleEndSession}
        onPurgeMemories={handlePurgeMemories}
        onLogout={onLogout}
        theme={theme}
        onThemeChange={onThemeChange}
      />

      {tab === 'chat' ? (
        <>
          <div className="flex gap-1 border-b p-2 md:hidden">
            {['play', 'inspect'].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setMobileView(v)}
                className={`flex-1 rounded-md py-1.5 text-sm font-medium ${
                  mobileView === v
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground'
                }`}
              >
                {v === 'play' ? 'Playground' : 'Inspector'}
              </button>
            ))}
          </div>

          <main className="grid min-h-0 flex-1 md:grid-cols-[3fr_2fr]">
            <div className={`min-h-0 md:border-r ${mobileView === 'play' ? 'block' : 'hidden'} md:block`}>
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
            <div className={`min-h-0 ${mobileView === 'inspect' ? 'block' : 'hidden'} md:block`}>
              <MemoryInspector
                coreProfile={inspector.coreProfile}
                retrievedEpisodes={chat.retrievedEpisodes}
                tokenStats={chat.tokenStats}
                allEpisodicMemories={inspector.allEpisodicMemories}
                highlighted={highlighted}
              />
            </div>
          </main>
        </>
      ) : (
        <main className="flex-1 overflow-y-auto">
          <EvalPanel
            logs={evalRun.logs}
            running={evalRun.running}
            progress={evalRun.progress}
            onRun={evalRun.run}
          />
        </main>
      )}

      <Toaster />
    </div>
  );
}
