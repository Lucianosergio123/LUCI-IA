import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, RefreshCw } from 'lucide-react';
import { getCurrentIdToken } from '../firebase';
import { OrbCanvas } from './OrbCanvas';

interface OtpVerificationStageProps {
  email: string;
  apiBase: string;
  onVerified: (otpToken: string) => void;
  onSwitchAccount: () => Promise<void> | void;
}

type StagePhase = 'input' | 'submitting' | 'losango' | 'orbita' | 'colapso' | 'orb';

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function maskEmailFallback(email: string): string {
  const trimmed = String(email || '').trim();
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 0) return 'o teu e-mail';
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1);
  return `${local.slice(0, Math.min(2, local.length))}•••@${domain}`;
}

export const OtpVerificationStage: React.FC<OtpVerificationStageProps> = ({
  email,
  apiBase,
  onVerified,
  onSwitchAccount,
}) => {
  const [digits, setDigits] = useState('');
  const [phase, setPhase] = useState<StagePhase>('input');
  const [maskedEmail, setMaskedEmail] = useState(() => maskEmailFallback(email));
  const [countdown, setCountdown] = useState(39);
  const [sendingCode, setSendingCode] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeCells, setShakeCells] = useState(false);
  const [popIndex, setPopIndex] = useState<number | null>(null);
  const [deliveryMode, setDeliveryMode] = useState<'email' | 'preview'>('email');
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [verifiedToken, setVerifiedToken] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const mountedRef = useRef(true);
  const completedRef = useRef(false);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimers();
    };
  }, []);

  const focusInput = useCallback(() => {
    if (phase === 'input') {
      inputRef.current?.focus();
    }
  }, [phase]);

  const requestOtpCode = useCallback(
    async (mode: 'initial' | 'resend') => {
      if (sendingCode) return;
      setSendingCode(true);
      setErrorMsg(null);
      try {
        const idToken = await getCurrentIdToken(true);
        if (!idToken) {
          throw new Error('Sessão inválida. Volta a iniciar sessão.');
        }
        const resp = await fetch(`${apiBase}/api/auth/otp/send`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ mode }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          if (typeof data?.retryAfterSeconds === 'number' && data.retryAfterSeconds > 0) {
            setCountdown(data.retryAfterSeconds);
          }
          throw new Error(data?.error || 'Não foi possível gerar o código de verificação.');
        }
        if (!mountedRef.current) return;
        if (typeof data?.maskedEmail === 'string' && data.maskedEmail) {
          setMaskedEmail(data.maskedEmail);
        }
        setCountdown(typeof data?.cooldownSeconds === 'number' ? data.cooldownSeconds : 39);
        setDeliveryMode(data?.deliveryMode === 'preview' ? 'preview' : 'email');
        setPreviewCode(typeof data?.previewCode === 'string' ? data.previewCode : null);
        setDigits('');
        setPhase('input');
        window.setTimeout(() => inputRef.current?.focus(), 60);
      } catch (err: any) {
        if (!mountedRef.current) return;
        setErrorMsg(err?.message || 'Erro ao enviar código.');
      } finally {
        if (mountedRef.current) setSendingCode(false);
      }
    },
    [apiBase, sendingCode]
  );

  useEffect(() => {
    requestOtpCode('initial');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (countdown <= 0 || phase !== 'input') return;
    const id = window.setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [countdown, phase]);

  const finishVerification = useCallback(
    (tokenToUse: string) => {
      if (completedRef.current) return;
      completedRef.current = true;
      onVerified(tokenToUse);
    },
    [onVerified]
  );

  const runSuccessChoreography = useCallback(
    (otpToken: string) => {
      setVerifiedToken(otpToken);
      setPhase('losango');

      const t1 = window.setTimeout(() => {
        if (mountedRef.current) setPhase('orbita');
      }, 360);

      const t2 = window.setTimeout(() => {
        if (mountedRef.current) setPhase('colapso');
      }, 920);

      const t3 = window.setTimeout(() => {
        if (mountedRef.current) setPhase('orb');
      }, 1220);

      const t4 = window.setTimeout(() => {
        if (mountedRef.current) finishVerification(otpToken);
      }, 2650);

      timersRef.current.push(t1, t2, t3, t4);
    },
    [finishVerification]
  );

  const verifyCode = useCallback(
    async (codeToVerify: string) => {
      if (phase !== 'input' || codeToVerify.length !== 4) return;
      setPhase('submitting');
      setErrorMsg(null);
      setShakeCells(false);

      try {
        const idToken = await getCurrentIdToken();
        if (!idToken) {
          throw new Error('Sessão expirada. Inicia sessão novamente.');
        }
        const resp = await fetch(`${apiBase}/api/auth/otp/verify`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ code: codeToVerify }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data?.verified || typeof data?.otpToken !== 'string') {
          const attemptsNote =
            typeof data?.attemptsLeft === 'number' && data.attemptsLeft > 0
              ? ` (${data.attemptsLeft} tentativas restantes)`
              : '';
          throw new Error(`${data?.error || 'Código incorreto.'}${attemptsNote}`);
        }

        if (!mountedRef.current) return;
        runSuccessChoreography(data.otpToken);
      } catch (err: any) {
        if (!mountedRef.current) return;
        setPhase('input');
        setShakeCells(true);
        setErrorMsg(err?.message || 'Código inválido.');
        window.setTimeout(() => {
          if (!mountedRef.current) return;
          setShakeCells(false);
          setDigits('');
          inputRef.current?.focus();
        }, 420);
      }
    },
    [apiBase, phase, runSuccessChoreography]
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (phase !== 'input') return;
    const cleaned = e.target.value.replace(/\D/g, '').slice(0, 4);
    if (cleaned.length > digits.length) {
      setPopIndex(cleaned.length - 1);
      window.setTimeout(() => setPopIndex(null), 260);
    }
    setErrorMsg(null);
    setDigits(cleaned);
    if (cleaned.length === 4) {
      verifyCode(cleaned);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && digits.length === 4 && phase === 'input') {
      e.preventDefault();
      verifyCode(digits);
    }
  };

  const gridClassNames = [
    'luci-otp-grid',
    phase === 'losango' || phase === 'orbita' || phase === 'colapso' ? 'losango' : '',
    phase === 'orbita' || phase === 'colapso' ? 'orbita' : '',
    phase === 'colapso' || phase === 'orb' ? 'colapso' : '',
    shakeCells ? 'tremer' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const isSuccess = phase === 'orb';
  const isAnimating =
    phase === 'losango' || phase === 'orbita' || phase === 'colapso' || phase === 'orb';

  return (
    <div className="relative overflow-hidden px-6 pt-7 pb-6">
      {/* Halo sutil superior */}
      <div
        className="pointer-events-none absolute -top-20 left-1/2 h-40 w-72 -translate-x-1/2 rounded-full opacity-35 blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(0,229,255,0.28) 0%, rgba(180,255,57,0.34) 60%, transparent 78%)',
        }}
      />

      {/* Marca centrada com a esfera 3D real da Luci e tipografia itálica em degradê */}
      <div className="relative z-10 flex items-center justify-center gap-1.5 mb-3.5">
        <OrbCanvas
          state={phase === 'submitting' || isAnimating ? 'thinking' : 'idle'}
          sizeVariant="mini"
          hideLabel
        />
        <span className="font-display italic font-semibold text-2xl tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-[#00E5FF] via-[#5AF5B8] to-[#B4FF39] pr-1">
          Luci
        </span>
      </div>

      {/* Título e subtítulo com morph suave */}
      <div className="relative z-10 mb-2 text-center">
        <h3 className="font-display text-[23px] font-medium tracking-tight text-[#F2F5F8] transition-all duration-300">
          {isSuccess ? (
            <>
              Verificado com{' '}
              <em className="italic font-semibold text-transparent bg-clip-text bg-gradient-to-r from-[#00E5FF] via-[#5AF5B8] to-[#B4FF39] pr-0.5">
                sucesso
              </em>
            </>
          ) : (
            <>
              Verificar{' '}
              <em className="italic font-semibold text-transparent bg-clip-text bg-gradient-to-r from-[#00E5FF] via-[#5AF5B8] to-[#B4FF39] pr-0.5">
                código
              </em>
            </>
          )}
        </h3>
        <p className="mt-1.5 text-xs text-[#9AA4B0] transition-all duration-300">
          {isSuccess ? (
            'A abrir a tua conversa com a Luci'
          ) : (
            <>
              Enviámos 4 dígitos para{' '}
              <span className="font-mono text-[#E8ECEF]">{maskedEmail}</span>
            </>
          )}
        </p>
      </div>

      {/* Palco da animação: 4 células -> losango -> órbita -> colapso -> esfera 3D da Luci */}
      <div
        className="luci-otp-stage cursor-text select-none"
        onClick={focusInput}
        role="group"
        aria-label="Código de verificação de 4 dígitos"
      >
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={4}
          value={digits}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          disabled={phase !== 'input'}
          aria-label="Introduz os 4 dígitos do código de verificação"
          className="sr-only"
        />

        {!isSuccess && (
          <div className={gridClassNames}>
            {[0, 1, 2, 3].map((idx) => {
              const char = digits[idx] || '';
              const isActive = phase === 'input' && idx === Math.min(digits.length, 3) && !char;
              const cellClass = [
                'luci-otp-cell',
                char ? 'cheia' : '',
                isActive ? 'ativa' : '',
                popIndex === idx ? 'pop' : '',
                shakeCells ? 'erro' : '',
              ]
                .filter(Boolean)
                .join(' ');
              return (
                <div key={idx} className={cellClass}>
                  {char}
                </div>
              );
            })}
          </div>
        )}

        {/* Esfera 3D com personalidade da Luci a nascer no centro após o colapso */}
        {isSuccess && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center animate-splash-reveal">
            <OrbCanvas state="speaking" sizeVariant="otp" hideLabel />
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="relative z-10 mb-3 flex items-start gap-2 rounded-xl border border-[#ff6b5e]/35 bg-[#ff6b5e]/10 p-2.5 text-xs text-[#ff9f94]">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#ff6b5e]" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Ação principal */}
      <button
        type="button"
        disabled={isSuccess ? false : phase !== 'input' || digits.length < 4 || sendingCode}
        onClick={() => {
          if (isSuccess && verifiedToken) {
            finishVerification(verifiedToken);
          } else {
            verifyCode(digits);
          }
        }}
        className="relative z-10 flex w-full items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-xl bg-[#B4FF39] py-2.5 text-sm font-semibold text-[#0D0F12] transition-all hover:bg-[#c5ff5e] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isSuccess ? (
          <>
            <span>Entrar na Luci</span>
            <ArrowRight className="h-4 w-4" />
          </>
        ) : phase === 'submitting' || isAnimating ? (
          <>
            <RefreshCw className="h-4 w-4 animate-spin" />
            <span>A verificar código...</span>
          </>
        ) : (
          <>
            <span>Confirmar código</span>
            <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>

      {/* Temporizador de reenvio e troca de conta */}
      {!isAnimating && (
        <div className="relative z-10 mt-3.5 flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            disabled={countdown > 0 || sendingCode || phase !== 'input'}
            onClick={() => requestOtpCode('resend')}
            className={`font-mono tabular-nums transition-colors ${
              countdown > 0 || sendingCode
                ? 'cursor-default text-[#68707c]'
                : 'text-[#7DD3FC] hover:text-[#B4FF39]'
            }`}
          >
            {sendingCode
              ? 'A enviar...'
              : countdown > 0
                ? `Reenviar em ${formatCountdown(countdown)}`
                : 'Reenviar código'}
          </button>

          <button
            type="button"
            onClick={() => onSwitchAccount()}
            className="font-mono text-[#8A939E] transition-colors hover:text-[#ff7a6b]"
          >
            Usar outra conta
          </button>
        </div>
      )}

      {/* Indicação discreta em modo de pré-visualização quando não há serviço SMTP/Resend configurado */}
      {!isAnimating && deliveryMode === 'preview' && previewCode && (
        <div className="relative z-10 mt-3 rounded-lg border border-[#7DD3FC]/25 bg-[#7DD3FC]/5 px-3 py-2 text-[11px] text-[#B7C4D0]">
          <span className="font-mono text-[#7DD3FC]">Pré-visualização local:</span>{' '}
          código gerado:{' '}
          <strong className="font-mono tracking-[0.18em] text-[#B4FF39] tabular-nums">
            {previewCode}
          </strong>
        </div>
      )}
    </div>
  );
};
