import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Icon } from './Icon';

export type AuthMode = 'login' | 'register';

interface AuthViewProps {
  mode: AuthMode;
  onChangeMode: (next: AuthMode) => void;
  onSuccess: (message: string) => void;
  onCancel: () => void;
  promptNotice?: string | null;
}

export const AuthView: React.FC<AuthViewProps> = ({
  mode,
  onChangeMode,
  onSuccess,
  onCancel,
  promptNotice,
}) => {
  const { login, register, loginWithGoogle, authLoading } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setErrorMsg(null);
  }, [mode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (mode === 'register') {
      if (name.trim().length < 2) {
        setErrorMsg('Please enter your full name (at least 2 characters).');
        return;
      }
      if (password.length < 8) {
        setErrorMsg('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }
      try {
        const created = await register(
          name.trim(),
          email.trim(),
          password,
          phone.trim() || undefined
        );
        onSuccess(`Welcome to Aura Stays, ${created.name}`);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to create account.');
      }
      return;
    }

    try {
      const signedIn = await login(email.trim(), password);
      onSuccess(`Welcome back, ${signedIn.name}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid email or password.');
    }
  };

  const handleGoogle = async () => {
    setErrorMsg(null);
    try {
      const signedIn = await loginWithGoogle();
      onSuccess(`Signed in as ${signedIn.name}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google sign-in could not be completed.');
    }
  };

  return (
    <section className="max-w-5xl mx-auto w-full px-4 sm:px-6 pt-6 pb-14">
      <div className="mb-4">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer py-1"
        >
          <Icon name="arrow_back" className="text-[16px]" />
          <span>Back to Explore</span>
        </button>
      </div>

      <div className="bg-surface-container-lowest rounded-3xl shadow-[0_16px_48px_-8px_rgba(27,27,30,0.08)] overflow-hidden grid grid-cols-1 lg:grid-cols-12 border border-outline-variant/30">
        {/* Left Editorial Sanctuary Panel */}
        <div className="lg:col-span-5 relative min-h-[220px] lg:min-h-[560px] bg-inverse-surface text-inverse-on-surface flex flex-col justify-between p-6 sm:p-8 overflow-hidden">
          <img
            src="/src/assets/images/kyoto_arashiyama_ryokan_1795933441711.jpg"
            alt="Kyoto ryokan courtyard"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-inverse-surface via-inverse-surface/65 to-inverse-surface/35"
          />

          <div className="relative z-10">
            <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary-fixed">
              Aura Select Membership
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold mt-2 leading-tight">
              {mode === 'login'
                ? 'Return to your curated Kyoto itineraries.'
                : 'Reserve heritage ryokans and private machiyas.'}
            </h1>
          </div>

          <ul className="relative z-10 space-y-3 mt-6 text-xs text-inverse-on-surface/90">
            <li className="flex items-start gap-2.5">
              <Icon name="verified_user" className="text-[18px] text-primary-fixed shrink-0" />
              <span>Instant booking confirmations &amp; itinerary receipts stored securely</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Icon name="favorite" className="text-[18px] text-primary-fixed shrink-0" />
              <span>Sync your saved sanctuaries and availability alerts across sessions</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Icon name="hot_tub" className="text-[18px] text-primary-fixed shrink-0" />
              <span>Priority private onsen slots &amp; seasonal kaiseki concierge notes</span>
            </li>
          </ul>
        </div>

        {/* Right Form Panel */}
        <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center">
          {/* Mode Switcher Tabs */}
          <div className="flex items-center gap-1 p-1 bg-surface-container rounded-xl w-fit mb-6">
            <button
              type="button"
              onClick={() => onChangeMode('login')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                mode === 'login'
                  ? 'bg-surface-container-lowest text-on-surface shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('register')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                mode === 'register'
                  ? 'bg-surface-container-lowest text-on-surface shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Create Account
            </button>
          </div>

          <h2 className="font-display text-2xl font-semibold text-on-surface">
            {mode === 'login' ? 'Sign in to Aura Stays' : 'Create your Aura Stays account'}
          </h2>
          <p className="text-xs text-on-surface-variant mt-1">
            {mode === 'login'
              ? 'Access your bookings, saved stays, and checkout.'
              : 'Join to confirm reservations and manage your Kyoto stays.'}
          </p>

          {promptNotice && (
            <div className="mt-4 bg-primary-fixed/35 border border-primary/25 text-on-surface px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2">
              <Icon name="info" className="text-[16px] text-primary shrink-0" />
              <span>{promptNotice}</span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="mt-4 bg-error-container text-on-error-container px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2"
            >
              <Icon name="error" className="text-[16px] shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
            {mode === 'register' && (
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">Full Name</span>
                <input
                  type="text"
                  required
                  autoComplete="name"
                  placeholder="Khushboo Varathe"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="bg-surface-container-low border border-outline-variant/50 rounded-xl px-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </label>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">Email Address</span>
              <input
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="bg-surface-container-low border border-outline-variant/50 rounded-xl px-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </label>

            {mode === 'register' && (
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">
                  Phone / WhatsApp Number (Optional)
                </span>
                <input
                  type="tel"
                  autoComplete="tel"
                  placeholder="+81 90-1234-5678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="bg-surface-container-low border border-outline-variant/50 rounded-xl px-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary"
                />
                <span className="text-[11px] text-on-surface-variant">
                  Used to send SMS or WhatsApp feedback links after your stay checkout.
                </span>
              </label>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">Password</span>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter your password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-surface-container-low border border-outline-variant/50 rounded-xl px-3.5 py-2.5 pr-10 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface p-1 cursor-pointer"
                >
                  <Icon
                    name={showPassword ? 'visibility_off' : 'visibility'}
                    className="text-[18px]"
                  />
                </button>
              </div>
            </label>

            {mode === 'register' && (
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">Confirm Password</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="bg-surface-container-low border border-outline-variant/50 rounded-xl px-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </label>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="mt-1 w-full bg-primary hover:bg-primary-container text-on-primary py-3 rounded-xl text-sm font-semibold shadow-md active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60"
            >
              {authLoading
                ? mode === 'login'
                  ? 'Signing in…'
                  : 'Creating account…'
                : mode === 'login'
                  ? 'Sign In'
                  : 'Create Account'}
            </button>
          </form>

          <div className="relative my-5 flex items-center">
            <div className="flex-grow border-t border-surface-container-high" />
            <span className="px-3 text-[11px] font-medium text-on-surface-variant">
              or continue with
            </span>
            <div className="flex-grow border-t border-surface-container-high" />
          </div>

          <button
            type="button"
            disabled={authLoading}
            onClick={() => void handleGoogle()}
            className="w-full py-2.5 px-4 rounded-xl border border-outline-variant/60 bg-surface-container-lowest hover:bg-surface-container-low text-on-surface text-xs font-semibold flex items-center justify-center gap-2.5 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="w-4 h-4">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>

          <p className="text-center text-xs text-on-surface-variant mt-5">
            {mode === 'login' ? (
              <>
                New to Aura Stays?{' '}
                <button
                  type="button"
                  onClick={() => onChangeMode('register')}
                  className="text-primary font-semibold hover:underline cursor-pointer"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => onChangeMode('login')}
                  className="text-primary font-semibold hover:underline cursor-pointer"
                >
                  Sign in
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    </section>
  );
};
