import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected kitchen error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF9F6] px-6 py-24 text-center">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
            Rana Aachar · Pantry Recovery
          </p>
          <h1 className="mt-2 font-serif text-3xl font-bold text-[#0B0A0F]">
            Something went wrong in the kitchen
          </h1>
          <p className="mt-3 max-w-md text-sm text-[#4A435C]">{this.state.message}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                window.location.href = '/';
              }}
              className="h-11 rounded-md border border-[#D8C7FA] bg-white px-5 text-sm font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
            >
              Return Home
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-11 rounded-md bg-[#6C42B8] px-5 text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
            >
              Reload Storefront
            </button>
            <a
              href="/contact"
              className="inline-flex h-11 items-center rounded-md border border-[#D8C7FA] bg-white px-5 text-sm font-semibold text-[#4A435C] hover:bg-[#F4F1EB] hover:text-[#0B0A0F]"
            >
              Contact Support
            </a>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
