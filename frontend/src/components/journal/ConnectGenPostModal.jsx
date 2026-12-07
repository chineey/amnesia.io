import { useState } from 'react';
import { Check, Copy, KeyRound, X } from 'lucide-react';
import { toast } from 'sonner';
import { regenerateApiKey } from '@/lib/auth';

export function ConnectGenPostModal({ open, onClose, apiKeyPrefix, onKeyRegenerated }) {
  const [newKey, setNewKey] = useState(null);
  const [regenerating, setRegenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleClose = () => {
    setNewKey(null);
    setCopied(false);
    onClose();
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      const data = await regenerateApiKey();
      setNewKey(data.api_key);
      setCopied(false);
      onKeyRegenerated?.(data.api_key.slice(-4));
    } catch (err) {
      toast.error(`Failed to regenerate key: ${err.message}`);
    } finally {
      setRegenerating(false);
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(newKey);
    setCopied(true);
    toast.success('API key copied to clipboard.');
  };

  return (
    <div
      className="journal-backdrop fixed inset-0 z-50 grid place-items-center bg-journal-ink/25 p-4 backdrop-blur-[2px]"
      onClick={handleClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="journal-enter w-full max-w-md rounded-xl border bg-card p-6 shadow-soft"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-lg bg-journal-rose text-primary">
              <KeyRound className="size-4" />
            </span>
            <div>
              <h3 className="text-base font-semibold">API Key · Connect GenPost</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Connect your personal memory database to GenPost or external apps.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="rounded-md p-1 text-muted-foreground hover:bg-secondary"
          >
            <X className="size-4" />
          </button>
        </div>

        <ul className="mt-5 space-y-2 text-xs text-foreground">
          {[
            'Shares your voice traits & topic-filtered memories',
            'Never leaks unrelated personal notes into drafts',
            'Revoke anytime by generating a fresh key',
          ].map((s) => (
            <li key={s} className="flex items-center gap-2">
              <Check className="size-3.5 text-journal-green" />
              {s}
            </li>
          ))}
        </ul>

        {newKey ? (
          <div className="mt-5">
            <span className="text-[11px] font-medium text-muted-foreground">
              Your new API key (shown once — copy it now)
            </span>
            <div className="mt-1.5 rounded-md border bg-background px-3 py-2 font-mono text-xs break-all text-foreground">
              {newKey}
            </div>
          </div>
        ) : (
          <p className="mt-5 rounded-md bg-secondary/60 px-3 py-2.5 text-xs text-muted-foreground">
            {apiKeyPrefix ? (
              <>
                Current active key ends in{' '}
                <span className="font-mono font-medium text-foreground">…{apiKeyPrefix}</span>.
                Generating a new key immediately invalidates the old one.
              </>
            ) : (
              'Generate an API key below to connect GenPost or other tools.'
            )}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-md px-4 py-2 text-xs font-medium text-muted-foreground hover:bg-secondary"
          >
            Close
          </button>
          {newKey ? (
            <button
              type="button"
              onClick={handleCopy}
              className="journal-gloss flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-medium text-primary-foreground"
            >
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              {copied ? 'Copied' : 'Copy key'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleRegenerate}
              disabled={regenerating}
              className="journal-gloss rounded-md px-4 py-2 text-xs font-medium text-primary-foreground disabled:opacity-50"
            >
              {regenerating ? 'Generating…' : 'Generate new key'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
