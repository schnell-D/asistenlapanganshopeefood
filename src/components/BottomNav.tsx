import React from 'react';
import { BarChart3, Home, Radar, Wallet } from 'lucide-react';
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
  { id: 'beranda', label: 'Beranda', icon: Home },
  { id: 'radar', label: 'Cari Area', icon: Radar },
  { id: 'pola', label: 'Pencatat', icon: BarChart3 },
  { id: 'dompet', label: 'Dompet', icon: Wallet },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onSelectTab }) => {
  return (
    <nav
      aria-label="Navigasi utama"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/[0.08] bg-[#111111]/95 backdrop-blur-md pb-safe"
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
              className={`group relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1 text-[10px] font-extrabold uppercase tracking-wider transition-all duration-200 active:scale-[0.96] sm:flex-row sm:gap-2 sm:text-xs ${
                isActive
                  ? 'text-[#C6FF4A]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-0.5 w-8 rounded-full bg-[#C6FF4A]"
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
