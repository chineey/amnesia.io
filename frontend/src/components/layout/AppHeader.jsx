import { useState } from 'react';
import { toast } from 'sonner';
import { Check, Copy, LogOut, Plug, Power, Trash2, X } from 'lucide-react';
import { Logo } from '@/components/auth/AuthGate';
import { DesignSwitcher } from '@/components/layout/DesignSwitcher';
import { regenerateApiKey } from '@/lib/auth';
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

function ConnectGenPostModal({ open, onClose, apiKeyPrefix }) {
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
      className="fixed inset-0 z-50 grid place-items-center bg-primary/40 p-4 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-soft"
      >
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-lg font-semibold">Connect GenPost</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Paste your Amnesia API key into GenPost&apos;s Settings → Connect Amnesia.
            </p>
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

        <ul className="mt-5 space-y-2 text-sm">
          {[
            'Read voice traits & topic-filtered memories',
            'Never leak off-topic facts into drafts',
            'Revoke anytime by generating a new key',
          ].map((s) => (
            <li key={s} className="flex items-center gap-2">
              <Check className="size-4 text-accent" />
              {s}
            </li>
          ))}
        </ul>

        {newKey ? (
          <div className="mt-5">
            <span className="text-xs font-medium text-muted-foreground">
              Your new API key (shown once — copy it now)
            </span>
            <div className="mt-1.5 rounded-lg border bg-background px-3 py-2 font-mono text-xs break-all text-foreground">
              {newKey}
            </div>
          </div>
        ) : (
          <p className="mt-5 text-xs text-muted-foreground">
            {apiKeyPrefix ? (
              <>
                Current active key ends in{' '}
                <span className="font-mono font-medium text-foreground">…{apiKeyPrefix}</span>.
                Lost it? Generate a new one below (this invalidates the old key).
              </>
            ) : (
              'Generate an API key below to connect GenPost.'
            )}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-secondary"
          >
            Close
          </button>
          {newKey ? (
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground shadow-loud"
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? 'Copied' : 'Copy key'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleRegenerate}
              disabled={regenerating}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground shadow-loud disabled:opacity-50"
            >
              {regenerating ? 'Generating…' : 'Generate new key'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function AppHeader({
  authUser,
  tab,
  setTab,
  sessionCount,
  onEndSession,
  onPurgeMemories,
  onLogout,
  theme,
  onThemeChange,
}) {
  const [genpostOpen, setGenpostOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const [purgeOpen, setPurgeOpen] = useState(false);
  const [ending, setEnding] = useState(false);
  const [purging, setPurging] = useState(false);

  const handleEndSession = async () => {
    setEnding(true);
    try {
      await onEndSession();
      toast.success('Session teardown triggered — your Core Profile will update in a few seconds.');
    } catch (err) {
      toast.error(`Failed to end session: ${err.message}`);
    } finally {
      setEnding(false);
      setEndOpen(false);
    }
  };

  const handlePurge = async () => {
    setPurging(true);
    try {
      await onPurgeMemories();
      toast.success('All memories purged.');
    } catch (err) {
      toast.error(`Purge failed: ${err.message}`);
    } finally {
      setPurging(false);
      setPurgeOpen(false);
    }
  };

  const hasKey = Boolean(authUser?.api_key_prefix);

  return (
    <header className="sticky top-0 z-20 border-b bg-background/80 backdrop-blur">
      <div className="flex h-14 items-center gap-2 px-4 md:gap-4 md:px-6">
        <div className="flex items-center gap-2 font-semibold">
          <Logo /> <span className="hidden sm:inline">Amnesia</span>
        </div>

        <nav className="flex rounded-lg bg-secondary p-1 text-sm">
          {['chat', 'eval'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-md px-3 py-1 font-medium transition ${
                tab === t ? 'bg-card shadow-soft text-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t === 'chat' ? 'Chat' : 'Evaluation'}
            </button>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <DesignSwitcher theme={theme} onChange={onThemeChange} compact />

          <button
            type="button"
            onClick={() => setGenpostOpen(true)}
            className="flex items-center gap-2 rounded-lg border bg-card px-3 py-1.5 text-sm font-medium transition hover:border-accent"
          >
            <span className={`size-2 rounded-full ${hasKey ? 'bg-success' : 'bg-muted-foreground/40'}`} />
            <Plug className="size-4" />
            <span className="hidden lg:inline">Connect GenPost</span>
          </button>

          <AlertDialog open={endOpen} onOpenChange={setEndOpen}>
            <AlertDialogTrigger
              render={
                <button
                  type="button"
                  title={`End Session ${sessionCount}`}
                  className="flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-accent-foreground shadow-loud transition hover:brightness-105"
                >
                  <Power className="size-3.5" />
                  <span className="hidden sm:inline">End Session {sessionCount}</span>
                </button>
              }
            />
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>End current session?</AlertDialogTitle>
                <AlertDialogDescription>
                  This runs the extraction &amp; contradiction-resolution pass to update your Core
                  Profile, then clears active working memory and starts a new session.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={ending}>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleEndSession} disabled={ending}>
                  {ending ? 'Ending…' : 'End Session'}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <AlertDialog open={purgeOpen} onOpenChange={setPurgeOpen}>
            <AlertDialogTrigger
              render={
                <button
                  type="button"
                  aria-label="Purge Memory"
                  title="Purge Memory"
                  className="rounded-lg p-2 text-muted-foreground transition hover:bg-secondary hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                </button>
              }
            />
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Purge all memory?</AlertDialogTitle>
                <AlertDialogDescription>
                  This permanently deletes every Core Profile entry and episodic memory stored for
                  this user. This cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={purging}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handlePurge}
                  disabled={purging}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {purging ? 'Purging…' : 'Purge Everything'}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <button
            type="button"
            onClick={onLogout}
            aria-label="Sign out"
            title="Sign out"
            className="rounded-lg p-2 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>

      <ConnectGenPostModal
        open={genpostOpen}
        onClose={() => setGenpostOpen(false)}
        apiKeyPrefix={authUser?.api_key_prefix}
      />
    </header>
  );
}
