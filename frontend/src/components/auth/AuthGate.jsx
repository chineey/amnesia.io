import { useState } from 'react';
import { ArrowRight, BrainCircuit, Check, Copy, KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { signup, login, setToken } from '@/lib/auth';
import { DesignSwitcher } from '@/components/layout/DesignSwitcher';

export function Logo() {
  return (
    <span className="grid size-7 place-items-center rounded-lg bg-accent text-accent-foreground">
      <BrainCircuit className="size-4" />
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
    <div className="w-full max-w-md rounded-2xl border bg-card p-8 shadow-soft">
      <div className="flex size-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
        <KeyRound className="size-5" />
      </div>
      <h2 className="mt-4 text-xl font-semibold tracking-tight">Your GenPost API key</h2>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Paste this into GenPost&apos;s Settings → Connect Amnesia to link your account. It&apos;s
        shown only once — if you lose it, you can generate a new one from Amnesia later.
      </p>
      <div className="mt-5 rounded-xl border bg-background px-3.5 py-2.5 font-mono text-xs break-all text-foreground">
        {apiKey}
      </div>
      <div className="mt-5 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={handleCopy}
          className="flex w-full items-center justify-center gap-2 rounded-lg border bg-background py-2.5 text-sm font-medium transition hover:border-accent"
        >
          {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}
          {copied ? 'Copied' : 'Copy key'}
        </button>
        <button
          type="button"
          onClick={onContinue}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent py-2.5 text-sm font-medium text-accent-foreground shadow-loud transition hover:brightness-105"
        >
          Continue to Amnesia <ArrowRight className="size-4" />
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
        className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none transition focus:border-accent focus:ring-2 focus:ring-ring/30"
      />
    </label>
  );
}

export function AuthGate({ onAuthenticated, theme, onThemeChange }) {
  const [mode, setMode] = useState('login'); // 'login' | 'signup'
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
      <div data-theme={theme} className="grid-paper relative flex h-dvh items-center justify-center overflow-y-auto bg-background p-4 text-foreground">
        <div className="absolute right-4 top-4 z-10 lg:right-6 lg:top-6">
          <DesignSwitcher theme={theme} onChange={onThemeChange} />
        </div>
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
    <div data-theme={theme} className="relative grid h-dvh overflow-y-auto bg-background text-foreground lg:grid-cols-2 lg:overflow-hidden">
      <div className="absolute right-4 top-4 z-10 lg:right-6 lg:top-6">
        <DesignSwitcher theme={theme} onChange={onThemeChange} />
      </div>

      <div className="relative hidden flex-col justify-between bg-primary p-12 text-primary-foreground lg:flex">
        <div className="flex items-center gap-2 font-semibold">
          <Logo /> Amnesia
        </div>
        <div>
          <h1 className="max-w-md text-5xl font-semibold leading-[1.05] tracking-tight">
            Chat that <span className="text-accent">remembers</span>. Memory you can see.
          </h1>
          <p className="mt-6 max-w-sm text-primary-foreground/60">
            Inspect, evaluate and manage every memory your assistant keeps — then sync it with the
            tools you use.
          </p>
        </div>
        <p className="font-mono text-xs text-primary-foreground/40">v0.4 · three-tier memory engine</p>
      </div>

      <div className="grid-paper flex items-center justify-center p-4 pt-16 sm:p-6 lg:pt-6">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-sm rounded-2xl border bg-card p-6 shadow-soft sm:p-8"
        >
          <div className="mb-6 flex items-center gap-2 font-semibold lg:hidden">
            <Logo /> Amnesia
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">
            {mode === 'login' ? 'Welcome back' : 'Create your account'}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === 'login'
              ? 'Sign in to your memory workspace.'
              : 'Sign up to get an API key you can connect to GenPost.'}
          </p>

          <div className="mt-6 space-y-3">
            <Field
              id="email"
              label="Email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@company.com"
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
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-accent py-2.5 text-sm font-medium text-accent-foreground shadow-loud transition hover:brightness-105 disabled:opacity-50"
          >
            {submitting ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Sign up'}{' '}
            <ArrowRight className="size-4" />
          </button>

          <p className="mt-4 text-center text-sm text-muted-foreground">
            {mode === 'login' ? 'New here?' : 'Have an account?'}{' '}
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
    </div>
  );
}
