import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

function getSavedLang(): 'ms' | 'en' {
  try {
    return window.localStorage.getItem('smart_foodplan_lang_v2') === 'ms' ? 'ms' : 'en';
  } catch {
    return 'en';
  }
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    const isEn = getSavedLang() === 'en';
    return {
      hasError: true,
      errorMessage:
        error.message ||
        (isEn ? 'An unexpected error occurred.' : 'Ralat tidak dijangka telah berlaku.'),
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, info);
  }

  private handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      const isEn = getSavedLang() === 'en';
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-3 text-red-700">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-xl font-semibold">
                {isEn ? 'Something Went Wrong' : 'Berlaku Gangguan Teknikal'}
              </h1>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isEn
                ? 'The app ran into an unexpected problem while loading this screen. Please reload the page or try again shortly.'
                : 'Aplikasi menghadapi masalah semasa memuatkan halaman ini. Sila muat semula halaman atau cuba sebentar lagi.'}
            </p>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-mono text-slate-700 break-words max-h-36 overflow-auto">
              {this.state.errorMessage}
            </div>
            <button
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#14532D] text-white rounded-full hover:bg-[#166534] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              {isEn ? 'Reload App' : 'Muat Semula'}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
