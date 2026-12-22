import { FormEvent, useState } from 'react';
import { ArrowRight, Check, Eye, EyeOff, ListTodo, LockKeyhole, Mail } from 'lucide-react';
import { auth } from '@/lib/supabase';

type AuthMode = 'signin' | 'signup';

type AuthPanelProps = {
  initialError?: string;
};

function AuthPanel({ initialError }: AuthPanelProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState(initialError ?? '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isSignUp = mode === 'signup';

  const switchMode = (nextMode: AuthMode): void => {
    setMode(nextMode);
    setMessage('');
    setPassword('');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setMessage('');
    setIsSubmitting(true);

    try {
      const result = isSignUp
        ? await auth.signUp({ email: email.trim(), password })
        : await auth.signInWithPassword({ email: email.trim(), password });

      if (result.error) {
        setMessage(
          isSignUp
            ? 'We couldn’t create that account. Check your details and try again.'
            : 'That email and password combination isn’t recognised. Try again.',
        );
        return;
      }

      if (isSignUp && !result.data.session) {
        setMessage('Your account is ready. Check your inbox to confirm your email before signing in.');
      }
    } catch {
      setMessage('We couldn’t reach your account right now. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="app-shell auth-shell">
      <div className="ambient-glow ambient-glow-top" />
      <div className="ambient-glow ambient-glow-bottom" />

      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-brand">
          <div className="brand-mark" aria-hidden="true">
            <ListTodo size={24} strokeWidth={2.2} />
          </div>
          <span>My To-Do List</span>
        </div>

        <div className="auth-intro">
          <p className="eyebrow">A clearer day starts here</p>
          <h1 id="auth-title">{isSignUp ? 'Create your personal space.' : 'Welcome back.'}</h1>
          <p>
            {isSignUp
              ? 'Make an account to keep your tasks private and ready whenever you return.'
              : 'Sign in to pick up exactly where you left off.'}
          </p>
        </div>

        <div className="auth-tabs" role="tablist" aria-label="Account access">
          <button
            className={mode === 'signin' ? 'auth-tab is-active' : 'auth-tab'}
            type="button"
            role="tab"
            aria-selected={mode === 'signin'}
            onClick={() => switchMode('signin')}
          >
            Sign in
          </button>
          <button
            className={mode === 'signup' ? 'auth-tab is-active' : 'auth-tab'}
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            onClick={() => switchMode('signup')}
          >
            Create account
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label className="auth-label" htmlFor="email">Email address</label>
          <div className="auth-input-wrap">
            <Mail size={18} aria-hidden="true" />
            <input
              id="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </div>

          <label className="auth-label" htmlFor="password">Password</label>
          <div className="auth-input-wrap">
            <LockKeyhole size={18} aria-hidden="true" />
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 6 characters"
              minLength={6}
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              required
            />
            <button
              className="password-toggle"
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>

          {message && (
            <p className="auth-message" role="status">
              {message}
            </p>
          )}

          <button className="auth-submit" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'One moment…' : isSignUp ? 'Create my account' : 'Sign in to my list'}
            {!isSubmitting && <ArrowRight size={18} strokeWidth={2.4} aria-hidden="true" />}
          </button>
        </form>

        <div className="private-note">
          <span className="private-icon" aria-hidden="true"><Check size={15} strokeWidth={3} /></span>
          Your tasks are kept separate for this account on this device.
        </div>
      </section>
    </main>
  );
}

export default AuthPanel;
