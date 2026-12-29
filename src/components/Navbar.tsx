import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { STORE_NAME } from '../utils/store.ts';

interface NavbarProps {
  route: 'store' | 'admin';
  isAdminAuthenticated: boolean;
  onNavigateStore: (sectionId?: string) => void;
  onNavigateAdmin: () => void;
}

export function Navbar({
  route,
  isAdminAuthenticated,
  onNavigateStore,
  onNavigateAdmin,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLink = (sectionId?: string) => {
    setMobileOpen(false);
    onNavigateStore(sectionId);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#05060a]/72 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-5 sm:px-8">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => handleLink('top')}
          className="font-display cursor-pointer whitespace-nowrap shrink-0 text-sm font-bold tracking-[0.14em] text-white transition-colors hover:text-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 sm:text-base"
        >
          {STORE_NAME}
        </button>

        {/* Zone 2: Navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-7 text-sm font-medium text-slate-300 md:flex"
        >
          <button
            type="button"
            onClick={() => handleLink('top')}
            className={`cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-white ${
              route === 'store' ? 'text-white' : 'text-slate-400'
            }`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => handleLink('catalog')}
            className="cursor-pointer whitespace-nowrap shrink-0 text-slate-300 transition-colors hover:text-white"
          >
            Apps
          </button>
          <button
            type="button"
            onClick={() => handleLink('about')}
            className="cursor-pointer whitespace-nowrap shrink-0 text-slate-300 transition-colors hover:text-white"
          >
            About
          </button>
          <button
            type="button"
            onClick={() => handleLink('contact')}
            className="cursor-pointer whitespace-nowrap shrink-0 text-slate-300 transition-colors hover:text-white"
          >
            Contact
          </button>
          {isAdminAuthenticated && (
            <button
              type="button"
              onClick={onNavigateAdmin}
              className={`cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-sky-200 ${
                route === 'admin' ? 'text-sky-300' : 'text-sky-400/90'
              }`}
            >
              Dashboard
            </button>
          )}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {route === 'admin' ? (
            <button
              type="button"
              onClick={() => handleLink('top')}
              className="hidden cursor-pointer whitespace-nowrap shrink-0 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-slate-950 transition-all hover:bg-sky-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 md:inline-flex"
            >
              View Store
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleLink('catalog')}
              className="hidden cursor-pointer whitespace-nowrap shrink-0 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-slate-950 transition-all hover:bg-sky-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 md:inline-flex"
            >
              Explore Catalog
            </button>
          )}

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-200 transition-colors hover:bg-white/[0.09] md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="border-t border-white/[0.08] bg-[#070910]/95 px-5 py-4 backdrop-blur-xl md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => handleLink('top')}
              className="flex min-h-11 w-full cursor-pointer items-center rounded-lg px-3 text-left text-sm font-medium text-slate-200 transition-colors hover:bg-white/[0.06]"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => handleLink('catalog')}
              className="flex min-h-11 w-full cursor-pointer items-center rounded-lg px-3 text-left text-sm font-medium text-slate-200 transition-colors hover:bg-white/[0.06]"
            >
              Apps
            </button>
            <button
              type="button"
              onClick={() => handleLink('about')}
              className="flex min-h-11 w-full cursor-pointer items-center rounded-lg px-3 text-left text-sm font-medium text-slate-200 transition-colors hover:bg-white/[0.06]"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => handleLink('contact')}
              className="flex min-h-11 w-full cursor-pointer items-center rounded-lg px-3 text-left text-sm font-medium text-slate-200 transition-colors hover:bg-white/[0.06]"
            >
              Contact
            </button>
            {isAdminAuthenticated && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onNavigateAdmin();
                }}
                className="flex min-h-11 w-full cursor-pointer items-center rounded-lg px-3 text-left text-sm font-medium text-sky-300 transition-colors hover:bg-white/[0.06]"
              >
                Dashboard
              </button>
            )}
            <button
              type="button"
              onClick={() => handleLink(route === 'admin' ? 'top' : 'catalog')}
              className="mt-2 flex min-h-11 w-full cursor-pointer items-center justify-center rounded-lg bg-white px-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-sky-200"
            >
              {route === 'admin' ? 'View Store' : 'Browse Apps'}
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
