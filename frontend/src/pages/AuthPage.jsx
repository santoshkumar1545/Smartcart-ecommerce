import { motion } from 'framer-motion';
import { ArrowRight, KeyRound, Lock, Mail, Sparkles, User } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function AuthPage() {
  const { login, register, googleLogin, isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'forgot'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);
  const googleBtnRef = useRef(null);

  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const hasGoogleConfig =
    Boolean(googleClientId) && !googleClientId.includes('your-google-client-id');

  useEffect(() => {
    if (isAuthenticated && user) {
      if (!user.is_profile_completed && user.role !== 'admin') {
        navigate('/complete-profile', { replace: true });
      } else {
        const dest = location.state?.from?.pathname || '/';
        navigate(dest, { replace: true });
      }
    }
  }, [isAuthenticated, user, navigate, location]);

  useEffect(() => {
    if (!hasGoogleConfig || mode === 'forgot') return undefined;

    const initGoogleButton = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return false;
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (response) => {
          try {
            const result = await googleLogin({ id_token: response.credential });
            toast.success('Signed in with Google');
            if (!result.fullUser?.is_profile_completed) {
              navigate('/complete-profile');
            } else {
              navigate('/');
            }
          } catch (err) {
            toast.error(err.response?.data?.detail || 'Google sign-in failed');
          }
        },
      });
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: googleBtnRef.current.offsetWidth || 360,
        text: 'continue_with',
      });
      return true;
    };

    if (initGoogleButton()) return undefined;
    const timer = setInterval(() => {
      if (initGoogleButton()) clearInterval(timer);
    }, 200);
    return () => clearInterval(timer);
  }, [hasGoogleConfig, googleClientId, googleLogin, navigate, mode]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === 'register') {
        const res = await register({ name, email, password });
        toast.success('Account created! Let us personalize your profile.');
        if (!res.fullUser?.is_profile_completed) {
          navigate('/complete-profile');
        } else {
          navigate('/');
        }
      } else if (mode === 'login') {
        const res = await login({ email, password });
        toast.success(`Welcome back, ${res.user.name.split(' ')[0]}!`);
        if (!res.fullUser?.is_profile_completed && res.user.role !== 'admin') {
          navigate('/complete-profile');
        } else {
          navigate(location.state?.from?.pathname || '/');
        }
      } else {
        await api.post('/auth/forgot-password', { email });
        setForgotSent(true);
        toast.success('Reset link sent if the account exists.');
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemoCustomer = () => {
    setMode('login');
    setEmail('aria@smartcart.com');
    setPassword('Shopper@1234');
  };

  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:items-center lg:py-16">
      {/* Editorial Pitch */}
      <motion.div
        initial={{ opacity: 0, x: -16 }}
        animate={{ opacity: 1, x: 0 }}
        className="hidden rounded-3xl bg-brand-900 p-10 text-white shadow-elevated lg:block"
      >
        <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-brand-100">
          <Sparkles className="h-3.5 w-3.5" />
          Personalized Smart Commerce
        </div>
        <h1 className="mt-6 font-display text-4xl font-semibold leading-tight">
          Shopping curated around your tastes, budget &amp; lifestyle.
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-brand-100/90">
          Sign in to unlock tailored product discovery, persistent cart &amp; wishlist syncing,
          Razorpay test-mode checkout, instant PDF GST invoices, and live order tracking.
        </p>

        <div className="mt-8 space-y-3 rounded-2xl bg-white/10 p-5 text-xs">
          <p className="font-bold uppercase tracking-wider text-brand-100">Quick Demo Credentials</p>
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-white">Shopper: aria@smartcart.com</p>
              <p className="text-brand-100/80">Password: Shopper@1234</p>
            </div>
            <button
              type="button"
              onClick={fillDemoCustomer}
              className="rounded-lg bg-white px-3 py-1.5 font-semibold text-brand-900 hover:bg-brand-50"
            >
              Use Demo
            </button>
          </div>
          <div className="border-t border-white/15 pt-2.5">
            <p className="font-semibold text-white">Admin Console: admin@smartcart.com</p>
            <p className="text-brand-100/80">
              Password: Admin@1234 ·{' '}
              <Link to="/admin/login" className="underline text-white">
                Open Admin Login
              </Link>
            </p>
          </div>
        </div>
      </motion.div>

      {/* Auth Form Card */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft sm:p-10"
      >
        {/* Mode tabs */}
        <div className="mb-7 flex rounded-2xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setForgotSent(false);
            }}
            className={`flex-1 rounded-xl py-2.5 text-sm font-semibold transition ${
              mode === 'login' ? 'bg-white text-ink shadow-sm' : 'text-slate-600 hover:text-ink'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setForgotSent(false);
            }}
            className={`flex-1 rounded-xl py-2.5 text-sm font-semibold transition ${
              mode === 'register' ? 'bg-white text-ink shadow-sm' : 'text-slate-600 hover:text-ink'
            }`}
          >
            Create Account
          </button>
        </div>

        <h2 className="font-display text-2xl font-bold text-ink">
          {mode === 'login' && 'Welcome back to SmartCart'}
          {mode === 'register' && 'Create your SmartCart account'}
          {mode === 'forgot' && 'Reset your password'}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          {mode === 'login' && 'Access your personalized storefront and order history.'}
          {mode === 'register' && 'Quick registration — customize your shopping preferences next.'}
          {mode === 'forgot' && 'We will email you a secure, time-limited password reset link.'}
        </p>

        {forgotSent && mode === 'forgot' ? (
          <div className="mt-6 rounded-2xl border border-brand-200 bg-brand-50 p-5 text-sm text-brand-900">
            <p className="font-semibold">Check your inbox</p>
            <p className="mt-1 text-xs leading-relaxed">
              If an account exists for <strong>{email}</strong>, we have dispatched a password
              reset link valid for 30 minutes.
            </p>
            <button
              type="button"
              onClick={() => setMode('login')}
              className="mt-4 text-xs font-bold text-brand-700 underline"
            >
              Return to Sign In
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'register' && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Full Name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Aria Sharma"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-3 pl-10 pr-4 text-sm focus:border-brand-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-3 pl-10 pr-4 text-sm focus:border-brand-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => setMode('forgot')}
                      className="text-xs font-semibold text-brand-700 hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-3 pl-10 pr-4 text-sm focus:border-brand-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-900 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
            >
              {submitting ? (
                'Please wait...'
              ) : (
                <>
                  {mode === 'login' && 'Sign In'}
                  {mode === 'register' && 'Create Account & Continue'}
                  {mode === 'forgot' && 'Send Reset Link'}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>

            {mode === 'forgot' && (
              <button
                type="button"
                onClick={() => setMode('login')}
                className="w-full text-center text-xs font-semibold text-slate-500 hover:text-ink"
              >
                Back to Sign In
              </button>
            )}
          </form>
        )}

        {mode !== 'forgot' && (
          <>
            <div className="my-6 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200" />
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">or</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>

            {hasGoogleConfig ? (
              <div ref={googleBtnRef} className="flex justify-center" />
            ) : (
              <button
                type="button"
                onClick={() =>
                  toast('Configure VITE_GOOGLE_CLIENT_ID & GOOGLE_CLIENT_ID in .env to enable Google OAuth 2.0.', {
                    icon: 'ℹ️',
                  })
                }
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <KeyRound className="h-4 w-4 text-brand-600" />
                Continue with Google
              </button>
            )}
          </>
        )}

        <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500 lg:hidden">
          <button type="button" onClick={fillDemoCustomer} className="font-semibold text-brand-700 underline">
            Fill Demo Shopper
          </button>
          <Link to="/admin/login" className="font-semibold text-slate-700 hover:underline">
            Admin Login
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
