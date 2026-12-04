import React, { useEffect, useRef, useState } from 'react';
import { Camera, X, RefreshCw, Upload } from 'lucide-react';
import { FileAttachment } from '../types';

interface CameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (attachment: FileAttachment) => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  isOpen,
  onClose,
  onCapture,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        t.stop();
        t.enabled = false;
      });
      streamRef.current = null;
    }
    setReady(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }

    let cancelled = false;
    setErrorMsg(null);
    setReady(false);

    const startCamera = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setErrorMsg('A câmara direta não é suportada neste navegador. Podes escolher uma foto.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setReady(true);
        }
      } catch {
        if (!cancelled) {
          setErrorMsg(
            'Não foi possível aceder à câmara. Verifica a permissão ou escolhe uma fotografia do dispositivo.'
          );
        }
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isOpen, facingMode]);

  if (!isOpen) return null;

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

    const canvas = document.createElement('canvas');
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const approxBytes = Math.round((dataUrl.length * 3) / 4);

    onCapture({
      id: `cam_${Date.now().toString(36)}`,
      name: `foto-camara-${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}.jpg`,
      size: approxBytes,
      type: 'image/jpeg',
      dataUrl,
    });
    stopCamera();
    onClose();
  };

  const handleFallbackFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      onCapture({
        id: `cam_${Date.now().toString(36)}`,
        name: file.name || 'captura.jpg',
        size: file.size,
        type: file.type || 'image/jpeg',
        dataUrl,
      });
      stopCamera();
      onClose();
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
      onClick={() => {
        stopCamera();
        onClose();
      }}
    >
      <div
        className="w-full max-w-lg bg-[#121620] border border-[#2b3548] rounded-2xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#212838]">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-[#B4FF39]" />
            <h3 className="text-sm font-semibold text-[#E8ECEF]">
              Câmara Direta · Leitura Visual
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-1 rounded-lg text-[#8A939E] hover:text-[#E8ECEF] hover:bg-[#1b2230]"
            aria-label="Fechar câmara"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-[#090b0f] relative aspect-[4/3] flex items-center justify-center overflow-hidden">
          {errorMsg ? (
            <div className="p-6 text-center space-y-3 max-w-sm">
              <p className="text-xs text-[#9AA4B0] leading-relaxed">{errorMsg}</p>
              <button
                type="button"
                onClick={() => fallbackInputRef.current?.click()}
                className="px-4 py-2 rounded-xl bg-[#B4FF39] text-[#0D0F12] text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#c8ff63]"
              >
                <Upload className="w-3.5 h-3.5" />
                Escolher / Tirar Foto
              </button>
            </div>
          ) : (
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-cover"
            />
          )}
        </div>

        <input
          ref={fallbackInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFallbackFile}
          className="hidden"
        />

        <div className="px-4 py-3 border-t border-[#212838] flex items-center justify-between gap-2 bg-[#121620]">
          <button
            type="button"
            onClick={() =>
              setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
            }
            className="px-3 py-2 rounded-xl border border-[#273042] text-xs font-mono text-[#9AA4B0] hover:text-[#E8ECEF] flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Alternar Câmara
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fallbackInputRef.current?.click()}
              className="px-3 py-2 rounded-xl border border-[#273042] text-xs font-mono text-[#9AA4B0] hover:text-[#E8ECEF] whitespace-nowrap"
            >
              Galeria
            </button>
            <button
              type="button"
              disabled={!ready}
              onClick={handleSnap}
              className="px-4 py-2 rounded-xl bg-[#B4FF39] text-[#0D0F12] text-xs font-semibold hover:bg-[#c8ff63] disabled:opacity-40 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" />
              Capturar Foto
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
