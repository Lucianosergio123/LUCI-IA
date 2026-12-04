import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'settings';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'sidebar' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        className={
          variant === 'settings'
            ? 'px-4 py-2 rounded-xl bg-[#B4FF39] text-[#0D0F12] font-semibold text-xs hover:bg-[#c5ff5e] transition-colors flex items-center gap-2 whitespace-nowrap shrink-0'
            : 'w-full px-3 py-2 rounded-xl bg-[#14171c] border border-[#2a3342] hover:border-[#B4FF39]/70 text-xs font-medium text-[#E8ECEF] hover:text-[#B4FF39] flex items-center justify-center gap-2 transition-colors'
        }
      >
        <Download className="w-3.5 h-3.5 text-current" />
        <span>Instalar App Luci</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'settings'
              ? 'px-4 py-2 rounded-xl bg-[#1b1f26] border border-[#2d3648] hover:border-[#B4FF39]/60 text-xs font-medium text-[#E8ECEF] flex items-center gap-2 whitespace-nowrap shrink-0'
              : 'w-full px-3 py-2 rounded-xl bg-[#14171c] border border-[#2a3342] hover:border-[#B4FF39]/70 text-xs font-medium text-[#E8ECEF] flex items-center justify-center gap-2 transition-colors'
          }
        >
          <Smartphone className="w-3.5 h-3.5 text-[#B4FF39]" />
          <span>Instalar no iPhone / iPad</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-[#12161f] border border-[#2b3548] p-5 shadow-2xl space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[#212838] pb-2.5">
                <h3 className="text-sm font-semibold text-[#E8ECEF]">Instalar Luci no iOS</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="text-[#8A939E] hover:text-[#E8ECEF]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-xs text-[#9AA4B0] space-y-2 leading-relaxed list-decimal list-inside">
                <li>
                  Toca no botão <strong className="text-[#E8ECEF]">Partilhar</strong> na barra do Safari.
                </li>
                <li>
                  Desliza para baixo e seleciona{' '}
                  <strong className="text-[#B4FF39]">Adicionar ao ecrã principal</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full mt-2 py-2 rounded-xl bg-[#B4FF39] text-[#0D0F12] font-semibold text-xs"
              >
                Percebido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC<{ isOnline: boolean }> = ({ isOnline }) => {
  if (isOnline) return null;
  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#1b150e] border border-[#f59e0b]/50 px-3 py-1.5 text-xs font-mono text-[#fbbf24] shadow-lg">
      <WifiOff className="w-3.5 h-3.5" />
      <span>Modo Offline — Cache local ativo</span>
    </div>
  );
};
