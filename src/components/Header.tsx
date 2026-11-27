import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { AppModule } from '../types/airQuality';

interface HeaderProps {
  activeModule: AppModule;
  onSelectModule: (module: AppModule) => void;
  onOpenPersonalize: () => void;
}

const NAV_ITEMS: Array<{ id: AppModule; label: string }> = [
  { id: 'monitor', label: 'Air Monitor' },
  { id: 'intelligence', label: 'Intelligence' },
  { id: 'assistant', label: 'Air Assistant' },
  { id: 'indoor', label: 'Indoor Wellness' },
  { id: 'routines', label: 'Daily Routines' },
];

export const Header: React.FC<HeaderProps> = ({
  activeModule,
  onSelectModule,
  onOpenPersonalize,
}) => {
  return (
    <header className="border-b border-[#244936]/15 bg-[#F5F0E3]">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3 px-4 py-3.5 sm:gap-6 sm:px-6 sm:py-4 lg:gap-8 lg:px-8">
        {/* Zone 1: Single-line Brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectModule('monitor')}
          className="font-display text-lg font-semibold tracking-tight text-[#244936] whitespace-nowrap shrink-0 cursor-pointer sm:text-xl"
        >
          NABHANTARA
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav
          aria-label="Primary observatory modules"
          className="hidden lg:flex items-center gap-6"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectModule(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#244936]'
                    : 'text-[#244936]/75 hover:text-[#244936]'
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 bottom-0 h-[2px] transition-opacity ${
                    isActive ? 'bg-[#244936] opacity-100' : 'opacity-0'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenPersonalize}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#244936] px-3.5 py-2 text-sm font-medium text-[#F5F0E3] hover:bg-[#172D21] transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:min-h-[40px] sm:px-4"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Personalize</span>
          </button>
        </div>
      </div>

      {/* Responsive tablet/mobile module navigation */}
      <nav
        aria-label="Mobile observatory modules"
        className="flex lg:hidden items-center gap-1 overflow-x-auto border-t border-[#244936]/10 px-4 py-2 sm:px-6"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={(e) => {
                onSelectModule(item.id);
                e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[44px] rounded-md px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer sm:text-sm ${
                isActive
                  ? 'bg-[#244936] text-[#F5F0E3]'
                  : 'text-[#244936]/85 hover:bg-[#DCE5D3]/60'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
