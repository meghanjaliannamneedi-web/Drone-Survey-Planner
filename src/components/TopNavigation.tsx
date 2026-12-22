import { useState } from 'react';
import { Menu, Settings, X } from 'lucide-react';
import { DRONE_IMAGES } from '../data/presets';
import type { PageId } from '../types/survey';

interface TopNavigationProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
}

const NAV_ITEMS: Array<{ id: PageId; label: string }> = [
  { id: 'map2d', label: 'Live Planner' },
  { id: 'explorer3d', label: '3D Explorer' },
  { id: 'dashboard', label: 'Overview' },
  { id: 'missions', label: 'Missions' },
  { id: 'fleet', label: 'Drone Fleet' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'safety', label: 'Safety' },
  { id: 'logs', label: 'Flight Logs' },
];

export function TopNavigation({ activePage, onNavigate }: TopNavigationProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (id: PageId) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-[#1A2433] bg-[#080B10]/95">
      <div className="mx-auto flex h-14 max-w-[1520px] items-center justify-between gap-6 px-4 sm:px-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('map2d')}
          className="font-display text-sm sm:text-base font-semibold tracking-[0.06em] uppercase text-[#F5F7FA] hover:text-[#B7E3A0] transition-colors whitespace-nowrap shrink-0"
        >
          Drone Survey Planner
        </button>

        {/* Zone 2: Clean single-line typography nav links */}
        <nav className="hidden lg:flex items-center gap-5" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative py-1 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'text-[#B7E3A0]' : 'text-[#9AA5B4] hover:text-[#F5F7FA]'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-[#B7E3A0]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Settings action & operator profile */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleNav('settings')}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
              activePage === 'settings'
                ? 'border-[#B7E3A0]/60 bg-[#B7E3A0]/12 text-[#B7E3A0]'
                : 'border-[#1E2A3A] text-[#9AA5B4] hover:border-[#2C3E55] hover:text-[#F5F7FA]'
            }`}
            aria-label="Open settings"
            title="Settings & API Key"
          >
            <Settings className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => handleNav('settings')}
            className="hidden sm:flex h-8 w-8 overflow-hidden rounded-full border border-[#243245] bg-[#131C28]"
            aria-label="Operator profile and settings"
            title="Operator Settings"
          >
            <img
              src={DRONE_IMAGES.operatorAvatar}
              alt="Survey operator profile"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex lg:hidden h-8 w-8 items-center justify-center rounded-md border border-[#1E2A3A] text-[#DCE4EE]"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <nav
          className="border-t border-[#1A2433] bg-[#0B1018] px-4 py-3 lg:hidden"
          aria-label="Mobile navigation"
        >
          <div className="grid grid-cols-2 gap-1.5">
            {NAV_ITEMS.map((item) => {
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`rounded-md px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#B7E3A0]/15 text-[#B7E3A0]'
                      : 'text-[#C8D3E0] hover:bg-[#151F2E]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => handleNav('settings')}
              className={`rounded-md px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                activePage === 'settings'
                  ? 'bg-[#B7E3A0]/15 text-[#B7E3A0]'
                  : 'text-[#C8D3E0] hover:bg-[#151F2E]'
              }`}
            >
              Settings
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
