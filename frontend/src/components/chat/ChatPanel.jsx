import { useEffect, useRef } from 'react';
import { ArrowUp, Bookmark, Database, Plug, Power } from 'lucide-react';
import { cn } from '@/lib/utils';

function WelcomeMessage() {
  return (
    <div className="max-w-[85%] rounded-2xl rounded-tl-md border bg-card px-4 py-3 text-sm leading-relaxed shadow-soft">
      <p>
        Hey! I&apos;m <span className="font-semibold">Amnesia</span> — chat with me about yourself,
        your work, or how you like to write, and I&apos;ll remember it across sessions.
      </p>
      <ul className="mt-2.5 space-y-1.5 text-xs text-muted-foreground">
        <li className="flex flex-wrap items-center gap-1.5">
          <span>• Check the</span>
          <span className="font-medium text-foreground">Memory Inspector</span>
          <span>anytime to see what I&apos;ve stored</span>
          <span className="inline-flex items-center gap-1 rounded-md border bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
            <Database className="size-3" /> Inspector
          </span>
        </li>
        <li className="flex flex-wrap items-center gap-1.5">
          <span>• Hit</span>
          <span className="font-medium text-foreground">End Session</span>
          <span>when you&apos;re done to save key facts to your Core Profile</span>
          <span className="inline-flex items-center gap-1 rounded-md bg-accent px-1.5 py-0.5 font-mono text-[10px] text-accent-foreground">
            <Power className="size-3" /> End Session
          </span>
        </li>
        <li className="flex flex-wrap items-center gap-1.5">
          <span>• Use</span>
          <span className="font-medium text-foreground">Connect GenPost</span>
          <span>in the header to link your API key</span>
          <span className="inline-flex items-center gap-1 rounded-md border bg-card px-1.5 py-0.5 font-mono text-[10px] text-foreground">
            <Plug className="size-3" /> Connect GenPost
          </span>
        </li>
      </ul>
    </div>
  );
}

export function ChatPanel({
  messages,
  isStreaming,
  inputText,
  setInputText,
  onSend,
  retrievedEpisodes = [],
  onHighlight,
  className,
}) {
  const endRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [inputText]);

  const send = () => {
    const trimmed = inputText.trim();
    if (!trimmed || isStreaming) return;
    onSend(trimmed);
    setInputText('');
  };

  return (
    <section className={cn('flex h-full min-h-0 flex-col', className)}>
      <div className="flex items-center justify-between border-b px-5 py-3">
        <h2 className="text-sm font-semibold">Playground</h2>
        <span className="font-mono text-xs text-muted-foreground">
          {isStreaming ? 'streaming · live' : 'memory · on'}
        </span>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-6">
        <WelcomeMessage />

        {messages.map((m, idx) => {
          const isLastAssistant = m.role === 'assistant' && idx === messages.length - 1;
          const showRecalled = isLastAssistant && !isStreaming && retrievedEpisodes.length > 0;

          if (m.role === 'user') {
            return (
              <div key={idx} className="flex justify-end">
                <p className="max-w-[80%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm text-primary-foreground whitespace-pre-wrap">
                  {m.content}
                </p>
              </div>
            );
          }

          return (
            <div key={idx} className="max-w-[85%]">
              <p className="text-sm leading-relaxed whitespace-pre-wrap">
                {m.content || (isLastAssistant && isStreaming ? '…' : '')}
              </p>
              {showRecalled && (
                <button
                  type="button"
                  onMouseEnter={() => onHighlight?.(retrievedEpisodes)}
                  onMouseLeave={() => onHighlight?.([])}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 font-mono text-[11px] text-accent transition hover:brightness-95"
                >
                  <Bookmark className="size-3" /> recalled {retrievedEpisodes.length}{' '}
                  {retrievedEpisodes.length === 1 ? 'memory' : 'memories'}
                </button>
              )}
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      <div className="p-4">
        <div className="flex items-end gap-2 rounded-2xl border bg-card p-2 shadow-soft focus-within:border-accent">
          <textarea
            ref={textareaRef}
            autoFocus
            rows={1}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              const isMobile =
                window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
              if (!isMobile && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder="Ask something, or tell me what to remember…"
            className="max-h-40 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm outline-none"
          />
          <button
            type="button"
            onClick={send}
            aria-label="Send"
            disabled={!inputText.trim() || isStreaming}
            className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground shadow-loud transition hover:brightness-105 disabled:opacity-40"
          >
            <ArrowUp className="size-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
