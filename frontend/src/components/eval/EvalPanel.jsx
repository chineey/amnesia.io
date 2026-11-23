import { useMemo } from 'react';
import { Cpu, Play } from 'lucide-react';
import { Progress } from '@/components/ui/progress';

export function EvalPanel({ logs = [], running, progress = 0, onRun }) {
  const score = useMemo(() => {
    for (let i = logs.length - 1; i >= 0; i--) {
      const m = logs[i].match(/(\d+(?:\.\d+)?)\/10/);
      if (m) return `${m[1]}/10`;
    }
    return '—';
  }, [logs]);

  const statusLabel = running ? 'Running' : logs.length > 0 ? 'Complete' : 'Idle';

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Evaluation Harness</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Simulate a synthetic user journey across 5 sessions to measure personalization quality
            and memory decay.
          </p>
        </div>
        <button
          type="button"
          onClick={onRun}
          disabled={running}
          className="flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground shadow-loud transition hover:brightness-105 disabled:opacity-50"
        >
          <Play className="size-4" />
          {running ? 'Running simulation…' : 'Run 5-session suite'}
        </button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {[
          ['Personalization score', score],
          ['Progress', `${progress}%`],
          ['Status', statusLabel],
        ].map(([label, value], i) => (
          <div
            key={label}
            className={`rounded-xl border p-5 shadow-soft ${
              i === 0 ? 'bg-primary text-primary-foreground' : 'bg-card'
            }`}
          >
            <p
              className={`text-xs font-medium ${
                i === 0 ? 'text-primary-foreground/60' : 'text-muted-foreground'
              }`}
            >
              {label}
            </p>
            <p
              className={`mt-2 text-3xl font-semibold tracking-tight ${
                i === 0 ? 'text-accent' : ''
              }`}
            >
              {value}
            </p>
          </div>
        ))}
      </div>

      {running && (
        <div className="mt-4">
          <Progress value={progress} />
        </div>
      )}

      <div className="mt-6 overflow-hidden rounded-xl border bg-card shadow-soft">
        <div className="flex items-center justify-between border-b bg-secondary/60 px-4 py-2.5 text-xs text-muted-foreground">
          <span className="font-medium">Simulation Logs</span>
          <span className="font-mono">{logs.length} lines</span>
        </div>
        <div className="max-h-[52vh] min-h-[320px] overflow-y-auto p-4 font-mono text-xs">
          {logs.length === 0 ? (
            <div className="flex h-[280px] flex-col items-center justify-center text-center text-muted-foreground">
              <Cpu className="mb-3 size-8 opacity-40" />
              <span>Waiting to run synthetic simulation. Click &ldquo;Run 5-session suite&rdquo; above to begin.</span>
            </div>
          ) : (
            <div className="space-y-1.5">
              {logs.map((log, i) => (
                <pre
                  key={i}
                  className="border-b border-dashed border-border pb-1.5 whitespace-pre-wrap text-foreground"
                >
                  {log}
                </pre>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
