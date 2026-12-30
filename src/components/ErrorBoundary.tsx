import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

function formatReadableError(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string };
    if (parsed.error && parsed.operationType) {
      if (parsed.error.toLowerCase().includes('permission')) {
        return `Access denied while performing ${parsed.operationType} on ${parsed.path ?? 'database'}. Please sign in with the authorized admin account or refresh.`;
      }
      return parsed.error;
    }
  } catch {
    // Plain error message
  }
  return raw || 'Something unexpected happened. Please reload the page.';
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: formatReadableError(error.message),
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application error boundary caught:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#f8f9fa] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#e2e6ea] rounded-2xl p-8 text-center">
            <h1 className="font-editorial text-2xl font-semibold text-[#111418]">
              Unable to load this view
            </h1>
            <p className="text-sm text-[#525b66] mt-3 leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-6 px-5 py-2.5 rounded-lg bg-[#1b4332] hover:bg-[#143326] text-white text-sm font-medium transition-colors cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
