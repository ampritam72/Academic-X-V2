/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  onReset?: () => void;
  onGoHome?: () => void;
  title?: string;
  description?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare props: Readonly<ErrorBoundaryProps>;
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  constructor(props: ErrorBoundaryProps) {
    super(props);
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected display error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Academic X UI error boundary caught:', error, info.componentStack);
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onReset?.();
  };

  handleGoHome = () => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onGoHome?.();
  };

  handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] flex items-center justify-center p-6">
          <div className="w-full max-w-[360px] clay-glass rounded-[26px] p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-500/15 text-rose-500 flex items-center justify-center mx-auto">
              <AlertTriangle size={24} />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-[17px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">
                {this.props.title || 'Something went wrong'}
              </h2>
              <p className="text-[12.5px] font-medium text-[#64748B] dark:text-slate-400 leading-relaxed">
                {this.props.description || 'This screen hit an unexpected issue. Your saved data is safe.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={this.handleReset}
                className="flex-1 min-w-[110px] h-11 rounded-xl bg-[#EEF4FF] dark:bg-[#172546] text-[#1A64F0] dark:text-[#60A5FA] text-[13px] font-bold cursor-pointer"
              >
                Try Again
              </button>
              {this.props.onGoHome ? (
                <button
                  type="button"
                  onClick={this.handleGoHome}
                  className="flex-1 min-w-[110px] h-11 rounded-xl bg-[#1A64F0] text-white text-[13px] font-bold inline-flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                >
                  Go Home
                </button>
              ) : (
                <button
                  type="button"
                  onClick={this.handleReload}
                  className="flex-1 min-w-[110px] h-11 rounded-xl bg-[#1A64F0] text-white text-[13px] font-bold inline-flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                >
                  <RotateCcw size={14} />
                  Reload App
                </button>
              )}
              {this.props.onGoHome && (
                <button
                  type="button"
                  onClick={this.handleReload}
                  className="w-full h-10 rounded-xl border border-[#DCE8FA] dark:border-[#1E3466] text-[#475569] dark:text-slate-300 text-[12px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw size={13} />
                  Reload App
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
