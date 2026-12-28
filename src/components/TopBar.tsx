import { Download } from 'lucide-react';

export type WorkspaceTab = 'studio' | 'sheet' | 'compare' | 'atlas' | 'boss';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onExportPng: () => void;
  exportDisabled?: boolean;
}

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'studio', label: 'Studio' },
  { id: 'sheet', label: 'Sprite Sheet' },
  { id: 'compare', label: 'Compare' },
  { id: 'atlas', label: 'Atlas JSON' },
  { id: 'boss', label: 'Boss File' },
];

export function TopBar({
  activeTab,
  onSelectTab,
  onExportPng,
  exportDisabled,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/8 bg-[#0E1014]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('studio')}
          className="font-display text-lg font-bold tracking-tight text-[#F1F3F5] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E5A93B]"
        >
          Griffin Forge
        </button>

        {/* Zone 2: Clean single-line text navigation */}
        <nav
          aria-label="Primary workspace views"
          className="hidden md:flex items-center gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E5A93B] ${
                  isActive
                    ? 'text-[#F1F3F5]'
                    : 'text-[#8E99AB] hover:text-[#D5DCE6]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 bottom-0 left-0 h-[2px] bg-[#E5A93B]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onExportPng}
            disabled={exportDisabled}
            className="inline-flex items-center gap-2 rounded-md bg-[#E5A93B] px-3.5 py-2 text-xs font-semibold text-[#0E1014] transition-colors hover:bg-[#EEB954] disabled:opacity-40 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A93B]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export PNG Sheet</span>
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="Mobile workspace views"
        className="flex md:hidden items-center justify-between gap-0.5 overflow-x-auto border-t border-white/6 px-2"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectTab(item.id)}
              className={`relative px-2 py-2.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                isActive ? 'text-[#F1F3F5]' : 'text-[#8E99AB]'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute right-2 bottom-0 left-2 h-[2px] bg-[#E5A93B]"
                />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
