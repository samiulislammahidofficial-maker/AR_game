import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected runtime error.',
    };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 bg-[#0B0D0F] text-[#F8FAFC] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#12161B] border border-red-500/40 rounded-lg p-6 space-y-4">
            <h1 className="font-display text-2xl font-bold tracking-wide text-red-400">
              Match Connection Interrupted
            </h1>
            <p className="text-sm text-slate-300 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 bg-amber-500 text-slate-950 font-bold text-sm rounded hover:bg-amber-400 transition-colors cursor-pointer"
            >
              Reload DROPZONE AR
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
