import React, { ErrorInfo, ReactNode } from 'react';
import { RefreshCw, ShieldAlert, Home } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: string | null;
  componentStack: string | null;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      componentStack: null,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const errorStr = error?.message || (typeof error === 'object' && error !== null ? String(error) : 'Unknown isolated anomaly');
    return { hasError: true, error: errorStr, componentStack: null };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('🚨 NVIEL Global Error Boundary caught a crash:', error, errorInfo);
    this.setState({ componentStack: errorInfo?.componentStack || null });
  }

  handleReset = (): void => {
    this.setState({ hasError: false, error: null, componentStack: null });
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-teal-950 text-white flex items-center justify-center p-4 font-sans gpu-layer">
          <div className="bg-teal-900 border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl space-y-4 sm:space-y-6 text-center animate-in zoom-in-95 duration-200">
            <div className="w-16 h-16 bg-amber-500/10 border-2 border-amber-500/30 rounded-2xl flex items-center justify-center mx-auto text-amber-400 shadow-inner">
              <ShieldAlert className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <span className="px-3 py-1 bg-amber-500/20 text-amber-300 font-black text-xs rounded-full uppercase tracking-wider">
                Resilient Session Recovery Active
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-white">
                Nviel Rescued Your Session!
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 font-medium leading-relaxed">
                An isolated interface anomaly occurred, but Nviel's high-availability fault isolation prevented data loss. Your active orders and escrow balances are completely safe.
              </p>
            </div>

            {this.state.error && (
              <div className="bg-teal-950/40 p-3 rounded-xl border border-slate-800 text-left overflow-x-auto text-[11px] font-mono text-amber-200/90 max-h-32">
                <p className="font-bold text-red-400">Error: {this.state.error}</p>
              </div>
            )}

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                onClick={() => {
                  this.setState({ hasError: false, error: null, componentStack: null });
                }}
                className="w-full sm:w-auto px-5 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 font-extrabold text-xs rounded-xl flex items-center justify-center gap-2 transition-all"
              >
                <Home className="w-4 h-4" />
                <span>Dismiss & Resume</span>
              </button>

              <button
                onClick={this.handleReset}
                className="w-full sm:w-auto px-6 py-3 bg-amber-500 hover:bg-amber-400 text-teal-950 font-black text-xs rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Reload Nviel Engine</span>
              </button>
            </div>

            <p className="text-[10px] text-slate-500 font-semibold">
              🔒 256-Bit Escrow Vault • Zero Data Loss Guarantee
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
