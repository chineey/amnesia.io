import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { cn } from '@/lib/utils';

const KINDS = ['all', 'fact', 'preference', 'event', 'episode'];

function formatRelativeTime(isoString) {
  if (!isoString) return 'stored';
  const ts = new Date(isoString).getTime();
  if (Number.isNaN(ts)) return 'stored';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export function MemoryInspector({
  coreProfile,
  retrievedEpisodes = [],
  tokenStats,
  allEpisodicMemories = [],
  highlighted = [],
  className,
}) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('all');

  const unifiedMemories = useMemo(() => {
    const items = [];
    const facts = coreProfile?.facts || [];
    const preferences = coreProfile?.preferences || [];
    const events = coreProfile?.events || [];

    facts.forEach((f, i) => {
      items.push({
        id: `fact-${i}`,
        kind: 'fact',
        source: f.category ? `profile · ${f.category}` : 'core profile',
        at: 'verified',
        text: f.content || '',
        score: typeof f.confidence === 'number' ? f.confidence : 1.0,
        rawText: f.content || '',
      });
    });

    preferences.forEach((p, i) => {
      items.push({
        id: `pref-${i}`,
        kind: 'preference',
        source: p.category ? `profile · ${p.category}` : 'core profile',
        at: 'verified',
        text: p.content || '',
        score: typeof p.confidence === 'number' ? p.confidence : 1.0,
        rawText: p.content || '',
      });
    });

    events.forEach((ev, i) => {
      items.push({
        id: `event-${i}`,
        kind: 'event',
        source: ev.category ? `profile · ${ev.category}` : 'core profile',
        at: 'verified',
        text: ev.content || '',
        score: typeof ev.confidence === 'number' ? ev.confidence : 1.0,
        rawText: ev.content || '',
      });
    });

    allEpisodicMemories.forEach((m) => {
      items.push({
        id: m.id,
        kind: 'episode',
        source: m.memory_type || 'episodic',
        at: formatRelativeTime(m.created_at),
        text: m.content || '',
        score: typeof m.confidence === 'number' ? m.confidence : 1.0,
        rawText: m.content || '',
      });
    });

    return items;
  }, [coreProfile, allEpisodicMemories]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return unifiedMemories.filter(
      (m) => (kind === 'all' || m.kind === kind) && (!q || m.text.toLowerCase().includes(q))
    );
  }, [unifiedMemories, kind, query]);

  const activeHighlights = highlighted.length > 0 ? highlighted : retrievedEpisodes;

  return (
    <section className={cn('flex h-full min-h-0 flex-col bg-secondary/40', className)}>
      <div className="flex items-center justify-between border-b px-5 py-3">
        <h2 className="text-sm font-semibold">Memory Inspector</h2>
        <div className="flex items-center gap-3 font-mono text-xs text-muted-foreground">
          {tokenStats && (
            <span title="Prompt token budget used">
              {tokenStats.total_used}/{tokenStats.total_cap} tok
            </span>
          )}
          <span>{unifiedMemories.length} stored</span>
        </div>
      </div>

      <div className="space-y-3 border-b px-5 py-3">
        <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-1.5">
          <Search className="size-4 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search memories"
            className="flex-1 bg-transparent text-sm outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize transition ${
                kind === k
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-card text-muted-foreground hover:text-foreground'
              }`}
            >
              {k}
            </button>
          ))}
        </div>
      </div>

      <ul className="flex-1 space-y-2 overflow-y-auto p-4">
        {filtered.map((m) => {
          const isHot =
            highlighted.length > 0
              ? highlighted.includes(m.rawText)
              : activeHighlights.includes(m.rawText);

          return (
            <li
              key={m.id}
              className={`rounded-xl border bg-card p-3.5 transition ${
                isHot ? 'border-accent shadow-loud' : 'shadow-soft'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {m.kind} · {m.source} · {m.at}
                </span>
                {isHot && (
                  <span className="rounded-full bg-accent-soft px-2 py-0.5 font-mono text-[10px] text-accent">
                    recalled
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-sm whitespace-pre-wrap break-words">{m.text}</p>
              <div className="mt-3 flex items-center gap-2">
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${Math.min(100, Math.max(0, m.score * 100))}%` }}
                  />
                </div>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {m.score.toFixed(2)}
                </span>
              </div>
            </li>
          );
        })}

        {filtered.length === 0 && (
          <p className="py-10 text-center text-sm text-muted-foreground">
            {unifiedMemories.length === 0 ? 'No memories stored yet.' : 'No memories match.'}
          </p>
        )}
      </ul>
    </section>
  );
}
