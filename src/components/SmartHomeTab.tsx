import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HomeActionLog, SmartDevice, SmartDeviceType } from '../types';
import {
  Camera,
  DoorOpen,
  Lock,
  Unlock,
  Lightbulb,
  Thermometer,
  Shield,
  ShieldAlert,
  Plus,
  Settings2,
  Trash2,
  Video,
  Check,
  X,
  AlertTriangle,
  Wifi,
  WifiOff,
  Link2,
  LogOut,
  Moon,
  Home,
  Briefcase,
  Download,
  Filter,
  BellRing,
  Activity,
} from 'lucide-react';
import { exportHomeLogsCsv } from '../utils/exportUtils';
import { sanitizeSafeImageSrc, sanitizeSafeUrl } from '../utils/sanitize';

const DEVICE_TYPE_LABELS: Record<SmartDeviceType, string> = {
  door: 'Portas',
  camera: 'Câmaras',
  light: 'Luzes',
  climate: 'Clima',
  alarm: 'Alarme',
};

type LogDatePreset = 'all' | 'today' | '7d' | '30d' | 'custom';

function inferLogDeviceType(
  log: HomeActionLog,
  typeById: Map<string, SmartDeviceType>,
  typeByName: Map<string, SmartDeviceType>
): SmartDeviceType | 'other' {
  const byId = typeById.get(log.deviceId);
  if (byId) return byId;
  const byName = typeByName.get(log.deviceName.trim().toLowerCase());
  if (byName) return byName;
  const lower = log.deviceName.toLowerCase();
  if (lower.includes('porta') || lower.includes('portão') || lower.includes('portao')) return 'door';
  if (lower.includes('câmara') || lower.includes('camara') || lower.includes('camera')) return 'camera';
  if (lower.includes('luz') || lower.includes('ilumina')) return 'light';
  if (lower.includes('clima') || lower.includes('termost') || lower.includes('ac')) return 'climate';
  if (lower.includes('alarme') || lower.includes('perim')) return 'alarm';
  return 'other';
}

function toLocalDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

type RoutineId = 'sair_de_casa' | 'boa_noite' | 'cheguei_a_casa' | 'modo_trabalho';

interface SmartHomeTabProps {
  devices: SmartDevice[];
  logs: HomeActionLog[];
  onExecuteAction: (
    device: SmartDevice,
    action: string,
    value?: number
  ) => Promise<void>;
  onRunRoutine?: (routineId: RoutineId) => Promise<void>;
  onSaveDevice: (device: SmartDevice) => void;
  onDeleteDevice: (deviceId: string) => void;
  onAskLuciCommand: (prompt: string) => void;
  isNetworkOnline?: boolean;
  offlineAlertCount?: number;
  onTriggerTestAlert?: () => void;
  onToggleCameraMotion?: (device: SmartDevice) => void;
}

const CameraHudCanvas: React.FC<{ device: SmartDevice }> = ({ device }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString('pt-PT', { hour12: false })
  );

  useEffect(() => {
    const id = setInterval(() => {
      setClockText(new Date().toLocaleTimeString('pt-PT', { hour12: false }));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || device.streamUrl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let frameId = 0;
    let t = 0;

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Deep surveillance slate backdrop
      ctx.fillStyle = device.status === 'offline' ? '#090b0e' : '#0b1014';
      ctx.fillRect(0, 0, w, h);

      if (device.status === 'offline') {
        ctx.fillStyle = '#64748b';
        ctx.font = '12px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('SINAL DESATIVADO', w / 2, h / 2);
        return;
      }

      // Subtle architectural grid
      ctx.strokeStyle = 'rgba(180, 255, 57, 0.08)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Perspective horizon lines (courtyard / corridor wireframe)
      ctx.strokeStyle = 'rgba(92, 200, 255, 0.22)';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(w * 0.35, h * 0.42);
      ctx.lineTo(w * 0.65, h * 0.42);
      ctx.lineTo(w, h);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(180, 255, 57, 0.18)';
      ctx.strokeRect(w * 0.35, h * 0.18, w * 0.3, h * 0.24);

      // Scanning beam
      const scanY = ((t * 48) % (h + 24)) - 12;
      const grad = ctx.createLinearGradient(0, scanY - 10, 0, scanY + 10);
      grad.addColorStop(0, 'rgba(180, 255, 57, 0)');
      grad.addColorStop(0.5, 'rgba(180, 255, 57, 0.22)');
      grad.addColorStop(1, 'rgba(180, 255, 57, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, scanY - 10, w, 20);

      // Motion bounding reticle if motion detected
      if (device.motionDetected) {
        const bx = w * 0.45 + Math.sin(t * 2) * 14;
        const by = h * 0.46;
        ctx.strokeStyle = '#D97706';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx, by, 44, 58);
        ctx.fillStyle = '#D97706';
        ctx.font = '10px JetBrains Mono, monospace';
        ctx.textAlign = 'left';
        ctx.fillText('MOVIMENTO', bx, by - 5);
      }

      // Viewfinder corner brackets
      ctx.strokeStyle = 'rgba(232, 236, 239, 0.35)';
      ctx.lineWidth = 1.5;
      const c = 14;
      ctx.beginPath();
      ctx.moveTo(10, 10 + c);
      ctx.lineTo(10, 10);
      ctx.lineTo(10 + c, 10);
      ctx.moveTo(w - 10 - c, 10);
      ctx.lineTo(w - 10, 10);
      ctx.lineTo(w - 10, 10 + c);
      ctx.moveTo(10, h - 10 - c);
      ctx.lineTo(10, h - 10);
      ctx.lineTo(10 + c, h - 10);
      ctx.moveTo(w - 10 - c, h - 10);
      ctx.lineTo(w - 10, h - 10);
      ctx.lineTo(w - 10, h - 10 - c);
      ctx.stroke();

      t += 0.03;
      frameId = requestAnimationFrame(render);
    };

    frameId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frameId);
  }, [device.status, device.motionDetected, device.streamUrl]);

  const safeStreamUrl = sanitizeSafeImageSrc(device.streamUrl);

  return (
    <div className="relative w-full h-44 bg-[#090b0e] border border-[#262b33] rounded-lg overflow-hidden">
      {safeStreamUrl && device.status !== 'offline' ? (
        <img
          src={safeStreamUrl}
          alt={device.name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      ) : (
        <canvas ref={canvasRef} width={440} height={176} className="w-full h-full block" />
      )}

      {/* Top HUD Bar */}
      <div className="absolute top-2 left-2.5 right-2.5 flex items-center justify-between text-[11px] font-mono pointer-events-none">
        <span className="px-1.5 py-0.5 bg-[#0D0F12]/85 border border-[#262b33] rounded text-[#E8ECEF] tabular-nums">
          {device.room.toUpperCase()}
        </span>
        <span className="px-1.5 py-0.5 bg-[#0D0F12]/85 border border-[#262b33] rounded text-[#8A939E] tabular-nums">
          {clockText}
        </span>
      </div>

      {/* Bottom HUD Bar */}
      <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[11px] font-mono pointer-events-none">
        <span
          className={`px-1.5 py-0.5 rounded bg-[#0D0F12]/85 border ${
            device.status === 'recording'
              ? 'border-[#DC2626]/50 text-[#f87171]'
              : device.status === 'offline'
                ? 'border-[#262b33] text-[#8A939E]'
                : 'border-[#16A34A]/50 text-[#4ade80]'
          }`}
        >
          {device.status === 'recording'
            ? 'REC'
            : device.status === 'offline'
              ? 'OFFLINE'
              : 'LIVE'}
        </span>
        <span className="text-[10px] text-[#8A939E] bg-[#0D0F12]/85 px-1.5 py-0.5 rounded border border-[#262b33]">
          {safeStreamUrl ? 'STREAM IP' : 'PAINEL DIGITAL'}
        </span>
      </div>
    </div>
  );
};

