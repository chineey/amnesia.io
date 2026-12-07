import { useState } from 'react';
import { Check, Flag, ListChecks, Plus, Trash2, X } from 'lucide-react';

export function QuickList({ kind, items, onAdd, onToggle, onDelete, onClose }) {
  const [value, setValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const isTodo = kind === 'todo';
  const completed = items.filter((item) => item.done).length;

  const handleAdd = async () => {
    const trimmed = value.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onAdd(kind, trimmed);
      setValue('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      className="journal-list-panel fixed right-4 top-[4.75rem] z-40 w-[calc(100vw-2rem)] max-w-sm overflow-hidden border bg-card shadow-soft"
      aria-label={isTodo ? 'To-do list' : 'Bucket list'}
    >
      <div className={`relative overflow-hidden border-b px-5 py-4 ${isTodo ? 'bg-journal-rose' : 'bg-accent-soft'}`}>
        <div className="relative flex items-center gap-3">
          <span
            className={`grid size-9 place-items-center rounded-md bg-card ${
              isTodo ? 'text-primary' : 'text-journal-green'
            }`}
          >
            {isTodo ? <ListChecks className="size-5" /> : <Flag className="size-5" />}
          </span>
          <div>
            <h2 className="text-sm font-semibold">{isTodo ? 'To-do list' : 'Bucket list'}</h2>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {completed} of {items.length} complete
            </p>
          </div>
          <button
            type="button"
            aria-label="Close list"
            onClick={onClose}
            className="ml-auto rounded-md p-1.5 text-muted-foreground transition hover:bg-card/70 hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      <div className="max-h-64 space-y-1 overflow-y-auto p-3">
        {items.map((item) => (
          <div
            key={item.id}
            className="journal-list-item group flex items-center gap-2 rounded-md px-2 py-2 hover:bg-secondary/70"
          >
            <button
              type="button"
              aria-label={`${item.done ? 'Mark incomplete' : 'Complete'}: ${item.text}`}
              aria-pressed={item.done}
              onClick={() => onToggle(kind, item)}
              className={`grid size-[18px] shrink-0 place-items-center rounded-[5px] border transition ${
                item.done
                  ? isTodo
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-journal-green bg-journal-green text-primary-foreground'
                  : 'border-muted-foreground/35 bg-background'
              }`}
            >
              {item.done && <Check className="size-3 stroke-[3]" />}
            </button>
            <span className={`flex-1 text-xs leading-relaxed ${item.done ? 'text-muted-foreground line-through' : ''}`}>
              {item.text}
            </span>
            <button
              type="button"
              aria-label={`Remove: ${item.text}`}
              onClick={() => onDelete(kind, item.id)}
              className="rounded p-1 text-muted-foreground opacity-60 transition hover:text-destructive sm:opacity-0 sm:focus:opacity-100 sm:group-hover:opacity-100"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ))}
        {!items.length && (
          <p className="py-8 text-center text-xs text-muted-foreground">
            {isTodo ? 'No tasks yet. Add one below.' : 'No ambitions yet. Add one below.'}
          </p>
        )}
      </div>

      <div className="border-t p-3">
        <div className="flex items-center gap-2 rounded-md border bg-background p-1.5 pl-3 focus-within:border-primary">
          <input
            aria-label={isTodo ? 'New to-do' : 'New bucket list item'}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                handleAdd();
              }
            }}
            placeholder={isTodo ? 'Add a task…' : 'Add an ambition…'}
            className="min-w-0 flex-1 bg-transparent text-xs outline-none"
          />
          <button
            type="button"
            aria-label="Add list item"
            disabled={!value.trim() || submitting}
            onClick={handleAdd}
            className={`grid size-7 shrink-0 place-items-center rounded-md text-primary-foreground transition disabled:opacity-40 ${
              isTodo ? 'bg-primary' : 'bg-journal-green'
            }`}
          >
            <Plus className="size-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
