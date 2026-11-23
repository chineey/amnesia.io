import { BookOpen, Palette, Square } from 'lucide-react';

const designs = [
  { id: 'mono', label: 'Mono', icon: Square },
  { id: 'folio', label: 'Folio', icon: BookOpen },
];

const nextDesign = {
  mono: 'folio',
  folio: 'mono',
};

const designLabels = {
  mono: 'Mono',
  folio: 'Folio',
};

export function DesignSwitcher({ theme, onChange, compact = false }) {
  const current = designs.some((d) => d.id === theme) ? theme : 'mono';

  if (compact) {
    const next = nextDesign[current];
    return (
      <button
        type="button"
        onClick={() => onChange(next)}
        aria-label={`Switch to ${designLabels[next]} design`}
        title={`Switch to ${designLabels[next]} design`}
        className="flex items-center gap-2 rounded-lg border bg-card px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition hover:border-accent hover:text-foreground"
      >
        <Palette className="size-4" />
        <span className="hidden sm:inline">{designLabels[current]}</span>
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label="Colour design"
      className="flex items-center gap-1 rounded-xl border bg-card p-1 shadow-soft"
    >
      {designs.map((design) => {
        const Icon = design.icon;
        const active = current === design.id;
        return (
          <button
            key={design.id}
            type="button"
            onClick={() => onChange(design.id)}
            aria-pressed={active}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              active
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Icon className="size-3.5" /> {design.label}
          </button>
        );
      })}
    </div>
  );
}
