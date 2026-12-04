import React, { useEffect, useState } from 'react';
import {
  X,
  Mail,
  Lock,
  User as UserIcon,
  Eye,
  EyeOff,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { API_BASE } from '../config';
import {
  signInWithEmailPassword,
  registerWithEmailPassword,
  sendPasswordReset,
} from '../firebase';
import { OtpVerificationStage } from './OtpVerificationStage';

export type AuthModalView = 'login' | 'signup' | 'reset' | 'verify';

interface AuthModalProps {
  isOpen: boolean;
  initialView?: AuthModalView;
  pendingEmail?: string;
  onClose: () => void;
  onGoogleLogin: (rememberSession: boolean) => Promise<void>;
  onBeginOtpAuth: () => void;
  onRequireOtp: (email: string) => void;
  onOtpVerified: (otpToken: string) => void;
  onCancelOtp: (restoreView?: AuthModalView) => Promise<void> | void;
}

const REMEMBERED_EMAIL_KEY = 'luci_remembered_email';

function mapFirebaseAuthError(err: any): string {
  const code = String(err?.code || '');
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'E-mail ou palavra-passe incorretos.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'Já existe uma conta registada com este e-mail.';
  }
  if (code === 'auth/weak-password') {
    return 'A palavra-passe deve ter pelo menos 6 caracteres.';
  }
  if (code === 'auth/invalid-email') {
    return 'Formato de e-mail inválido.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Demasiadas tentativas seguidas. Aguarda alguns minutos.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'O login por e-mail/palavra-passe ainda precisa de ser ativado no Firebase (Authentication → Métodos de início de sessão). Podes entrar com Google abaixo.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Sem ligação à internet para autenticar neste momento.';
  }
  return err?.message || 'Não foi possível concluir a autenticação.';
}

