import React from 'react';
import { BarChart3, Radar, Wallet, Wrench } from 'lucide-react';
import type { TabId } from '../types/field';

interface BottomNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
}

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}> = [
  { id: 'radar', label: 'Radar Spot', icon: Radar },
  { id: 'pola', label: 'Pola & Riwayat', icon: BarChart3 },
  { id: 'dompet', label: 'Dompet & BBM', icon: Wallet },
  { id: 'utilitas', label: 'Utilitas', icon: Wrench },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onSelectTab }) => {
  return (
    <nav
      aria-label="Navigasi utama"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-md transition-colors duration-200 dark:border-zinc-800/90 dark:bg-zinc-950/95 pb-safe"
    >
      <div
        role="tablist"
        aria-label="Menu tab aplikasi"
        className="mx-auto grid h-14 max-w-6xl grid-cols-4 items-center px-1 sm:px-6"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`panel-${item.id}`}
              id={`tab-${item.id}`}
              onClick={() => onSelectTab(item.id)}
              className={`group relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-semibold transition-all duration-200 active:scale-[0.96] sm:flex-row sm:gap-2 sm:text-sm ${
                isActive
                  ? 'text-[#EE4D2D] dark:text-[#FF7A59]'
                  : 'text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-0.5 w-8 rounded-full bg-[#EE4D2D] dark:bg-[#FF7A59]"
                />
              )}
              <Icon
                aria-hidden={true}
                className={`h-5 w-5 shrink-0 transition-transform duration-200 ${
                  isActive ? 'scale-105' : 'group-hover:scale-105'
                }`}
              />
              <span className="truncate max-w-full whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
