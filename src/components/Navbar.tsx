import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';

export type AppView = 'landing' | 'workspace';

interface NavbarProps {
  activeView: AppView;
  activeTab?: string;
  onNavigateView: (view: AppView, workspaceTab?: string) => void;
}

const LANDING_LINKS = [
  { href: '#threat', label: 'Threat' },
  { href: '#pipeline', label: 'Pipeline' },
  { href: '#features', label: 'Features' },
  { href: '#impact', label: 'Impact' },
  { href: '#validation', label: 'Validation' },
];

const WORKSPACE_LINKS = [
  { tab: 'overview', label: 'Live Air' },
  { tab: 'recommendations', label: 'Daily Plan' },
  { tab: 'indoor', label: 'Indoor' },
  { tab: 'commute', label: 'Commute' },
  { tab: 'impact', label: 'Impact' },
  { tab: 'profile', label: 'Profile' },
];

export function Navbar({ activeView, activeTab, onNavigateView }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [mobileOpen]);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-on-secondary-fixed-variant bg-secondary text-on-secondary shadow-xs">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-6 py-3.5 lg:px-8">
        <button
          type="button"
          onClick={() => onNavigateView('landing')}
          className="text-lg font-extrabold tracking-tight text-on-secondary whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-white"
        >
          BreatheWise
        </button>

        {activeView === 'landing' ? (
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center md:gap-5 lg:gap-7 text-sm font-medium text-on-secondary"
          >
            {LANDING_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="inline-flex min-h-8 items-center whitespace-nowrap shrink-0 transition-colors duration-150 hover:underline hover:underline-offset-4 focus-visible:outline-white"
              >
                {link.label}
              </a>
            ))}
          </nav>
        ) : (
          <nav
            aria-label="Workspace Navigation"
            className="hidden md:flex items-center md:gap-4 lg:gap-6 text-sm font-medium text-on-secondary"
          >
            {WORKSPACE_LINKS.map((item) => {
              const isCurrent = activeTab === item.tab;
              return (
                <button
                  key={item.tab}
                  type="button"
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={() => onNavigateView('workspace', item.tab)}
                  className={`inline-flex min-h-8 items-center whitespace-nowrap shrink-0 rounded-md px-2.5 py-1.5 transition-colors duration-150 cursor-pointer focus-visible:outline-white ${
                    isCurrent
                      ? 'bg-on-secondary-fixed-variant font-bold text-on-secondary'
                      : 'hover:bg-on-secondary-fixed-variant/70'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        )}

        <div className="flex items-center gap-3 shrink-0">
          {activeView === 'landing' ? (
            <button
              type="button"
              onClick={() => onNavigateView('workspace', 'overview')}
              className="hidden sm:inline-flex items-center justify-center rounded-lg bg-surface px-4 py-2 text-sm font-semibold text-secondary transition-colors duration-150 hover:bg-surface-container-low whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-white"
            >
              Open Live App
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigateView('landing')}
              className="hidden sm:inline-flex items-center justify-center rounded-lg bg-surface px-4 py-2 text-sm font-semibold text-secondary transition-colors duration-150 hover:bg-surface-container-low whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-white"
            >
              Back to Overview
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-on-secondary/40 text-on-secondary hover:bg-on-secondary-fixed-variant md:hidden cursor-pointer focus-visible:outline-white"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-on-secondary-fixed-variant bg-on-secondary-fixed-variant px-6 py-4 md:hidden">
          <nav aria-label="Mobile Navigation" className="flex flex-col gap-3">
            {activeView === 'landing' ? (
              <>
                {LANDING_LINKS.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className="py-1.5 text-sm font-medium text-on-secondary/90 hover:text-on-secondary focus-visible:outline-white"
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
                  className="mt-2 inline-flex w-full items-center justify-center rounded-lg bg-surface px-4 py-2.5 text-sm font-semibold text-secondary focus-visible:outline-white"
                >
                  Open Live App
                </button>
              </>
            ) : (
              <>
                {WORKSPACE_LINKS.map((item) => (
                  <button
                    key={item.tab}
                    type="button"
                    aria-current={activeTab === item.tab ? 'page' : undefined}
                    onClick={() => {
                      setMobileOpen(false);
                      onNavigateView('workspace', item.tab);
                    }}
                    className={`rounded-md px-2 py-1.5 text-left text-sm font-medium focus-visible:outline-white ${
                      activeTab === item.tab
                        ? 'bg-on-secondary-fixed font-bold text-on-secondary'
                        : 'text-on-secondary/90 hover:text-on-secondary'
                    }`}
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
                  className="mt-2 inline-flex w-full items-center justify-center rounded-lg bg-surface px-4 py-2.5 text-sm font-semibold text-secondary focus-visible:outline-white"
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
