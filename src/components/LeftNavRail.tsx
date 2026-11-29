import React from 'react';
import {
  LayoutGrid,
  MapPin,
  Shirt,
  FileCheck2,
  Wallet,
  Share2,
  Sparkles,
} from 'lucide-react';
import type { WorkspaceSection } from '../types/trip';

interface LeftNavRailProps {
  activeSection: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
  onOpenStylist: () => void;
}

const NAV_ITEMS: Array<{
  id: WorkspaceSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: LayoutGrid },
  { id: 'itinerary', label: 'Itinerary', shortLabel: 'Itinerary', icon: MapPin },
  { id: 'outfits', label: 'Outfits & Packing', shortLabel: 'Outfits', icon: Shirt },
  { id: 'bookings', label: 'Bookings & Docs', shortLabel: 'Docs', icon: FileCheck2 },
  { id: 'budget', label: 'Budget', shortLabel: 'Budget', icon: Wallet },
  { id: 'share', label: 'Shareable Guide', shortLabel: 'Guide', icon: Share2 },
];

export const LeftNavRail: React.FC<LeftNavRailProps> = ({
  activeSection,
  onSelectSection,
  onOpenStylist,
}) => {
  return (
    <>
      {/* Desktop Left Navigation Rail */}
      <nav
        aria-label="Workspace sections"
        className="no-print hidden md:flex flex-col justify-between w-[88px] lg:w-[104px] shrink-0 border-r border-[#EBEBEB] bg-white py-4 px-2 select-none"
      >
        <div className="flex flex-col gap-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`group flex flex-col items-center justify-center gap-1.5 px-2 py-2.5 rounded-xl text-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#222222] ${
                  active
                    ? 'bg-[#FF385C]/8 text-[#FF385C]'
                    : 'text-[#717171] hover:bg-[#F7F7F7] hover:text-[#222222]'
                }`}
              >
                <Icon
                  className={`w-5 h-5 ${
                    active ? 'stroke-[2.2]' : 'stroke-[1.75]'
                  }`}
                />
                <span className="text-[11px] font-medium leading-tight">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>

        <div className="pt-3 border-t border-[#EBEBEB]">
          <button
            type="button"
            onClick={onOpenStylist}
            className="w-full flex flex-col items-center justify-center gap-1.5 px-2 py-2.5 rounded-xl bg-[#F7F7F7] hover:bg-[#EBEBEB]/60 text-[#222222] transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-[#FF385C]" />
            <span className="text-[11px] font-semibold leading-tight">
              AI Stylist
            </span>
          </button>
        </div>
      </nav>

      {/* Mobile Compact Horizontal Bottom Bar (<= 15% viewport height) */}
      <nav
        aria-label="Mobile workspace sections"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#EBEBEB] px-1 py-1.5 flex items-center justify-around"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-lg min-w-[48px] min-h-[44px] ${
                active ? 'text-[#FF385C]' : 'text-[#717171]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] font-medium whitespace-nowrap">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
