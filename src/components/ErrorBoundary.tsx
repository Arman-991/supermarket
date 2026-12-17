import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { isDynamicImportError } from '../utils/lazyWithRetry';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isChunkError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isChunkError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Unexpected error',
      isChunkError: isDynamicImportError(error),
    };
  }

  private handleReload = () => {
    const doReload = () => window.location.reload();
    if (typeof window !== 'undefined' && 'caches' in window) {
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((k) => k.startsWith('suppermart-shell-'))
              .map((k) => caches.delete(k))
          )
        )
        .catch(() => undefined)
        .finally(doReload);
      return;
    }
    doReload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-[#F6F7F5] p-6">
          <div className="w-full max-w-md rounded-2xl border border-[#E5E7E4] bg-white p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#B91C1C]">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="font-display mt-4 text-lg font-bold text-[#141A15]">
              {this.state.isChunkError
                ? 'App update ready'
                : 'Something went wrong'}
            </h1>
            <p className="mt-2 text-sm text-[#566058]">
              {this.state.isChunkError
                ? `A newer version of ${APP_CONFIG.brandName} is available. Tap below to refresh.`
                : `Please reload the page to reconnect to ${APP_CONFIG.brandName}.`}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-5 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#15663C] px-6 text-sm font-semibold text-white hover:bg-[#105230]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Reload</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
