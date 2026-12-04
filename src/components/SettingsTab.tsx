import React from 'react';
import { AppSettings, AuthUser, DeviceCacheStats } from '../types';
import { pickSpeechVoice } from '../utils/speechUtils';
import {
  Settings,
  Volume2,
  Sliders,
  RotateCcw,
  Download,
  User,
  Play,
  LogOut,
  Wifi,
  WifiOff,
  Database,
  Bell,
  HardDrive,
  Trash2,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import {
  getNotificationPermission,
  requestNotificationPermission,
  sendBrowserNotification,
  BrowserNotifPermission,
} from '../utils/notificationUtils';

interface SettingsTabProps {
  settings: AppSettings;
  onUpdateSettings: (newSettings: Partial<AppSettings>) => void;
  availableVoices: SpeechSynthesisVoice[];
  serverOnline: boolean;
  isNetworkOnline?: boolean;
  user?: AuthUser | null;
  isOwner?: boolean;
  hasSurveillanceAccess?: boolean;
  serverVerified?: boolean | null;
  cacheStats?: DeviceCacheStats | null;
  onOpenPlanModal?: () => void;
  onClearDeviceCache?: () => Promise<void>;
  onSendTestSurveillanceAlert?: () => void;
  onLogout?: () => void;
  onExportAllData: () => void;
  onResetAllData: () => void;
  onTestVoice?: (styleOverride?: 'human' | 'robotic') => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  onUpdateSettings,
  availableVoices,
  serverOnline,
  isNetworkOnline = true,
  user,
  isOwner = false,
  hasSurveillanceAccess = false,
  serverVerified = null,
  cacheStats = null,
  onOpenPlanModal,
  onClearDeviceCache,
  onSendTestSurveillanceAlert,
  onLogout,
  onExportAllData,
  onResetAllData,
  onTestVoice,
}) => {
  const [confirmingReset, setConfirmingReset] = React.useState(false);
  const [clearingCache, setClearingCache] = React.useState(false);
  const [notifPermission, setNotifPermission] = React.useState<BrowserNotifPermission>(() =>
    getNotificationPermission()
  );

  const handleRequestNotifications = async () => {
    const res = await requestNotificationPermission();
    setNotifPermission(res);
    if (res === 'granted') {
      sendBrowserNotification(
        'Luci · Alertas Ativos',
        'Vais receber lembretes de prazos, eventos da Agenda Google e sessões de foco.',
        'luci-test-notif'
      );
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 w-full space-y-6">
      {/* Top Banner */}
      <div className="bg-[#14171c] border border-[#262b33] rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-[#B4FF39]/10 border border-[#B4FF39]/20 flex items-center justify-center text-[#B4FF39]">
            <Settings className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-xl font-semibold text-[#E8ECEF]">Definições</h1>
            <p className="text-xs text-[#8A939E] mt-0.5">
              Personaliza a voz, preferências da conta, notificações e armazenamento local.
            </p>
          </div>
        </div>
      </div>

      {/* Firebase Account & Offline Sync Card */}
      {user && (
        <div className="bg-[#14171c] border border-[#262b33] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-full object-cover border border-[#B4FF39]/60 flex-shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-[#1b2230] border border-[#B4FF39]/40 flex items-center justify-center text-[#B4FF39] flex-shrink-0">
                <User className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-semibold text-[#E8ECEF] truncate">
                  {user.displayName}
                </span>
              </div>
              <p className="text-xs font-mono text-[#8A939E] truncate">{user.email}</p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-[11px] text-[#9AA4B0]">
                <span className="inline-flex items-center gap-1">
                  {isNetworkOnline ? (
                    <Wifi className="w-3.5 h-3.5 text-[#5cc8ff]" />
                  ) : (
                    <WifiOff className="w-3.5 h-3.5 text-[#ff7a6b]" />
                  )}
                  {isNetworkOnline ? 'Ligação online' : 'Modo offline'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Database className="w-3.5 h-3.5 text-[#B4FF39]" />
                  Cache IndexedDB local ativo
                </span>
                {serverVerified !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {serverVerified ? 'Sessão validada no servidor' : 'Validação local ativa'}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-[#2d3648] hover:border-[#ff7a6b]/50 text-xs font-medium text-[#E8ECEF] hover:text-[#ff7a6b] flex items-center justify-center gap-2 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Terminar sessão</span>
              </button>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Voice and Audio Settings */}
        <div className="bg-[#14171c] border border-[#262b33] rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#E8ECEF] flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-[#B4FF39]" />
            Voz & Áudio
          </h2>

          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                Voz de Síntese
              </label>
              <select
                value={settings.speechVoice}
                onChange={(e) => onUpdateSettings({ speechVoice: e.target.value })}
                className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
              >
                <option value="">
                  {settings.voiceStyle === 'human'
                    ? 'Automática (Voz Feminina Natural)'
                    : 'Automática (Sistema PT)'}
                </option>
                {availableVoices.map((v, i) => (
                  <option key={`${v.name}_${v.lang}_${i}`} value={v.name}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
              {!settings.speechVoice && availableVoices.length > 0 && (
                <p className="text-[11px] text-[#8A939E] mt-1 truncate">
                  Ativa:{' '}
                  {pickSpeechVoice(availableVoices, settings.voiceStyle || 'human')?.name ||
                    'Padrão do sistema'}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-mono text-[#8A939E] uppercase">
                  Estilo de Voz
                </label>
                {onTestVoice && (
                  <button
                    type="button"
                    onClick={() => onTestVoice(settings.voiceStyle)}
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-[#B4FF39] hover:text-[#d0ff78] transition-colors"
                  >
                    <Play className="w-3 h-3" />
                    Testar voz
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ voiceStyle: 'human' })}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-xs font-mono transition-colors ${
                    settings.voiceStyle === 'human'
                      ? 'bg-[#B4FF39] text-[#0D0F12] font-semibold border-[#B4FF39]'
                      : 'bg-[#0D0F12] border-[#262b33] text-[#8A939E] hover:text-[#E8ECEF]'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>Natural</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ voiceStyle: 'robotic' })}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-xs font-mono transition-colors ${
                    settings.voiceStyle === 'robotic'
                      ? 'bg-[#B4FF39] text-[#0D0F12] font-semibold border-[#B4FF39]'
                      : 'bg-[#0D0F12] border-[#262b33] text-[#8A939E] hover:text-[#E8ECEF]'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Clássica</span>
                </button>
              </div>
              <p className="text-[11px] text-[#8A939E] mt-1.5">
                {settings.voiceStyle === 'human'
                  ? 'Prioriza vozes naturais com entoação expressiva, ritmo fluido e pausas orgânicas.'
                  : 'Voz clara e uniforme padrão do dispositivo.'}
              </p>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-[11px] font-mono text-[#8A939E] uppercase">
                  Velocidade da Fala
                </label>
                <span className="text-xs font-mono text-[#B4FF39]">{settings.speechRate}x</span>
              </div>
              <input
                type="range"
                min="0.75"
                max="1.4"
                step="0.05"
                value={settings.speechRate}
                onChange={(e) => onUpdateSettings({ speechRate: parseFloat(e.target.value) })}
                className="w-full accent-[#B4FF39]"
              />
            </div>

            <div className="pt-2 border-t border-[#262b33] flex items-center justify-between">
              <div>
                <span className="text-xs font-medium text-[#E8ECEF] block">Falar sempre</span>
                <span className="text-[11px] text-[#8A939E]">
                  Ler respostas em voz alta automaticamente
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.autoSpeak}
                onChange={(e) => onUpdateSettings({ autoSpeak: e.target.checked })}
                className="w-4 h-4 accent-[#B4FF39] rounded"
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-medium text-[#E8ECEF] block">
                  Conversa Contínua (Mãos-Livres)
                </span>
                <span className="text-[11px] text-[#8A939E]">
                  Reativa o microfone após a Luci terminar de responder por voz
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.handsFree}
                onChange={(e) => onUpdateSettings({ handsFree: e.target.checked })}
                className="w-4 h-4 accent-[#B4FF39] rounded"
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-medium text-[#E8ECEF] block">Efeitos Sonoros</span>
                <span className="text-[11px] text-[#8A939E]">
                  Feedback sonoro subtil ao usar o microfone e enviar mensagens
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.soundEffects}
                onChange={(e) => onUpdateSettings({ soundEffects: e.target.checked })}
                className="w-4 h-4 accent-[#B4FF39] rounded"
              />
            </div>
          </div>
        </div>

        {/* Personality & Tone */}
        <div className="bg-[#14171c] border border-[#262b33] rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#E8ECEF] flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#B4FF39]" />
            Estilo & Preferências
          </h2>

          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                Tom de Resposta
              </label>
              <select
                value={settings.tone}
                onChange={(e) => onUpdateSettings({ tone: e.target.value as any })}
                className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
              >
                <option value="Direta e Eficiente">Direta e Eficiente</option>
                <option value="Criativa & Didática">Criativa e Didática</option>
                <option value="Técnica & Concisa">Técnica e Concisa</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                Nome do Utilizador
              </label>
              <input
                type="text"
                value={settings.userName}
                onChange={(e) => onUpdateSettings({ userName: e.target.value })}
                placeholder="Ex: Luciano"
                className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
              />
            </div>

            <div>
              <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                Tamanho da Esfera 3D
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['compact', 'normal', 'expanded'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onUpdateSettings({ orbMode: mode })}
                    className={`py-1.5 text-xs font-mono rounded-lg border transition-colors ${
                      settings.orbMode === mode
                        ? 'bg-[#B4FF39] text-[#0D0F12] font-semibold border-[#B4FF39]'
                        : 'bg-[#0D0F12] border-[#262b33] text-[#8A939E] hover:text-[#E8ECEF]'
                    }`}
                  >
                    {mode === 'compact' ? 'Compacto' : mode === 'normal' ? 'Normal' : 'Expandido'}
                  </button>
                ))}
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* Notifications & PWA Installability Card */}
      <div className="bg-[#14171c] border border-[#262b33] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-[#E8ECEF] flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#B4FF39]" />
            Alertas Proativos & Vigilância Offline (PWA)
          </h2>
          <p className="text-xs text-[#8A939E]">
            Recebe notificações locais e em segundo plano para prazos de tarefas{hasSurveillanceAccess ? ' e alertas de segurança online ou offline' : ''}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {notifPermission !== 'unsupported' && (
            notifPermission === 'granted' ? (
              <button
                type="button"
                onClick={() => {
                  if (hasSurveillanceAccess && onSendTestSurveillanceAlert) {
                    onSendTestSurveillanceAlert();
                  } else {
                    sendBrowserNotification(
                      'Luci · Teste de Alerta',
                      'As notificações estão ativas e funcionais neste dispositivo.',
                      'luci-manual-test'
                    );
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-[#B4FF39]/15 border border-[#B4FF39]/40 text-xs font-mono text-[#B4FF39] hover:bg-[#B4FF39]/25 transition-colors whitespace-nowrap"
              >
                Alertas Ativos · Testar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  void handleRequestNotifications();
                }}
                className="px-3.5 py-2 rounded-xl bg-[#1b1f26] border border-[#2d3648] hover:border-[#B4FF39] text-xs font-mono text-[#E8ECEF] hover:text-[#B4FF39] transition-colors whitespace-nowrap"
              >
                {notifPermission === 'denied'
                  ? 'Notificações Bloqueadas no Browser'
                  : 'Ativar Notificações'}
              </button>
            )
          )}
          <PWAInstallButton variant="settings" />
        </div>
      </div>

      {/* Per-Device Local Cache Card */}
      {user && cacheStats && (
        <div className="bg-[#14171c] border border-[#262b33] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="text-sm font-semibold text-[#E8ECEF] flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-[#5cc8ff]" />
              Cache Local deste Dispositivo
            </h2>
            <p className="text-xs font-mono text-[#8A939E] tabular-nums">
              {cacheStats.conversationsCount} conversas · {cacheStats.notesCount} notas · {cacheStats.memoriesCount} memórias
              {hasSurveillanceAccess ? ` · ${cacheStats.devicesCount} dispositivos · ${cacheStats.logsCount} logs` : ''}
              {cacheStats.queuedOfflineAlerts > 0 ? ` · ${cacheStats.queuedOfflineAlerts} alerta(s) offline por sincronizar` : ''}
            </p>
            <p className="text-[11px] text-[#68707c]">
              {cacheStats.lastSyncedAt
                ? `Última sincronização local: ${new Date(cacheStats.lastSyncedAt).toLocaleString('pt-PT')}`
                : 'A cache IndexedDB guarda os teus dados neste aparelho para resposta imediata e modo offline.'}
            </p>
          </div>
          {onClearDeviceCache && (
            <button
              type="button"
              disabled={clearingCache}
              onClick={async () => {
                setClearingCache(true);
                try {
                  await onClearDeviceCache();
                } finally {
                  setClearingCache(false);
                }
              }}
              className="px-3.5 py-2 rounded-xl bg-[#0D0F12] border border-[#262b33] hover:border-[#ff7a6b]/50 text-xs font-mono text-[#9AA4B0] hover:text-[#ff7a6b] flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{clearingCache ? 'A limpar...' : 'Limpar Cache Local'}</span>
            </button>
          )}
        </div>
      )}

      {/* Backup and Data Actions */}
      <div className="bg-[#14171c] border border-[#262b33] rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-[#E8ECEF]">Cópia de Segurança & Dados</h3>
          <p className="text-xs text-[#8A939E] mt-0.5">
            Exporte todo o histórico de conversas, notas e memórias para um ficheiro JSON único.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={onExportAllData}
            className="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-[#1b1f26] border border-[#262b33] text-xs font-mono text-[#E8ECEF] hover:border-[#8A939E] flex items-center justify-center gap-2 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Tudo
          </button>
          {confirmingReset ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetAllData();
                  setConfirmingReset(false);
                }}
                className="px-3 py-2 rounded-xl bg-[#ff7a6b] text-[#0D0F12] font-semibold text-xs font-mono"
              >
                Confirmar Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmingReset(false)}
                className="px-3 py-2 rounded-xl border border-[#262b33] text-xs font-mono text-[#8A939E] hover:text-[#E8ECEF]"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingReset(true)}
              className="flex-1 sm:flex-none px-4 py-2 rounded-xl border border-[#ff7a6b]/30 text-xs font-mono text-[#ff7a6b] hover:bg-[#ff7a6b]/10 flex items-center justify-center gap-2 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reiniciar Dados
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