async function storeBrowserPasswordCredential(
  email: string,
  password: string,
  displayName?: string
) {
  try {
    const win = window as any;
    if (
      typeof navigator !== 'undefined' &&
      navigator.credentials &&
      typeof navigator.credentials.store === 'function' &&
      typeof win.PasswordCredential === 'function'
    ) {
      const cred = new win.PasswordCredential({
        id: email,
        password,
        name: displayName || email,
      });
      await navigator.credentials.store(cred);
    }
  } catch {
    // Fallback to native browser form autocomplete detection
  }
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  initialView = 'login',
  pendingEmail = '',
  onClose,
  onGoogleLogin,
  onBeginOtpAuth,
  onRequireOtp,
  onOtpVerified,
  onCancelOtp,
}) => {
  const [view, setView] = useState<AuthModalView>(initialView);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberSession, setRememberSession] = useState(true);
  const [rememberEmail, setRememberEmail] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setView(initialView);
    setErrorMsg(null);
    setInfoMsg(null);
    setPassword('');
    setConfirmPassword('');
    try {
      const savedEmail = localStorage.getItem(REMEMBERED_EMAIL_KEY) || '';
      if (pendingEmail) {
        setEmail(pendingEmail);
      } else if (savedEmail) {
        setEmail(savedEmail);
        setRememberEmail(true);
      }
    } catch {}
  }, [isOpen, initialView, pendingEmail]);

  if (!isOpen) return null;

  const persistRememberedEmail = (targetEmail: string) => {
    try {
      if (rememberEmail && targetEmail.trim()) {
        localStorage.setItem(REMEMBERED_EMAIL_KEY, targetEmail.trim());
      } else {
        localStorage.removeItem(REMEMBERED_EMAIL_KEY);
      }
    } catch {}
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMsg('Preenche o e-mail e a palavra-passe.');
      return;
    }
    setBusy(true);
    try {
      const guardRes = await fetch(`${API_BASE}/api/auth/login-guard`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, action: 'check' }),
      }).catch(() => null);
      if (guardRes && guardRes.status === 429) {
        const guardData = await guardRes.json().catch(() => ({}));
        setErrorMsg(
          guardData?.error ||
            'Conta temporariamente bloqueada após várias tentativas falhadas. Aguarda alguns minutos.'
        );
        return;
      }

      onBeginOtpAuth();
      const cred = await signInWithEmailPassword(cleanEmail, password, rememberSession);
      fetch(`${API_BASE}/api/auth/login-guard`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, action: 'success' }),
      }).catch(() => {});
      persistRememberedEmail(cleanEmail);
      await storeBrowserPasswordCredential(
        cleanEmail,
        password,
        cred.user.displayName || undefined
      );
      setPassword('');
      setErrorMsg(null);
      setInfoMsg(null);
      onRequireOtp(cleanEmail);
      setView('verify');
    } catch (err: any) {
      await onCancelOtp('login');
      const code = String(err?.code || '');
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        const failRes = await fetch(`${API_BASE}/api/auth/login-guard`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, action: 'fail' }),
        }).catch(() => null);
        if (failRes && failRes.status === 429) {
          const failData = await failRes.json().catch(() => ({}));
          setErrorMsg(
            failData?.error ||
              'Demasiadas tentativas falhadas. Tenta novamente dentro de 15 minutos.'
          );
          return;
        }
      }
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const cleanEmail = email.trim();
    const cleanName = name.trim();
    if (!cleanName) {
      setErrorMsg('Indica o teu nome.');
      return;
    }
    if (!cleanEmail || !password) {
      setErrorMsg('Indica o teu e-mail e palavra-passe.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('A palavra-passe deve ter pelo menos 6 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('As palavras-passe não coincidem.');
      return;
    }
    setBusy(true);
    onBeginOtpAuth();
    try {
      await registerWithEmailPassword(cleanName, cleanEmail, password, rememberSession);
      persistRememberedEmail(cleanEmail);
      await storeBrowserPasswordCredential(cleanEmail, password, cleanName);
      setPassword('');
      setConfirmPassword('');
      setErrorMsg(null);
      setInfoMsg(null);
      onRequireOtp(cleanEmail);
      setView('verify');
    } catch (err) {
      await onCancelOtp('signup');
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Escreve o e-mail da conta para recuperar a palavra-passe.');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordReset(cleanEmail);
      setInfoMsg(
        `Se existir uma conta associada a ${cleanEmail}, receberás um e-mail com instruções para redefinir a palavra-passe.`
      );
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCloseModal = async () => {
    if (view === 'verify') {
      await onCancelOtp('login');
    }
    onClose();
  };

  const handleGoogleClick = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await onGoogleLogin(rememberSession);
      onClose();
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Autenticação Luci"
    >
      <div
        className={
          view === 'verify'
            ? 'relative w-full max-w-[400px] rounded-[26px] border border-white/12 bg-[linear-gradient(160deg,rgba(26,32,40,0.92),rgba(10,13,17,0.96))] backdrop-blur-xl shadow-[0_40px_90px_rgba(0,0,0,0.6)] overflow-hidden'
            : 'w-full max-w-md bg-[#111419] border border-[#262b33] rounded-2xl shadow-2xl overflow-hidden'
        }
      >
        {/* Header (compact floating close X when in OTP verification stage) */}
        {view !== 'verify' ? (
          <div className="px-6 pt-5 pb-4 border-b border-[#20252e] flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#E8ECEF]">
                {view === 'login'
                  ? 'Iniciar Sessão na Luci'
                  : view === 'signup'
                    ? 'Criar Conta Luci'
                    : 'Recuperar Palavra-passe'}
              </h2>
              <p className="text-xs text-[#8A939E] mt-0.5">
                {view === 'login'
                  ? 'Acede às tuas conversas, memórias e funcionalidades da tua conta.'
                  : view === 'signup'
                    ? 'Regista a tua conta pessoal com sincronização e cache local.'
                    : 'Recebe um link seguro para definir uma nova palavra-passe.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCloseModal}
              className="p-1.5 rounded-lg text-[#8A939E] hover:text-[#E8ECEF] hover:bg-[#1b1f26] transition-colors"
              aria-label="Fechar janela de autenticação"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleCloseModal}
            className="absolute right-4 top-4 z-20 p-1.5 rounded-lg text-[#8A939E] hover:text-[#E8ECEF] hover:bg-white/5 transition-colors"
            aria-label="Cancelar verificação e fechar"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {/* Mode Switcher */}
        {(view === 'login' || view === 'signup') && (
          <div className="px-6 pt-4">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0D0F12] border border-[#20252e]">
              <button
                type="button"
                onClick={() => {
                  setView('login');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                  view === 'login'
                    ? 'bg-[#1b1f26] text-[#B4FF39] border border-[#2a303c]'
                    : 'text-[#8A939E] hover:text-[#E8ECEF]'
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setView('signup');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                  view === 'signup'
                    ? 'bg-[#1b1f26] text-[#B4FF39] border border-[#2a303c]'
                    : 'text-[#8A939E] hover:text-[#E8ECEF]'
                }`}
              >
                Criar Conta
              </button>
            </div>
          </div>
        )}

        <div className={view === 'verify' ? '' : 'p-6 space-y-4'}>
          {errorMsg && view !== 'verify' && (
            <div className="p-3 rounded-xl bg-[#ff7a6b]/10 border border-[#ff7a6b]/35 flex items-start gap-2.5 text-xs text-[#ff9f94]">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-[#ff7a6b]" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && view !== 'verify' && (
            <div className="p-3 rounded-xl bg-[#B4FF39]/10 border border-[#B4FF39]/35 flex items-start gap-2.5 text-xs text-[#d9ff99]">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5 text-[#B4FF39]" />
              <span>{infoMsg}</span>
            </div>
          )}

          {view === 'login' && (
            <form onSubmit={handleEmailLogin} className="space-y-3.5" autoComplete="on">
              <div>
                <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1.5">
                  E-mail
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#8A939E] absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type="email"
                    name="username"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="o-teu-email@exemplo.com"
                    className="w-full bg-[#0D0F12] border border-[#262b33] rounded-xl pl-9 pr-3 py-2 text-sm text-[#E8ECEF] placeholder-[#68707c] focus:outline-none focus:border-[#B4FF39]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-mono text-[#8A939E] uppercase">
                    Palavra-passe
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setView('reset');
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className="text-[11px] font-mono text-[#5cc8ff] hover:text-[#B4FF39] transition-colors"
                  >
                    Esqueci-me da palavra-passe
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#8A939E] absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-[#0D0F12] border border-[#262b33] rounded-xl pl-9 pr-10 py-2 text-sm text-[#E8ECEF] placeholder-[#68707c] focus:outline-none focus:border-[#B4FF39]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-2 p-1 text-[#8A939E] hover:text-[#E8ECEF]"
                    aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-xs text-[#9AA4B0] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberSession}
                    onChange={(e) => setRememberSession(e.target.checked)}
                    className="w-4 h-4 accent-[#B4FF39] rounded"
                  />
                  <span>Manter sessão iniciada neste dispositivo</span>
                </label>

                <label className="flex items-center gap-2 text-xs text-[#9AA4B0] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberEmail}
                    onChange={(e) => setRememberEmail(e.target.checked)}
                    className="w-4 h-4 accent-[#B4FF39] rounded"
                  />
                  <span>Recordar e-mail neste dispositivo</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-[#B4FF39] hover:bg-[#c5ff5e] disabled:opacity-60 text-[#0D0F12] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <span>{busy ? 'A autenticar...' : 'Entrar'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {view === 'signup' && (
            <form onSubmit={handleSignup} className="space-y-3.5" autoComplete="on">
              <div>
                <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1.5">
                  Nome Completo
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-[#8A939E] absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type="text"
                    name="name"
                    autoComplete="name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="O teu nome"
                    className="w-full bg-[#0D0F12] border border-[#262b33] rounded-xl pl-9 pr-3 py-2 text-sm text-[#E8ECEF] placeholder-[#68707c] focus:outline-none focus:border-[#B4FF39]"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1.5">
                  E-mail
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#8A939E] absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type="email"
                    name="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="o-teu-email@exemplo.com"
                    className="w-full bg-[#0D0F12] border border-[#262b33] rounded-xl pl-9 pr-3 py-2 text-sm text-[#E8ECEF] placeholder-[#68707c] focus:outline-none focus:border-[#B4FF39]"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1.5">
                  Palavra-passe
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#8A939E] absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="new-password"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full bg-[#0D0F12] border border-[#262b33] rounded-xl pl-9 pr-10 py-2 text-sm text-[#E8ECEF] placeholder-[#68707c] focus:outline-none focus:border-[#B4FF39]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-2 p-1 text-[#8A939E] hover:text-[#E8ECEF]"
                    aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1.5">
                  Confirmar Palavra-passe
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#8A939E] absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="confirm-password"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repete a palavra-passe"
                    className="w-full bg-[#0D0F12] border border-[#262b33] rounded-xl pl-9 pr-3 py-2 text-sm text-[#E8ECEF] placeholder-[#68707c] focus:outline-none focus:border-[#B4FF39]"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#9AA4B0] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberSession}
                  onChange={(e) => setRememberSession(e.target.checked)}
                  className="w-4 h-4 accent-[#B4FF39] rounded"
                />
                <span>Manter sessão iniciada e guardar palavra-passe no browser</span>
              </label>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-[#B4FF39] hover:bg-[#c5ff5e] disabled:opacity-60 text-[#0D0F12] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <span>{busy ? 'A criar conta...' : 'Criar Conta'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {view === 'reset' && (
            <form onSubmit={handlePasswordReset} className="space-y-4">
              <div>
                <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1.5">
                  E-mail da conta
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#8A939E] absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="o-teu-email@exemplo.com"
                    className="w-full bg-[#0D0F12] border border-[#262b33] rounded-xl pl-9 pr-3 py-2 text-sm text-[#E8ECEF] placeholder-[#68707c] focus:outline-none focus:border-[#B4FF39]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-[#B4FF39] hover:bg-[#c5ff5e] disabled:opacity-60 text-[#0D0F12] text-sm font-semibold transition-colors"
              >
                {busy ? 'A enviar...' : 'Enviar E-mail de Recuperação'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setView('login');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className="w-full py-2 rounded-xl border border-[#262b33] text-xs font-mono text-[#9AA4B0] hover:text-[#E8ECEF] transition-colors"
              >
                Voltar ao Login
              </button>
            </form>
          )}

          {view === 'verify' && (
            <OtpVerificationStage
              email={email}
              apiBase={API_BASE}
              onVerified={(otpToken) => {
                onOtpVerified(otpToken);
                onClose();
              }}
              onSwitchAccount={async () => {
                await onCancelOtp('login');
                setErrorMsg(null);
                setInfoMsg(null);
                setView('login');
              }}
            />
          )}

          {(view === 'login' || view === 'signup') && (
            <>
              <div className="relative py-1 flex items-center">
                <div className="flex-grow border-t border-[#20252e]" />
                <span className="px-3 text-[10px] font-mono text-[#68707c] uppercase">ou</span>
                <div className="flex-grow border-t border-[#20252e]" />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleClick}
                className="w-full py-2.5 px-4 rounded-xl bg-[#161a22] border border-[#2d3648] hover:border-[#B4FF39] text-xs font-semibold text-[#E8ECEF] flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.3 14.8c-.2-.8-.4-1.6-.4-2.5s.1-1.7.4-2.5L1.6 7C.6 9 0 11.2 0 13.5s.6 4.5 1.6 6.5l3.7-2.8z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 21.4 7.4 24 12 24z"
                  />
                </svg>
                <span>Continuar com Google</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
