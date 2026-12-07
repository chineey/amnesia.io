import { useEffect, useRef } from 'react';
import {
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Brain,
  CalendarCheck,
  Lightbulb,
  Loader2,
  Sparkles,
  Sunrise,
} from 'lucide-react';

const STARTER_PROMPTS = [
  {
    icon: Sunrise,
    title: 'Daily reflection',
    text: 'Make sense of today, one thought at a time.',
    className: 'journal-prompt-pink',
    prompt: 'Help me reflect on a small good thing from today.',
  },
  {
    icon: Brain,
    title: 'Think it through',
    text: 'Untangle what is taking up mental space.',
    className: 'journal-prompt-green',
    prompt: 'I have a lot on my mind and want to talk it through.',
  },
  {
    icon: CalendarCheck,
    title: 'Weekly reset',
    text: 'Notice patterns and choose what comes next.',
    className: 'journal-prompt-grey',
    prompt: 'Help me review my week and choose one priority for next week.',
  },
];

export function JournalPage({
  thread,
  messages,
  isStreaming,
  inputText,
  setInputText,
  onSend,
  retrievedEpisodes = [],
  onOpenMemoryTab,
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
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [inputText]);

  const send = () => {
    const trimmed = inputText.trim();
    if (!trimmed || isStreaming) return;
    onSend(trimmed);
    setInputText('');
  };

  const waitingForFirstToken =
    isStreaming && messages.length > 0 && messages[messages.length - 1].role === 'assistant' && !messages[messages.length - 1].content;

  return (
    <div className="journal-grid relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <div aria-hidden="true" className="journal-blob journal-blob-pink" />
      <div aria-hidden="true" className="journal-blob journal-blob-green" />

      <div className="relative z-10 min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 sm:px-7 sm:py-8">
          {messages.length === 0 && (
            <div className="journal-enter pt-2 sm:pt-7">
              <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                <span className="journal-live-dot size-1.5 rounded-full bg-journal-green" /> Private memory journal
              </div>
              <h1 className="mt-4 max-w-xl text-3xl font-semibold leading-[1.12] tracking-[-0.035em] sm:text-4xl">
                Make sense of what&apos;s on your <span className="journal-gradient-text">mind.</span>
              </h1>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
                Chat about your day, ideas, or preferences — Amnesia stores what matters in your
                memory DB so you can inspect it or connect it via API key.
              </p>

              <div className="mt-7 grid gap-3 sm:grid-cols-3">
                {STARTER_PROMPTS.map((item, index) => {
                  const Icon = item.icon;
                  return (
                    <button
                      type="button"
                      key={item.title}
                      onClick={() => {
                        setInputText(item.prompt);
                        textareaRef.current?.focus();
                      }}
                      className={`journal-prompt ${item.className} group relative overflow-hidden border p-4 text-left`}
                      style={{ animationDelay: `${index * 70 + 80}ms` }}
                    >
                      <span className="flex items-center justify-between">
                        <Icon className="size-5" />
                        <ArrowUpRight className="size-3.5 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                      </span>
                      <span className="mt-4 block text-xs font-semibold">{item.title}</span>
                      <span className="mt-1.5 block text-[11px] leading-relaxed text-muted-foreground">
                        {item.text}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-7 flex items-center gap-3 text-[10px] text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                <Lightbulb className="size-3.5 text-primary" /> No perfect words needed
                <span className="h-px flex-1 bg-border" />
              </div>
            </div>
          )}

          {messages.length > 0 && (
            <div className="journal-enter mb-2 flex items-center gap-3 border-b pb-4">
              <span className="grid size-8 place-items-center rounded-md bg-secondary">
                <BookOpen className="size-4 text-primary" />
              </span>
              <div className="min-w-0">
                <p className="text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
                  Active journal entry
                </p>
                <h1 className="mt-0.5 truncate text-sm font-semibold">
                  {thread?.title || 'A fresh page'}
                </h1>
              </div>
            </div>
          )}

          {messages.map((message, idx) => {
            const isLastAssistant = message.role === 'assistant' && idx === messages.length - 1;
            if (isLastAssistant && waitingForFirstToken) return null;
            const showRecalled =
              isLastAssistant && !isStreaming && retrievedEpisodes.length > 0;

            return (
              <div
                key={message.id || idx}
                className={`journal-message flex gap-2.5 ${
                  message.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                {message.role === 'assistant' && (
                  <span className="journal-assistant-mark mt-0.5 grid size-7 shrink-0 place-items-center rounded-md">
                    <Sparkles className="size-3.5" />
                  </span>
                )}
                <div
                  className={`max-w-[88%] sm:max-w-[74%] ${
                    message.role === 'user' ? 'journal-user-bubble' : 'journal-ai-bubble'
                  }`}
                >
                  <p
                    className={`mb-1 text-[8px] font-semibold uppercase tracking-[0.16em] ${
                      message.role === 'user' ? 'text-primary' : 'text-journal-green'
                    }`}
                  >
                    {message.role === 'user' ? 'You' : 'Amnesia'}
                  </p>
                  <p className="whitespace-pre-wrap text-[13px] leading-6">{message.content}</p>
                  {showRecalled && (
                    <button
                      type="button"
                      onClick={onOpenMemoryTab}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-0.5 font-mono text-[10px] text-journal-green transition hover:brightness-95"
                    >
                      <Bookmark className="size-3" /> recalled {retrievedEpisodes.length}{' '}
                      {retrievedEpisodes.length === 1 ? 'memory' : 'memories'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {waitingForFirstToken && (
            <div className="journal-message flex items-start gap-2.5">
              <span className="journal-assistant-mark mt-0.5 grid size-7 shrink-0 place-items-center rounded-md">
                <Sparkles className="size-3.5" />
              </span>
              <div className="journal-ai-bubble flex items-center gap-3">
                <div className="flex gap-1" aria-label="Amnesia is typing">
                  <span className="journal-typing-dot" />
                  <span className="journal-typing-dot" />
                  <span className="journal-typing-dot" />
                </div>
                <span className="text-[10px] text-muted-foreground">Thinking…</span>
              </div>
            </div>
          )}

          <div ref={endRef} />
        </div>
      </div>

      {/* Bottom Composer */}
      <div className="relative z-20 shrink-0 px-4 pb-4 pt-2 sm:px-7 sm:pb-5">
        <form
          className="journal-composer mx-auto max-w-3xl border bg-card p-2 shadow-soft"
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          <div className="flex items-end gap-2">
            <textarea
              ref={textareaRef}
              autoFocus
              rows={1}
              aria-label="Journal message"
              value={inputText}
              onChange={(event) => setInputText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return;
                const isMobile =
                  window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
                if (!isMobile && !event.shiftKey) {
                  event.preventDefault();
                  send();
                }
              }}
              placeholder="Write a thought, question, or reflection…"
              className="max-h-36 min-h-10 flex-1 resize-none bg-transparent px-3 py-2.5 text-[13px] outline-none placeholder:text-muted-foreground/70"
            />
            <button
              type="submit"
              aria-label="Send journal message"
              disabled={!inputText.trim() || isStreaming}
              className="journal-gloss mb-0.5 mr-0.5 grid size-9 shrink-0 place-items-center rounded-md text-primary-foreground disabled:opacity-40"
            >
              {isStreaming ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ArrowUp className="size-4 stroke-[2.5]" />
              )}
            </button>
          </div>
          <div className="flex items-center justify-between border-t px-2 pb-0.5 pt-2">
            <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
              <Sparkles className="size-3 text-primary" /> Saved to your private memory DB
            </span>
            <span className="hidden text-[10px] text-muted-foreground md:inline">Enter to send</span>
          </div>
        </form>
      </div>
    </div>
  );
}
