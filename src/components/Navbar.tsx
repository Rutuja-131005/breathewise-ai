import { useState } from 'react';
import { Menu, X } from 'lucide-react';

export type AppView = 'landing' | 'workspace';

interface NavbarProps {
  activeView: AppView;
  onNavigateView: (view: AppView, workspaceTab?: string) => void;
}

const LANDING_LINKS = [
  { href: '#threat', label: 'Threat' },
  { href: '#pipeline', label: 'Pipeline' },
  { href: '#features', label: 'Features' },
  { href: '#impact', label: 'Impact' },
  { href: '#validation', label: 'Validation' },
];

export function Navbar({ activeView, onNavigateView }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-outline-variant/50 bg-surface/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-3.5 lg:px-8">
        {/* Zone 1: Single-element wordmark */}
        <button
          type="button"
          onClick={() => onNavigateView('landing')}
          className="text-lg font-extrabold tracking-tight text-on-surface whitespace-nowrap shrink-0 cursor-pointer"
        >
          BreatheWise
        </button>

        {/* Zone 2: 5 concise single-line text links */}
        {activeView === 'landing' ? (
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center md:gap-5 lg:gap-7 text-sm font-medium text-on-surface-variant"
          >
            {LANDING_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-on-surface hover:underline hover:underline-offset-4"
              >
                {link.label}
              </a>
            ))}
          </nav>
        ) : (
          <nav
            aria-label="Workspace Quick Navigation"
            className="hidden md:flex items-center md:gap-5 lg:gap-7 text-sm font-medium text-on-surface-variant"
          >
            {[
              { tab: 'overview', label: 'Live Air' },
              { tab: 'recommendations', label: 'Daily Plan' },
              { tab: 'indoor', label: 'Indoor' },
              { tab: 'commute', label: 'Commute' },
              { tab: 'assistant', label: 'AI Assistant' },
            ].map((item) => (
              <button
                key={item.tab}
                type="button"
                onClick={() => onNavigateView('workspace', item.tab)}
                className="whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-on-surface hover:underline hover:underline-offset-4 cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {activeView === 'landing' ? (
            <button
              type="button"
              onClick={() => onNavigateView('workspace', 'overview')}
              className="hidden sm:inline-flex items-center justify-center rounded-lg bg-secondary px-4 py-2 text-sm font-semibold text-on-secondary transition-colors duration-150 hover:bg-on-secondary-fixed-variant whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Live App
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigateView('landing')}
              className="hidden sm:inline-flex items-center justify-center rounded-lg bg-surface-container-low border border-outline-variant/60 px-4 py-2 text-sm font-semibold text-on-surface transition-colors duration-150 hover:bg-surface-container whitespace-nowrap shrink-0 cursor-pointer"
            >
              Back to Overview
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-outline-variant/60 text-on-surface md:hidden cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="border-t border-outline-variant/40 bg-surface px-6 py-4 md:hidden">
          <nav aria-label="Mobile Navigation" className="flex flex-col gap-3">
            {activeView === 'landing' ? (
              <>
                {LANDING_LINKS.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className="py-1.5 text-sm font-medium text-on-surface-variant hover:text-on-surface"
                  >
                    {link.label}
                  </a>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onNavigateView('workspace', 'overview');
                  }}
                  className="mt-2 inline-flex w-full items-center justify-center rounded-lg bg-secondary px-4 py-2.5 text-sm font-semibold text-on-secondary"
                >
                  Open Live App
                </button>
              </>
            ) : (
              <>
                {[
                  { tab: 'overview', label: 'Live Air Overview' },
                  { tab: 'recommendations', label: 'Daily Plan' },
                  { tab: 'indoor', label: 'Indoor Air' },
                  { tab: 'commute', label: 'Sustainable Commute' },
                  { tab: 'impact', label: 'Impact Dashboard' },
                  { tab: 'assistant', label: 'Gemini AI Assistant' },
                  { tab: 'profile', label: 'Household Profile' },
                ].map((item) => (
                  <button
                    key={item.tab}
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onNavigateView('workspace', item.tab);
                    }}
                    className="py-1.5 text-left text-sm font-medium text-on-surface-variant hover:text-on-surface"
                  >
                    {item.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onNavigateView('landing');
                  }}
                  className="mt-2 inline-flex w-full items-center justify-center rounded-lg border border-outline-variant/70 bg-surface-container-low px-4 py-2.5 text-sm font-semibold text-on-surface"
                >
                  Back to Landing Page
                </button>
              </>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
