import { useState } from 'react';
import { ArrowRight, Check, Copy, KeyRound, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { signup, login, setToken } from '@/lib/auth';

export function PrismMark({ small = false }) {
  return (
    <span className={`journal-prism ${small ? 'size-8 rounded-lg' : 'size-10 rounded-[10px]'}`}>
      <Sparkles className={small ? 'size-4' : 'size-5'} />
    </span>
  );
}

function ApiKeyReveal({ apiKey, onContinue }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(apiKey);
    setCopied(true);
    toast.success('API key copied to clipboard.');
  };

  return (
    <div className="journal-enter relative z-10 w-full max-w-md rounded-xl border bg-card p-8 shadow-soft">
      <div className="flex size-10 items-center justify-center rounded-lg bg-journal-rose text-primary">
        <KeyRound className="size-5" />
      </div>
      <h2 className="mt-4 text-xl font-semibold tracking-tight">Your Amnesia API key</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        Paste this into GenPost&apos;s Settings → Connect Amnesia (or any external app) to connect
        your memory DB. It&apos;s shown only once — you can always generate a new one later.
      </p>
      <div className="mt-5 rounded-lg border bg-background px-3.5 py-2.5 font-mono text-xs break-all text-foreground">
        {apiKey}
      </div>
      <div className="mt-5 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={handleCopy}
          className="flex w-full items-center justify-center gap-2 rounded-md border bg-background py-2.5 text-sm font-medium transition hover:border-primary"
        >
          {copied ? <Check className="size-4 text-journal-green" /> : <Copy className="size-4" />}
          {copied ? 'Copied' : 'Copy key'}
        </button>
        <button
          type="button"
          onClick={onContinue}
          className="journal-gloss flex w-full items-center justify-center gap-2 rounded-md py-2.5 text-sm font-medium text-primary-foreground"
        >
          Open my journal <ArrowRight className="size-4" />
        </button>
      </div>
    </div>
  );
}

function Field({ label, id, ...props }) {
  return (
    <label className="block" htmlFor={id}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <input
        id={id}
        {...props}
        className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
      />
    </label>
  );
}

export function AuthGate({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [revealedApiKey, setRevealedApiKey] = useState(null);
  const [pendingToken, setPendingToken] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        const data = await signup(email, password);
        setPendingToken(data.token);
        setRevealedApiKey(data.api_key);
      } else {
        const data = await login(email, password);
        setToken(data.token);
        onAuthenticated();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (revealedApiKey) {
    return (
      <div
        data-theme="journal"
        className="journal-grid relative grid h-dvh place-items-center overflow-y-auto bg-background p-6 text-foreground"
      >
        <div aria-hidden="true" className="journal-blob journal-blob-pink" />
        <div aria-hidden="true" className="journal-blob journal-blob-green" />
        <ApiKeyReveal
          apiKey={revealedApiKey}
          onContinue={() => {
            setToken(pendingToken);
            onAuthenticated();
          }}
        />
      </div>
    );
  }

  return (
    <div
      data-theme="journal"
      className="journal-grid relative grid h-dvh place-items-center overflow-y-auto bg-background p-4 text-foreground sm:p-6"
    >
      <div aria-hidden="true" className="journal-blob journal-blob-pink" />
      <div aria-hidden="true" className="journal-blob journal-blob-green" />

      <form
        onSubmit={handleSubmit}
        className="journal-enter relative z-10 w-full max-w-sm rounded-xl border bg-card p-6 shadow-soft sm:p-8"
      >
        <div className="flex items-center gap-2.5">
          <PrismMark small />
          <span className="text-base font-semibold tracking-tight">amnesia</span>
          <span className="ml-auto rounded-md bg-accent-soft px-2 py-0.5 text-[10px] font-medium text-journal-green">
            memory journal
          </span>
        </div>

        <h1 className="mt-6 text-2xl font-semibold tracking-tight">
          {mode === 'login' ? 'Welcome back.' : 'Create your journal.'}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          {mode === 'login'
            ? 'Sign in to your private journal and personal memory database.'
            : 'Store thoughts, tasks, and memories — and connect them via API key.'}
        </p>

        <div className="mt-6 space-y-3">
          <Field
            id="email"
            label="Email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Field
            id="password"
            label="Password"
            type="password"
            required
            minLength={8}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        {error && <p className="mt-3 text-xs text-destructive">{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="journal-gloss mt-6 flex w-full items-center justify-center gap-2 rounded-md py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          {submitting ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Sign up'}{' '}
          <ArrowRight className="size-4" />
        </button>

        <p className="mt-4 text-center text-xs text-muted-foreground">
          {mode === 'login' ? 'New here?' : 'Already have an account?'}{' '}
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'signup' : 'login');
              setError('');
            }}
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            {mode === 'login' ? 'Create account' : 'Sign in'}
          </button>
        </p>
      </form>
    </div>
  );
}
