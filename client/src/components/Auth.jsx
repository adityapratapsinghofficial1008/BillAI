import React, { useState, useEffect, useRef } from 'react';
import { KeyRound, Mail, CheckCircle2, AlertCircle, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { apiFetch } from '../lib/api';

export default function Auth({ onLoginSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'forgot' | 'reset'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [verifyingToken, setVerifyingToken] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [canResendVerification, setCanResendVerification] = useState(false);
  const [resending, setResending] = useState(false);
  const verifyStarted = useRef(false);

  // Handle email verification links and password reset links.
  useEffect(() => {
    if (verifyStarted.current) return;
    verifyStarted.current = true;

    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    const reset = params.get('reset');

    if (reset) {
      setResetToken(reset);
      setMode('reset');
      return;
    }

    if (!token) return;

    setVerifyingToken(true);
    apiFetch(`/api/auth/verify?token=${encodeURIComponent(token)}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          setError(data.error);
        } else {
          setSuccessMsg(data.message || 'Email verified successfully! You can now log in.');
          setMode('login');
        }
      })
      .catch((err) => {
        setError('Failed to verify token: ' + err.message);
      })
      .finally(() => {
        setVerifyingToken(false);
        window.history.replaceState({}, document.title, '/');
      });
  }, []);

  const clearMessages = () => {
    setError('');
    setSuccessMsg('');
    setCanResendVerification(false);
  };

  const switchMode = (nextMode) => {
    clearMessages();
    setPassword('');
    setMode(nextMode);
  };

  const handleResendVerification = async () => {
    if (!email) {
      setError('Enter your email address first.');
      return;
    }

    setResending(true);
    clearMessages();

    try {
      const res = await apiFetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'Could not resend the verification email');

      setSuccessMsg(data.message || 'Verification email sent.');
      setCanResendVerification(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    clearMessages();
    setLoading(true);

    try {
      if (mode === 'forgot') {
        const res = await apiFetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Request failed');

        setSuccessMsg(
          data.message || 'If an account exists for that email, a reset link has been sent.'
        );
        setMode('login');
        return;
      }

      if (mode === 'reset') {
        const res = await apiFetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: resetToken, password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Password reset failed');

        window.history.replaceState({}, document.title, '/');
        setSuccessMsg(data.message || 'Password reset successfully.');
        setPassword('');
        if (data.token && data.user) onLoginSuccess(data.token, data.user);
        return;
      }

      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';

      const res = await apiFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (res.status === 403 && /verify/i.test(data.error || '')) {
          setCanResendVerification(true);
        }
        throw new Error(data.error || 'Request failed');
      }

      if (mode === 'register') {
        setSuccessMsg(
          data.message || 'Registration successful! Check your email for a verification link.'
        );
        setMode('login');
        setPassword('');
      } else {
        onLoginSuccess(data.token, data.user);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const title =
    mode === 'register'
      ? 'Register Admin Account'
      : mode === 'forgot'
      ? 'Reset your password'
      : mode === 'reset'
      ? 'Choose a new password'
      : 'Admin Sign In';

  const subtitle =
    mode === 'register'
      ? 'Create your multi-tenant admin account'
      : mode === 'forgot'
      ? 'We will email you a secure reset link'
      : mode === 'reset'
      ? 'Enter a new password for your BillAI account'
      : 'Access organization hierarchy & API token management';

  return (
    <div className="auth-container">
      <div className="auth-header" style={{ textAlign: 'center' }}>
        <h1 className="brand-logo-title">BillAI</h1>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 700, marginTop: '0.25rem' }}>{title}</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginTop: '0.25rem' }}>
          {subtitle}
        </p>
      </div>

      {verifyingToken && (
        <div className="alert-box alert-success">Verifying your email token...</div>
      )}

      {error && (
        <div className="alert-box alert-error" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {canResendVerification && (
        <button
          type="button"
          className="btn-secondary"
          onClick={handleResendVerification}
          disabled={resending}
          style={{ width: '100%', justifyContent: 'center', marginBottom: '1rem' }}
        >
          {resending ? 'Sending...' : 'Resend verification email'}
        </button>
      )}

      {successMsg && (
        <div className="alert-box alert-success" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <CheckCircle2 size={18} />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        {mode !== 'reset' && (
          <div className="form-group">
            <label>Email Address</label>
            <div style={{ position: 'relative' }}>
              <input
                type="email"
                required
                className="form-input"
                style={{ width: '100%', paddingLeft: '2.5rem' }}
                placeholder="admin@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Mail size={16} style={{ position: 'absolute', left: '0.8rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            </div>
          </div>
        )}

        {mode !== 'forgot' && (
          <div className="form-group">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <label>{mode === 'reset' ? 'New Password' : 'Password'}</label>
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: '0.8rem', color: 'var(--accent-cyan)' }}
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div style={{ position: 'relative' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                className="form-input"
                style={{ width: '100%', paddingLeft: '2.5rem', paddingRight: '2.5rem' }}
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <KeyRound size={16} style={{ position: 'absolute', left: '0.8rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={{
                  position: 'absolute',
                  right: '0.8rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  color: 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
        )}

        <button
          type="submit"
          className="btn-primary"
          style={{ width: '100%', justifyContent: 'center', marginTop: '1rem', padding: '0.75rem' }}
          disabled={loading}
        >
          {loading
            ? 'Processing...'
            : mode === 'register'
            ? 'Register Account'
            : mode === 'forgot'
            ? 'Send reset link'
            : mode === 'reset'
            ? 'Update password'
            : 'Sign In'}
          <ArrowRight size={16} />
        </button>
      </form>

      <div style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
        {mode === 'login' ? (
          <span>
            Don&apos;t have an admin account?{' '}
            <button
              style={{ background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer', fontWeight: 600, textDecoration: 'underline' }}
              onClick={() => switchMode('register')}
            >
              Register here
            </button>
          </span>
        ) : (
          <span>
            {mode === 'register' ? 'Already registered?' : 'Remembered your password?'}{' '}
            <button
              style={{ background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer', fontWeight: 600, textDecoration: 'underline' }}
              onClick={() => switchMode('login')}
            >
              Sign in
            </button>
          </span>
        )}
      </div>
    </div>
  );
}
