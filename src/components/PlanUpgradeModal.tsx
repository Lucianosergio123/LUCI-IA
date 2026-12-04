import React, { useState } from 'react';
import { X, ShieldCheck, Check, Bell, Camera, Lock, AlertCircle } from 'lucide-react';
import { API_BASE } from '../config';
import { getCurrentIdToken, updateAccountPlanInCloud } from '../firebase';
import { AuthUser, PlanStatus, UserPlan } from '../types';
import { writeDeviceCachePatch } from '../utils/deviceCache';

interface PlanUpgradeModalProps {
  isOpen: boolean;
  user: AuthUser | null;
  otpToken?: string;
  onClose: () => void;
  onRequireAuth: () => void;
  onPlanUpdated: (next: {
    plan: UserPlan;
    planStatus: PlanStatus;
    planToken: string;
  }) => void;
}

export const PlanUpgradeModal: React.FC<PlanUpgradeModalProps> = ({
  isOpen,
  user,
  otpToken = '',
  onClose,
  onRequireAuth,
  onPlanUpdated,
}) => {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  if (!isOpen) return null;

  const isProActive = Boolean(
    user && (user.role === 'owner' || (user.plan === 'pro' && user.planStatus !== 'inactive'))
  );

  const handleActivatePro = async () => {
    if (!user) {
      onClose();
      onRequireAuth();
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    try {
      const idToken = await getCurrentIdToken(true);
      if (!idToken) {
        setErrorMsg('Sessão expirada. Volta a iniciar sessão.');
        return;
      }

      const res = await fetch(`${API_BASE}/api/billing/checkout`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
          ...(otpToken ? { 'X-Luci-Otp-Token': otpToken } : {}),
        },
        body: JSON.stringify({ plan: 'pro' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error || 'Não foi possível iniciar a subscrição.');
        return;
      }

      const plan: UserPlan = data.plan === 'pro' ? 'pro' : 'pro';
      const planStatus: PlanStatus = data.planStatus === 'trial' ? 'trial' : 'active';
      const planReceipt = String(data.planReceipt || '');
      const planToken = String(data.planToken || '');

      if (user.emailVerified) {
        await updateAccountPlanInCloud(user.uid, plan, planStatus, planReceipt);
      } else {
        await writeDeviceCachePatch(user.uid, { plan, planStatus }).catch(() => {});
      }
      onPlanUpdated({ plan, planStatus, planToken });
      onClose();
    } catch {
      setErrorMsg('Falha de ligação ao ativar o plano Vigilância Pro.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelPro = async () => {
    if (!user) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const idToken = await getCurrentIdToken(true);
      if (idToken) {
        await fetch(`${API_BASE}/api/billing/cancel`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
        }).catch(() => {});
      }
      if (user.emailVerified) {
        await updateAccountPlanInCloud(user.uid, 'free', 'inactive', '');
      } else {
        await writeDeviceCachePatch(user.uid, { plan: 'free', planStatus: 'inactive' }).catch(() => {});
      }
      onPlanUpdated({ plan: 'free', planStatus: 'inactive', planToken: '' });
      setConfirmCancel(false);
      onClose();
    } catch {
      setErrorMsg('Não foi possível alterar o plano neste momento.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Planos Luci"
    >
      <div className="w-full max-w-2xl bg-[#111419] border border-[#262b33] rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto">
        <div className="px-6 pt-5 pb-4 border-b border-[#20252e] flex items-center justify-between">
          <div>
            <p className="text-[11px] font-mono text-[#B4FF39] uppercase tracking-wider">
              Subscrição & Segurança
            </p>
            <h2 className="font-display text-lg font-semibold text-[#E8ECEF] mt-0.5">
              Luci Vigilância Pro
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#8A939E] hover:text-[#E8ECEF] hover:bg-[#1b1f26]"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-[#ff7a6b]/10 border border-[#ff7a6b]/35 flex items-start gap-2.5 text-xs text-[#ff9f94]">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-[#ff7a6b]" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Free Plan */}
            <div className="bg-[#0D0F12] border border-[#262b33] rounded-xl p-5 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#E8ECEF]">Plano Gratuito</h3>
                  <span className="text-xs font-mono text-[#8A939E]">0 €</span>
                </div>
                <p className="text-xs text-[#8A939E] mt-1">
                  Assistente pessoal completo e armazenamento isolado por dispositivo.
                </p>

                <ul className="mt-4 space-y-2.5 text-xs text-[#C6CED8]">
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#5cc8ff] mt-0.5 flex-shrink-0" />
                    <span>Conversa natural e pesquisa na web</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#5cc8ff] mt-0.5 flex-shrink-0" />
                    <span>Memória pessoal e Notas & Tarefas com prazos</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#5cc8ff] mt-0.5 flex-shrink-0" />
                    <span>Leitura de embalagens e documentos por câmara</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#5cc8ff] mt-0.5 flex-shrink-0" />
                    <span>Cache local offline em cada dispositivo</span>
                  </li>
                </ul>
              </div>

              <div className="pt-2 border-t border-[#1e232c] text-[11px] font-mono text-[#8A939E]">
                {!isProActive ? 'Plano atual' : 'Incluído no plano Pro'}
              </div>
            </div>

            {/* Pro Plan */}
            <div className="bg-[#141914] border border-[#B4FF39]/45 rounded-xl p-5 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#B4FF39] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    Vigilância Pro
                  </h3>
                  <span className="text-xs font-mono font-semibold text-[#E8ECEF]">
                    9,90 € / mês
                  </span>
                </div>
                <p className="text-xs text-[#C6CED8] mt-1">
                  Monitorização ativa da casa, câmaras e alertas mesmo quando estiveres offline.
                </p>

                <ul className="mt-4 space-y-2.5 text-xs text-[#E8ECEF]">
                  <li className="flex items-start gap-2">
                    <Camera className="w-3.5 h-3.5 text-[#B4FF39] mt-0.5 flex-shrink-0" />
                    <span>Câmaras IP em tempo real, deteção de movimento e auditoria</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Lock className="w-3.5 h-3.5 text-[#B4FF39] mt-0.5 flex-shrink-0" />
                    <span>Controlo de portas, alarmes, luzes, clima e rotinas em cadeia</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Bell className="w-3.5 h-3.5 text-[#B4FF39] mt-0.5 flex-shrink-0" />
                    <span>Notificações de segurança online e offline com fila automática</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#B4FF39] mt-0.5 flex-shrink-0" />
                    <span>Comandos de voz e chat integrados para vigilância</span>
                  </li>
                </ul>
              </div>

              <div className="pt-2 border-t border-[#253025] space-y-2">
                {user?.role === 'owner' ? (
                  <p className="text-[11px] font-mono text-[#B4FF39]">
                    Acesso total incluído na conta do proprietário.
                  </p>
                ) : isProActive ? (
                  confirmCancel ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleCancelPro}
                        className="flex-1 py-2 rounded-lg bg-[#ff7a6b] text-[#0D0F12] text-xs font-semibold"
                      >
                        {busy ? 'A cancelar...' : 'Confirmar Cancelamento'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmCancel(false)}
                        className="px-3 py-2 rounded-lg border border-[#262b33] text-xs text-[#8A939E]"
                      >
                        Manter
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-[#4ade80]">Subscrição Ativa</span>
                      <button
                        type="button"
                        onClick={() => setConfirmCancel(true)}
                        className="px-3 py-1.5 rounded-lg border border-[#2d3648] text-[11px] font-mono text-[#9AA4B0] hover:text-[#ff7a6b] hover:border-[#ff7a6b]/40 transition-colors"
                      >
                        Alterar para Gratuito
                      </button>
                    </div>
                  )
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleActivatePro}
                    className="w-full py-2.5 rounded-xl bg-[#B4FF39] hover:bg-[#c5ff5e] disabled:opacity-60 text-[#0D0F12] text-xs font-semibold transition-colors"
                  >
                    {busy
                      ? 'A ativar...'
                      : !user
                        ? 'Iniciar Sessão para Subscrever'
                        : 'Ativar Plano Vigilância Pro'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
