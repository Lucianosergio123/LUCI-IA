import React from 'react';
import { AlertTriangle, RotateCcw, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  title: string;
  description: string;
}

function parseFriendlyError(error: unknown): { title: string; description: string } {
  const raw = error instanceof Error ? error.message : String(error || '');

  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.error === 'string') {
      const msg = parsed.error.toLowerCase();
      if (msg.includes('quota exceeded') || msg.includes('resource-exhausted')) {
        return {
          title: 'Limite diário da base de dados atingido',
          description:
            'A cota gratuita de leituras/escritas no Firestore foi excedida temporariamente. O limite renova no dia seguinte ou pode ser ampliado na consola Firebase.',
        };
      }
      if (msg.includes('permission') || msg.includes('insufficient')) {
        return {
          title: 'Permissão de acesso recusada',
          description:
            'A tua sessão pode ter expirado ou não tem autorização para aceder a este recurso privado. Inicia sessão novamente para continuar.',
        };
      }
      if (msg.includes('offline') || msg.includes('network') || msg.includes('unavailable')) {
        return {
          title: 'Sem ligação ao servidor',
          description:
            'Verifica a tua ligação à internet. Os dados locais em cache continuam protegidos e serão sincronizados assim que estiveres online.',
        };
      }
    }
  } catch {
    // Non-JSON error message
  }

  if (/quota/i.test(raw)) {
    return {
      title: 'Limite temporário atingido',
      description: 'O serviço atingiu o limite temporário de utilização. Tenta novamente em breve.',
    };
  }

  return {
    title: 'Algo inesperado aconteceu',
    description:
      'Ocorreu uma falha momentânea na interface. Podes tentar retomar a sessão ou recarregar a aplicação com segurança.',
  };
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      title: '',
      description: '',
    };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const friendly = parseFriendlyError(error);
    return {
      hasError: true,
      title: friendly.title,
      description: friendly.description,
    };
  }

  componentDidCatch(error: unknown) {
    console.error('Aplicação recuperada pelo ErrorBoundary:', error);
  }

  handleRecover = () => {
    this.setState({ hasError: false, title: '', description: '' });
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen w-full bg-[#0D0F12] text-[#E8ECEF] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#14171c] border border-[#262b33] rounded-2xl p-6 sm:p-7 shadow-2xl space-y-5">
          <div className="w-12 h-12 rounded-xl bg-[#ff7a6b]/10 border border-[#ff7a6b]/30 flex items-center justify-center text-[#ff7a6b]">
            <AlertTriangle className="w-6 h-6" />
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-xl font-semibold text-[#F2F5F8]">
              {this.state.title}
            </h1>
            <p className="text-sm text-[#9AA4B0] leading-relaxed">
              {this.state.description}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleRecover}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#B4FF39] text-[#0D0F12] font-semibold text-xs flex items-center justify-center gap-2 hover:bg-[#c8ff63] transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Tentar retomar</span>
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1b1f26] border border-[#2d3648] text-[#E8ECEF] font-medium text-xs flex items-center justify-center gap-2 hover:border-[#8A939E] transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Recarregar</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