export const SmartHomeTab: React.FC<SmartHomeTabProps> = ({
  devices,
  logs,
  onExecuteAction,
  onRunRoutine,
  onSaveDevice,
  onDeleteDevice,
  onAskLuciCommand,
  isNetworkOnline = true,
  offlineAlertCount = 0,
  onTriggerTestAlert,
  onToggleCameraMotion,
}) => {
  const [confirmingUnlockId, setConfirmingUnlockId] = useState<string | null>(null);
  const [confirmArrival, setConfirmArrival] = useState(false);
  const [busyRoutine, setBusyRoutine] = useState<RoutineId | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingDevice, setEditingDevice] = useState<SmartDevice | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const [newName, setNewName] = useState('');
  const [newRoom, setNewRoom] = useState('');
  const [newType, setNewType] = useState<SmartDeviceType>('door');
  const [newWebhook, setNewWebhook] = useState('');
  const [newStreamUrl, setNewStreamUrl] = useState('');

  const [logDeviceTypeFilter, setLogDeviceTypeFilter] = useState<'all' | SmartDeviceType>('all');
  const [logDatePreset, setLogDatePreset] = useState<LogDatePreset>('all');
  const [logCustomDate, setLogCustomDate] = useState<string>('');

  const filteredLogs = useMemo(() => {
    const typeById = new Map<string, SmartDeviceType>();
    const typeByName = new Map<string, SmartDeviceType>();
    for (const d of devices) {
      typeById.set(d.id, d.type);
      typeByName.set(d.name.trim().toLowerCase(), d.type);
    }

    const now = new Date();
    const todayKey = toLocalDateKey(now.toISOString());
    const nowMs = now.getTime();

    return logs
      .map((log) => ({
        log,
        deviceType: inferLogDeviceType(log, typeById, typeByName),
      }))
      .filter(({ log, deviceType }) => {
        if (logDeviceTypeFilter !== 'all' && deviceType !== logDeviceTypeFilter) {
          return false;
        }
        const logMs = Date.parse(log.createdAt);
        if (logDatePreset === 'today') {
          return toLocalDateKey(log.createdAt) === todayKey;
        }
        if (logDatePreset === '7d') {
          return !Number.isNaN(logMs) && logMs >= nowMs - 7 * 24 * 60 * 60 * 1000;
        }
        if (logDatePreset === '30d') {
          return !Number.isNaN(logMs) && logMs >= nowMs - 30 * 24 * 60 * 60 * 1000;
        }
        if (logDatePreset === 'custom' && logCustomDate) {
          return toLocalDateKey(log.createdAt) === logCustomDate;
        }
        return true;
      });
  }, [logs, devices, logDeviceTypeFilter, logDatePreset, logCustomDate]);

  const hasActiveLogFilters =
    logDeviceTypeFilter !== 'all' || logDatePreset !== 'all' || Boolean(logCustomDate);

  const doors = devices.filter((d) => d.type === 'door');
  const cameras = devices.filter((d) => d.type === 'camera');
  const environment = devices.filter((d) =>
    ['light', 'climate', 'alarm'].includes(d.type)
  );

  const lockedDoors = doors.filter((d) => d.status === 'locked').length;
  const activeCameras = cameras.filter((d) => d.status !== 'offline').length;
  const alarmDev = devices.find((d) => d.type === 'alarm');
  const climateDev = devices.find((d) => d.type === 'climate');

  const runAction = async (device: SmartDevice, action: string, value?: number) => {
    setBusyId(device.id);
    try {
      await onExecuteAction(device, action, value);
    } finally {
      setBusyId(null);
      setConfirmingUnlockId(null);
    }
  };

  const handleCreateDevice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newRoom.trim()) return;

    const cleanWebhook = newWebhook.trim() ? sanitizeSafeUrl(newWebhook.trim()) : '';
    const cleanStream = newStreamUrl.trim() ? sanitizeSafeUrl(newStreamUrl.trim()) : '';

    const defaultStatus =
      newType === 'door'
        ? 'locked'
        : newType === 'camera'
          ? 'online'
          : newType === 'alarm'
            ? 'armed'
            : 'off';

    const nowIso = new Date().toISOString();
    const created: SmartDevice = {
      id: `dev_${Date.now().toString(36)}`,
      name: newName.trim(),
      room: newRoom.trim(),
      type: newType,
      status: defaultStatus,
      ...(newType === 'door' ? { requiresPin: true, batteryLevel: 95 } : {}),
      ...(newType === 'camera' ? { motionDetected: false } : {}),
      ...(newType === 'climate' ? { temperature: 22 } : {}),
      ...(newType === 'light' ? { brightness: 80 } : {}),
      ...(cleanWebhook ? { webhookUrl: cleanWebhook } : {}),
      ...(cleanStream ? { streamUrl: cleanStream } : {}),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    onSaveDevice(created);
    setNewName('');
    setNewRoom('');
    setNewWebhook('');
    setNewStreamUrl('');
    setShowAddForm(false);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDevice) return;
    const cleanWebhook = editingDevice.webhookUrl?.trim()
      ? sanitizeSafeUrl(editingDevice.webhookUrl.trim())
      : '';
    const cleanStream = editingDevice.streamUrl?.trim()
      ? sanitizeSafeUrl(editingDevice.streamUrl.trim())
      : '';
    onSaveDevice({
      ...editingDevice,
      webhookUrl: cleanWebhook || undefined,
      streamUrl: cleanStream || undefined,
      updatedAt: new Date().toISOString(),
    });
    setEditingDevice(null);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 w-full space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#262b33]">
        <div>
          <p className="text-[11px] font-mono text-[#8A939E] uppercase tracking-wider">
            Residência / Domótica & Segurança
          </p>
          <h1 className="text-xl font-bold text-[#E8ECEF] mt-0.5">
            Centro de Controlo da Casa
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isNetworkOnline && (
            <span className="px-2.5 py-1.5 rounded-lg bg-[#D97706]/15 border border-[#D97706]/40 text-[11px] font-mono text-[#fbbf24] whitespace-nowrap">
              Modo Offline · Cache Local
            </span>
          )}
          {offlineAlertCount > 0 && (
            <span className="px-2.5 py-1.5 rounded-lg bg-[#38bdf8]/15 border border-[#38bdf8]/40 text-[11px] font-mono text-[#38bdf8] whitespace-nowrap tabular-nums">
              {offlineAlertCount} alerta(s) por sincronizar
            </span>
          )}
          {onTriggerTestAlert && (
            <button
              type="button"
              onClick={onTriggerTestAlert}
              className="px-3 py-2 rounded-lg bg-[#14171c] border border-[#262b33] hover:border-[#D97706] text-xs font-mono text-[#E8ECEF] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              title="Testar notificação de vigilância (funciona online e offline)"
            >
              <BellRing className="w-3.5 h-3.5 text-[#D97706]" />
              Testar Alerta
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              onAskLuciCommand('Faz um resumo completo do estado atual de toda a casa.')
            }
            className="px-3.5 py-2 rounded-lg bg-[#14171c] border border-[#262b33] hover:border-[#B4FF39] text-xs font-mono text-[#E8ECEF] whitespace-nowrap shrink-0 transition-colors"
          >
            Pedir diagnóstico à Luci
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="px-3.5 py-2 rounded-lg bg-[#B4FF39] text-[#0D0F12] font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-[#c6ff60] transition-colors"
          >
            <Plus className="w-4 h-4" />
            Adicionar Dispositivo
          </button>
        </div>
      </div>

      {/* Telemetry Summary Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#14171c] border border-[#262b33] rounded-xl p-4">
          <span className="text-[11px] font-mono text-[#8A939E] uppercase block">
            Portas Trancadas
          </span>
          <p className="text-2xl font-bold font-mono text-[#E8ECEF] mt-1 tabular-nums">
            {lockedDoors}/{doors.length}
          </p>
        </div>

        <div className="bg-[#14171c] border border-[#262b33] rounded-xl p-4">
          <span className="text-[11px] font-mono text-[#8A939E] uppercase block">
            Câmaras Ativas
          </span>
          <p className="text-2xl font-bold font-mono text-[#4ade80] mt-1 tabular-nums">
            {activeCameras}/{cameras.length}
          </p>
        </div>

        <div className="bg-[#14171c] border border-[#262b33] rounded-xl p-4">
          <span className="text-[11px] font-mono text-[#8A939E] uppercase block">
            Alarme Perimetral
          </span>
          <p
            className={`text-lg font-bold font-mono mt-1.5 ${
              alarmDev?.status === 'armed' ? 'text-[#4ade80]' : 'text-[#D97706]'
            }`}
          >
            {alarmDev?.status === 'armed' ? 'ARMADO' : 'DESARMADO'}
          </p>
        </div>

        <div className="bg-[#14171c] border border-[#262b33] rounded-xl p-4">
          <span className="text-[11px] font-mono text-[#8A939E] uppercase block">
            Climatização Interior
          </span>
          <p className="text-2xl font-bold font-mono text-[#E8ECEF] mt-1 tabular-nums">
            {typeof climateDev?.temperature === 'number'
              ? `${climateDev.temperature}°C`
              : '--°C'}
          </p>
        </div>
      </div>

      {/* Auditoria Proativa de Segurança */}
      {(() => {
        const auditIssues: Array<{ id: string; severity: 'high' | 'warn'; text: string }> = [];
        for (const d of devices) {
          if (d.type === 'door' && d.status === 'unlocked') {
            auditIssues.push({
              id: `${d.id}_unlock`,
              severity: 'high',
              text: `${d.name} (${d.room}) está destrancada.`,
            });
          }
          if (d.type === 'alarm' && d.status !== 'armed') {
            auditIssues.push({
              id: `${d.id}_disarm`,
              severity: 'warn',
              text: `${d.name} está desarmado neste momento.`,
            });
          }
          if (d.motionDetected) {
            auditIssues.push({
              id: `${d.id}_motion`,
              severity: 'high',
              text: `Movimento ativo detetado em ${d.name} (${d.room}).`,
            });
          }
          if (d.status === 'offline' && (d.type === 'camera' || d.type === 'door' || d.type === 'alarm')) {
            auditIssues.push({
              id: `${d.id}_offline`,
              severity: 'warn',
              text: `${d.name} está sem ligação (offline).`,
            });
          }
          if (typeof d.batteryLevel === 'number' && d.batteryLevel <= 20) {
            auditIssues.push({
              id: `${d.id}_bat`,
              severity: 'warn',
              text: `Bateria baixa em ${d.name} (${d.batteryLevel}%).`,
            });
          }
        }
        if (auditIssues.length === 0) return null;
        const hasPerimeterRisk = doors.some((d) => d.status === 'unlocked') || alarmDev?.status !== 'armed';
        return (
          <div className="bg-[#181416] border border-[#ff7a6b]/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#ff9f94] font-semibold">
                <AlertTriangle className="w-4 h-4 text-[#ff7a6b] flex-shrink-0" />
                Auditoria de Segurança ({auditIssues.length} alerta{auditIssues.length > 1 ? 's' : ''})
              </div>
              <ul className="space-y-0.5 text-xs text-[#E8ECEF]/90">
                {auditIssues.slice(0, 4).map((iss) => (
                  <li key={iss.id} className="truncate">
                    • {iss.text}
                  </li>
                ))}
              </ul>
            </div>
            {hasPerimeterRisk && onRunRoutine && (
              <button
                type="button"
                disabled={busyRoutine !== null}
                onClick={async () => {
                  setBusyRoutine('sair_de_casa');
                  try {
                    await onRunRoutine('sair_de_casa');
                  } finally {
                    setBusyRoutine(null);
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-[#ff7a6b] text-[#0D0F12] font-semibold text-xs whitespace-nowrap shrink-0 hover:bg-[#ff9488] transition-colors disabled:opacity-50"
              >
                {busyRoutine === 'sair_de_casa' ? 'A proteger…' : 'Trancar & Armar Tudo'}
              </button>
            )}
          </div>
        );
      })()}

      {/* Rotinas & Cenas em 1 Toque */}
      {onRunRoutine && (
        <div className="bg-[#14171c] border border-[#262b33] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h2 className="text-xs font-mono uppercase tracking-wider text-[#E8ECEF] font-semibold">
                Rotinas Rápidas em Cadeia
              </h2>
              <p className="text-[11px] text-[#8A939E] mt-0.5">
                Um toque ou comando de voz (&ldquo;Luci, vou sair&rdquo;) ajusta vários dispositivos de uma vez.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <button
              type="button"
              disabled={busyRoutine !== null}
              onClick={async () => {
                setBusyRoutine('sair_de_casa');
                try {
                  await onRunRoutine('sair_de_casa');
                } finally {
                  setBusyRoutine(null);
                }
              }}
              className="flex items-center gap-3 p-3 rounded-xl bg-[#0D0F12] border border-[#262b33] hover:border-[#B4FF39]/60 text-left transition-colors disabled:opacity-50"
            >
              <div className="w-9 h-9 rounded-lg bg-[#ff7a6b]/10 border border-[#ff7a6b]/30 flex items-center justify-center text-[#ff7a6b] shrink-0">
                <LogOut className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#E8ECEF]">
                  {busyRoutine === 'sair_de_casa' ? 'A executar…' : 'Vou Sair'}
                </p>
                <p className="text-[10px] font-mono text-[#8A939E] truncate">
                  Trancar, apagar, armar alarme
                </p>
              </div>
            </button>

            <button
              type="button"
              disabled={busyRoutine !== null}
              onClick={async () => {
                setBusyRoutine('boa_noite');
                try {
                  await onRunRoutine('boa_noite');
                } finally {
                  setBusyRoutine(null);
                }
              }}
              className="flex items-center gap-3 p-3 rounded-xl bg-[#0D0F12] border border-[#262b33] hover:border-[#B4FF39]/60 text-left transition-colors disabled:opacity-50"
            >
              <div className="w-9 h-9 rounded-lg bg-[#38bdf8]/10 border border-[#38bdf8]/30 flex items-center justify-center text-[#38bdf8] shrink-0">
                <Moon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#E8ECEF]">
                  {busyRoutine === 'boa_noite' ? 'A executar…' : 'Boa Noite'}
                </p>
                <p className="text-[10px] font-mono text-[#8A939E] truncate">
                  Fechar casa, armar, clima 21°C
                </p>
              </div>
            </button>

            {confirmArrival ? (
              <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#B4FF39]/10 border border-[#B4FF39]/50">
                <span className="text-[11px] font-mono text-[#E8ECEF]">Desarmar alarme?</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busyRoutine !== null}
                    onClick={async () => {
                      setBusyRoutine('cheguei_a_casa');
                      try {
                        await onRunRoutine('cheguei_a_casa');
                      } finally {
                        setBusyRoutine(null);
                        setConfirmArrival(false);
                      }
                    }}
                    className="px-2 py-1 rounded bg-[#B4FF39] text-[#0D0F12] text-[11px] font-semibold"
                  >
                    Sim
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmArrival(false)}
                    className="px-2 py-1 rounded border border-[#262b33] text-[11px] text-[#8A939E]"
                  >
                    Não
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={busyRoutine !== null}
                onClick={() => setConfirmArrival(true)}
                className="flex items-center gap-3 p-3 rounded-xl bg-[#0D0F12] border border-[#262b33] hover:border-[#B4FF39]/60 text-left transition-colors disabled:opacity-50"
              >
                <div className="w-9 h-9 rounded-lg bg-[#B4FF39]/10 border border-[#B4FF39]/30 flex items-center justify-center text-[#B4FF39] shrink-0">
                  <Home className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#E8ECEF]">
                    {busyRoutine === 'cheguei_a_casa' ? 'A executar…' : 'Cheguei a Casa'}
                  </p>
                  <p className="text-[10px] font-mono text-[#8A939E] truncate">
                    Desarmar, luzes e clima
                  </p>
                </div>
              </button>
            )}

            <button
              type="button"
              disabled={busyRoutine !== null}
              onClick={async () => {
                setBusyRoutine('modo_trabalho');
                try {
                  await onRunRoutine('modo_trabalho');
                } finally {
                  setBusyRoutine(null);
                }
              }}
              className="flex items-center gap-3 p-3 rounded-xl bg-[#0D0F12] border border-[#262b33] hover:border-[#B4FF39]/60 text-left transition-colors disabled:opacity-50"
            >
              <div className="w-9 h-9 rounded-lg bg-[#a78bfa]/10 border border-[#a78bfa]/30 flex items-center justify-center text-[#a78bfa] shrink-0">
                <Briefcase className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#E8ECEF]">
                  {busyRoutine === 'modo_trabalho' ? 'A executar…' : 'Modo Trabalho'}
                </p>
                <p className="text-[10px] font-mono text-[#8A939E] truncate">
                  Luz foco, clima e tarefas
                </p>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Add Device Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateDevice}
          className="bg-[#14171c] border border-[#B4FF39]/40 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between pb-2 border-b border-[#262b33]">
            <h2 className="text-sm font-semibold text-[#E8ECEF]">
              Registar Novo Dispositivo ou Bridge Real
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-[#8A939E] hover:text-[#E8ECEF]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                Nome
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex: Porta Lateral"
                className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
                required
              />
            </div>

            <div>
              <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                Divisão / Zona
              </label>
              <input
                type="text"
                value={newRoom}
                onChange={(e) => setNewRoom(e.target.value)}
                placeholder="Ex: Entrada / Jardim"
                className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
                required
              />
            </div>

            <div>
              <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                Tipo
              </label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as SmartDeviceType)}
                className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
              >
                <option value="door">Porta / Fechadura</option>
                <option value="camera">Câmara de Segurança</option>
                <option value="light">Iluminação</option>
                <option value="climate">Climatização</option>
                <option value="alarm">Alarme</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                Webhook / Endpoint Bridge (Opcional — Home Assistant / ESP32)
              </label>
              <input
                type="url"
                value={newWebhook}
                onChange={(e) => setNewWebhook(e.target.value)}
                placeholder="https://casa.seudominio.com/api/webhook/porta"
                className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
              />
            </div>

            {newType === 'camera' && (
              <div>
                <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                  URL Snapshot / Stream IP
                </label>
                <input
                  type="url"
                  value={newStreamUrl}
                  onChange={(e) => setNewStreamUrl(e.target.value)}
                  placeholder="https://.../snapshot.jpg"
                  className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 rounded-lg border border-[#262b33] text-xs text-[#8A939E] hover:text-[#E8ECEF]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-[#B4FF39] text-[#0D0F12] font-semibold text-xs flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              Registar Dispositivo
            </button>
          </div>
        </form>
      )}

      {/* Edit Device Hardware Modal */}
      {editingDevice && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setEditingDevice(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#14171c] border border-[#262b33] rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#262b33]">
              <h3 className="text-sm font-semibold text-[#E8ECEF]">
                Configurar Hardware: {editingDevice.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingDevice(null)}
                className="text-[#8A939E] hover:text-[#E8ECEF]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                  Nome do Dispositivo
                </label>
                <input
                  type="text"
                  value={editingDevice.name}
                  onChange={(e) =>
                    setEditingDevice({ ...editingDevice, name: e.target.value })
                  }
                  className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs text-[#E8ECEF]"
                  required
                />
              </div>

              <div>
                <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                  Webhook HTTP Bridge (Controlo Real)
                </label>
                <input
                  type="url"
                  value={editingDevice.webhookUrl || ''}
                  onChange={(e) =>
                    setEditingDevice({ ...editingDevice, webhookUrl: e.target.value })
                  }
                  placeholder="https://bridge-casa.local/api/control"
                  className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF]"
                />
              </div>

              {editingDevice.type === 'camera' && (
                <div>
                  <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                    Stream / Snapshot URL da Câmara
                  </label>
                  <input
                    type="url"
                    value={editingDevice.streamUrl || ''}
                    onChange={(e) =>
                      setEditingDevice({ ...editingDevice, streamUrl: e.target.value })
                    }
                    placeholder="https://camera.local/live.jpg"
                    className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF]"
                  />
                </div>
              )}

              {editingDevice.type === 'door' && (
                <label className="flex items-center justify-between pt-1 cursor-pointer">
                  <span className="text-xs text-[#E8ECEF]">
                    Exigir confirmação extra antes de destrancar
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(editingDevice.requiresPin)}
                    onChange={(e) =>
                      setEditingDevice({
                        ...editingDevice,
                        requiresPin: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-[#B4FF39]"
                  />
                </label>
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#262b33]">
              <button
                type="button"
                onClick={() => {
                  onDeleteDevice(editingDevice.id);
                  setEditingDevice(null);
                }}
                className="text-xs font-mono text-[#f87171] hover:underline flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remover
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingDevice(null)}
                  className="px-3 py-1.5 rounded-lg border border-[#262b33] text-xs text-[#8A939E]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-[#B4FF39] text-[#0D0F12] font-semibold text-xs"
                >
                  Guardar
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Doors & Locks Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#E8ECEF] flex items-center gap-2">
            <DoorOpen className="w-4 h-4 text-[#B4FF39]" />
            Portas & Acessos
          </h2>
          <span className="text-[11px] font-mono text-[#8A939E]">
            Controlável manualmente ou por comando à Luci
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {doors.map((door) => {
            const isLocked = door.status === 'locked';
            const isConfirming = confirmingUnlockId === door.id;
            const isWorking = busyId === door.id;

            return (
              <div
                key={door.id}
                className="bg-[#14171c] border border-[#262b33] rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      {isLocked ? (
                        <Lock className="w-4 h-4 text-[#4ade80]" />
                      ) : (
                        <Unlock className="w-4 h-4 text-[#D97706]" />
                      )}
                      <h3 className="text-sm font-semibold text-[#E8ECEF]">{door.name}</h3>
                    </div>
                    <p className="text-xs font-mono text-[#8A939E] mt-1 tabular-nums">
                      {door.room} ·{' '}
                      <span className={isLocked ? 'text-[#4ade80]' : 'text-[#D97706]'}>
                        {isLocked ? 'Trancada' : 'Destrancada'}
                      </span>
                      {typeof door.batteryLevel === 'number' && ` · Bateria ${door.batteryLevel}%`}
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    {door.webhookUrl && (
                      <span
                        title="Bridge HTTP configurada"
                        className="p-1.5 text-[#5cc8ff]"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingDevice(door)}
                      className="p-1.5 rounded-lg text-[#8A939E] hover:text-[#E8ECEF] hover:bg-[#1b1f26]"
                      title="Configurar dispositivo"
                    >
                      <Settings2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isConfirming ? (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#262b33]">
                    <span className="text-xs font-mono text-[#D97706] flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Confirmar abertura?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isWorking}
                        onClick={() => runAction(door, 'abrir')}
                        className="px-3 py-1.5 rounded-lg bg-[#D97706] text-[#0D0F12] font-semibold text-xs whitespace-nowrap shrink-0"
                      >
                        {isWorking ? 'A abrir...' : 'Destrancar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingUnlockId(null)}
                        className="px-2.5 py-1.5 rounded-lg border border-[#262b33] text-xs text-[#8A939E]"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#262b33]">
                    <span className="text-[11px] font-mono text-[#8A939E] tabular-nums">
                      Atualizado:{' '}
                      {new Date(door.updatedAt).toLocaleTimeString('pt-PT', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    {isLocked ? (
                      <button
                        type="button"
                        disabled={isWorking}
                        onClick={() =>
                          door.requiresPin
                            ? setConfirmingUnlockId(door.id)
                            : runAction(door, 'abrir')
                        }
                        className="px-3.5 py-1.5 rounded-lg bg-[#1b1f26] border border-[#2d3648] hover:border-[#D97706] text-xs font-mono text-[#E8ECEF] whitespace-nowrap shrink-0 transition-colors"
                      >
                        Destrancar Porta
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isWorking}
                        onClick={() => runAction(door, 'trancar')}
                        className="px-3.5 py-1.5 rounded-lg bg-[#B4FF39] text-[#0D0F12] font-semibold text-xs font-mono whitespace-nowrap shrink-0 hover:bg-[#c6ff60] transition-colors"
                      >
                        {isWorking ? 'A trancar...' : 'Trancar Agora'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Cameras Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#E8ECEF] flex items-center gap-2">
            <Camera className="w-4 h-4 text-[#B4FF39]" />
            Câmaras de Vigilância
          </h2>
          <span className="text-[11px] font-mono text-[#8A939E]">
            Podes ligar URLs de câmaras IP reais nas definições de cada unidade
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {cameras.map((cam) => {
            const isOnline = cam.status !== 'offline';
            const isRecording = cam.status === 'recording';
            const isWorking = busyId === cam.id;

            return (
              <div
                key={cam.id}
                className="bg-[#14171c] border border-[#262b33] rounded-xl p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#E8ECEF] truncate">
                      {cam.name}
                    </h3>
                    <p className="text-[11px] font-mono text-[#8A939E] flex items-center gap-1.5 mt-0.5">
                      {isOnline ? (
                        <Wifi className="w-3 h-3 text-[#4ade80]" />
                      ) : (
                        <WifiOff className="w-3 h-3 text-[#f87171]" />
                      )}
                      <span>{cam.room}</span>
                      {cam.motionDetected && (
                        <span className="text-[#D97706]">· Movimento</span>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setEditingDevice(cam)}
                    className="p-1.5 rounded-lg text-[#8A939E] hover:text-[#E8ECEF] hover:bg-[#1b1f26]"
                    title="Configurar câmara IP"
                  >
                    <Settings2 className="w-4 h-4" />
                  </button>
                </div>

                <CameraHudCanvas device={cam} />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={isWorking || !isOnline}
                    onClick={() =>
                      runAction(cam, isRecording ? 'online' : 'gravar')
                    }
                    className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-mono border flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                      isRecording
                        ? 'bg-[#DC2626]/15 border-[#DC2626]/50 text-[#f87171]'
                        : 'bg-[#0D0F12] border-[#262b33] text-[#E8ECEF] hover:border-[#B4FF39]'
                    }`}
                  >
                    <Video className="w-3.5 h-3.5" />
                    {isRecording ? 'Parar REC' : 'Gravar'}
                  </button>

                  {onToggleCameraMotion && (
                    <button
                      type="button"
                      disabled={isWorking || !isOnline}
                      onClick={() => onToggleCameraMotion(cam)}
                      className={`py-1.5 px-2.5 rounded-lg text-xs font-mono border flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors disabled:opacity-40 ${
                        cam.motionDetected
                          ? 'bg-[#D97706]/20 border-[#D97706]/60 text-[#fbbf24]'
                          : 'bg-[#0D0F12] border-[#262b33] text-[#8A939E] hover:text-[#E8ECEF] hover:border-[#D97706]/60'
                      }`}
                      title="Simular ou limpar deteção de movimento para testar alertas online/offline"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      {cam.motionDetected ? 'Limpar Mov.' : 'Simular Mov.'}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isWorking}
                    onClick={() => runAction(cam, isOnline ? 'desligar' : 'online')}
                    className="py-1.5 px-3 rounded-lg text-xs font-mono bg-[#0D0F12] border border-[#262b33] text-[#8A939E] hover:text-[#E8ECEF] whitespace-nowrap shrink-0"
                  >
                    {isOnline ? 'Desligar' : 'Ligar'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Environment & Alarm */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[#E8ECEF] flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#B4FF39]" />
          Ambiente & Segurança
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {environment.map((dev) => {
            const isWorking = busyId === dev.id;

            if (dev.type === 'light') {
              const isOn = dev.status === 'on';
              return (
                <div
                  key={dev.id}
                  className="bg-[#14171c] border border-[#262b33] rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Lightbulb
                        className={`w-4 h-4 ${isOn ? 'text-[#B4FF39]' : 'text-[#8A939E]'}`}
                      />
                      <div>
                        <h3 className="text-sm font-semibold text-[#E8ECEF]">{dev.name}</h3>
                        <p className="text-[11px] font-mono text-[#8A939E]">
                          {dev.room} · {isOn ? `${dev.brightness ?? 80}%` : 'Desligada'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isWorking}
                      onClick={() => runAction(dev, isOn ? 'desligar' : 'ligar')}
                      className={`px-3 py-1 rounded-lg text-xs font-mono whitespace-nowrap shrink-0 ${
                        isOn
                          ? 'bg-[#B4FF39] text-[#0D0F12] font-semibold'
                          : 'bg-[#0D0F12] border border-[#262b33] text-[#8A939E]'
                      }`}
                    >
                      {isOn ? 'Ligada' : 'Desligada'}
                    </button>
                  </div>

                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={isOn ? dev.brightness ?? 80 : 0}
                    onChange={(e) => runAction(dev, 'ligar', Number(e.target.value))}
                    className="w-full accent-[#B4FF39]"
                  />
                </div>
              );
            }

            if (dev.type === 'climate') {
              const isOn = dev.status === 'on';
              const temp = dev.temperature ?? 22;
              return (
                <div
                  key={dev.id}
                  className="bg-[#14171c] border border-[#262b33] rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Thermometer
                        className={`w-4 h-4 ${isOn ? 'text-[#5cc8ff]' : 'text-[#8A939E]'}`}
                      />
                      <div>
                        <h3 className="text-sm font-semibold text-[#E8ECEF]">{dev.name}</h3>
                        <p className="text-[11px] font-mono text-[#8A939E] tabular-nums">
                          {dev.room} · Alvo {temp}°C
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isWorking}
                      onClick={() => runAction(dev, isOn ? 'desligar' : 'ligar')}
                      className={`px-3 py-1 rounded-lg text-xs font-mono whitespace-nowrap shrink-0 ${
                        isOn
                          ? 'bg-[#5cc8ff] text-[#0D0F12] font-semibold'
                          : 'bg-[#0D0F12] border border-[#262b33] text-[#8A939E]'
                      }`}
                    >
                      {isOn ? 'Ativo' : 'Inativo'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-1.5">
                    <button
                      type="button"
                      onClick={() => runAction(dev, 'ligar', Math.max(16, temp - 1))}
                      className="px-2 py-0.5 text-sm font-mono text-[#E8ECEF] hover:text-[#B4FF39]"
                    >
                      −
                    </button>
                    <span className="text-sm font-mono font-semibold text-[#E8ECEF] tabular-nums">
                      {temp}°C
                    </span>
                    <button
                      type="button"
                      onClick={() => runAction(dev, 'ligar', Math.min(30, temp + 1))}
                      className="px-2 py-0.5 text-sm font-mono text-[#E8ECEF] hover:text-[#B4FF39]"
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            }

            const isArmed = dev.status === 'armed';
            return (
              <div
                key={dev.id}
                className="bg-[#14171c] border border-[#262b33] rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {isArmed ? (
                      <Shield className="w-4 h-4 text-[#4ade80]" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 text-[#D97706]" />
                    )}
                    <div>
                      <h3 className="text-sm font-semibold text-[#E8ECEF]">{dev.name}</h3>
                      <p className="text-[11px] font-mono text-[#8A939E]">
                        {dev.room} · {isArmed ? 'Armado' : 'Desarmado'}
                      </p>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isWorking}
                  onClick={() => runAction(dev, isArmed ? 'desarmar' : 'armar')}
                  className={`w-full py-1.5 rounded-lg text-xs font-mono font-semibold transition-colors ${
                    isArmed
                      ? 'bg-[#0D0F12] border border-[#262b33] text-[#E8ECEF] hover:border-[#D97706]'
                      : 'bg-[#4ade80] text-[#0D0F12]'
                  }`}
                >
                  {isArmed ? 'Desarmar Sistema' : 'Armar Perímetro'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Audit Log Table */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-[#E8ECEF]">
              Registo de Eventos & Auditoria
            </h2>
            {logs.length > 0 && (
              <span className="text-[11px] font-mono text-[#8A939E] tabular-nums">
                ({filteredLogs.length} de {logs.length})
              </span>
            )}
          </div>
          {filteredLogs.length > 0 && (
            <button
              type="button"
              onClick={() => exportHomeLogsCsv(filteredLogs.map((item) => item.log))}
              className="px-3 py-1.5 rounded-lg bg-[#14171c] border border-[#262b33] hover:border-[#B4FF39]/60 text-xs font-mono text-[#9AA4B0] hover:text-[#B4FF39] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              title="Exportar eventos visíveis em CSV"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
          )}
        </div>

        {/* Log Filters by Device Type & Date */}
        <div className="bg-[#14171c] border border-[#262b33] rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-mono text-[#8A939E] flex items-center gap-1 mr-1">
              <Filter className="w-3 h-3 text-[#B4FF39]" />
              Tipo:
            </span>
            <button
              type="button"
              onClick={() => setLogDeviceTypeFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border transition-colors ${
                logDeviceTypeFilter === 'all'
                  ? 'bg-[#B4FF39]/15 border-[#B4FF39]/45 text-[#B4FF39]'
                  : 'bg-[#0D0F12] border-[#262b33] text-[#8A939E] hover:text-[#E8ECEF]'
              }`}
            >
              Todos
            </button>
            {(Object.keys(DEVICE_TYPE_LABELS) as SmartDeviceType[]).map((dtype) => (
              <button
                key={dtype}
                type="button"
                onClick={() => setLogDeviceTypeFilter(dtype)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border transition-colors ${
                  logDeviceTypeFilter === dtype
                    ? 'bg-[#B4FF39]/15 border-[#B4FF39]/45 text-[#B4FF39]'
                    : 'bg-[#0D0F12] border-[#262b33] text-[#8A939E] hover:text-[#E8ECEF]'
                }`}
              >
                {DEVICE_TYPE_LABELS[dtype]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="text-[11px] font-mono text-[#8A939E]" htmlFor="home-log-date-preset">
              Data:
            </label>
            <select
              id="home-log-date-preset"
              value={logDatePreset}
              onChange={(e) => {
                const next = e.target.value as LogDatePreset;
                setLogDatePreset(next);
                if (next === 'custom' && !logCustomDate) {
                  setLogCustomDate(toLocalDateKey(new Date().toISOString()));
                }
              }}
              className="bg-[#0D0F12] border border-[#262b33] rounded-lg px-2.5 py-1 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
            >
              <option value="all">Todas as datas</option>
              <option value="today">Hoje</option>
              <option value="7d">Últimos 7 dias</option>
              <option value="30d">Últimos 30 dias</option>
              <option value="custom">Dia específico</option>
            </select>

            {logDatePreset === 'custom' && (
              <input
                type="date"
                aria-label="Escolher data específica"
                value={logCustomDate}
                onChange={(e) => setLogCustomDate(e.target.value)}
                className="bg-[#0D0F12] border border-[#262b33] rounded-lg px-2.5 py-1 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
              />
            )}

            {hasActiveLogFilters && (
              <button
                type="button"
                onClick={() => {
                  setLogDeviceTypeFilter('all');
                  setLogDatePreset('all');
                  setLogCustomDate('');
                }}
                className="px-2.5 py-1 rounded-lg border border-[#262b33] text-[11px] font-mono text-[#9AA4B0] hover:text-[#ff7a6b] hover:border-[#ff7a6b]/40 transition-colors"
              >
                Limpar filtros
              </button>
            )}
          </div>
        </div>

        <div className="bg-[#14171c] border border-[#262b33] rounded-xl overflow-hidden">
          {logs.length === 0 ? (
            <div className="p-6 text-center text-xs font-mono text-[#8A939E]">
              Ainda não existem eventos registados nesta sessão.
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="p-6 text-center text-xs font-mono text-[#8A939E]">
              Nenhum evento encontrado para os filtros de data e tipo selecionados.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#262b33] text-[11px] font-mono text-[#8A939E] uppercase">
                    <th className="py-2.5 px-4">Data / Hora</th>
                    <th className="py-2.5 px-4">Dispositivo</th>
                    <th className="py-2.5 px-4">Ação</th>
                    <th className="py-2.5 px-4">Origem</th>
                    <th className="py-2.5 px-4 text-right">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1f242d] text-xs">
                  {filteredLogs.slice(0, 30).map(({ log, deviceType }) => (
                    <tr key={log.id} className="hover:bg-[#191d24]">
                      <td className="py-2.5 px-4 font-mono text-[#8A939E] tabular-nums whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString('pt-PT', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-[#E8ECEF]">
                        <span>{log.deviceName}</span>
                        {deviceType !== 'other' && (
                          <span className="ml-2 text-[10px] font-mono text-[#8A939E]">
                            ({DEVICE_TYPE_LABELS[deviceType]})
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[#E8ECEF]">
                        {log.action}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[#8A939E]">
                        {log.actor === 'luci' ? 'Luci' : 'Conta'}
                      </td>
                      <td
                        className={`py-2.5 px-4 font-mono text-right whitespace-nowrap ${
                          log.status === 'success'
                            ? 'text-[#4ade80]'
                            : log.status === 'blocked'
                              ? 'text-[#D97706]'
                              : 'text-[#f87171]'
                        }`}
                      >
                        {log.status === 'success'
                          ? 'Executado'
                          : log.status === 'blocked'
                            ? 'Bloqueado'
                            : 'Erro'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
