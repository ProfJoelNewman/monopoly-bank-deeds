import React, { useMemo, useState } from 'react';
import { ReceiptText, Search } from 'lucide-react';
import { formatCurrency, getLedgerCategoryBadge } from '../engine/monopolyEngine';
import type { LedgerCategory, LedgerEntry } from '../types/monopoly';

type FilterGroup = 'all' | 'rent' | 'deeds' | 'bank_fp' | 'trades' | 'build_mort';

const FILTER_TABS: { id: FilterGroup; label: string; cats: LedgerCategory[] }[] = [
  { id: 'all', label: 'All', cats: [] },
  { id: 'rent', label: 'Rent & P2P', cats: ['rent', 'p2p_cash'] },
  { id: 'deeds', label: 'Deeds & Auctions', cats: ['property_buy', 'auction'] },
  {
    id: 'bank_fp',
    label: 'Bank & Free Parking',
    cats: ['go', 'bank_payout', 'tax_fine', 'free_parking', 'adjustment'],
  },
  { id: 'trades', label: 'Trades', cats: ['trade', 'bankruptcy'] },
  { id: 'build_mort', label: 'Build & Mortgage', cats: ['building', 'mortgage'] },
];

export const LedgerFeed: React.FC<{ entries: LedgerEntry[]; maxHeightClass?: string }> = ({
  entries,
  maxHeightClass = 'max-h-[540px]',
}) => {
  const [filter, setFilter] = useState<FilterGroup>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const tab = FILTER_TABS.find((t) => t.id === filter);
    const q = query.trim().toLowerCase();
    return entries.filter((e) => {
      if (tab && tab.cats.length > 0 && !tab.cats.includes(e.category)) return false;
      if (q && !e.summary.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [entries, filter, query]);

  return (
    <div className="vault-card rounded-3xl overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-white/15 bg-[#12241D] space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <ReceiptText className="w-5 h-5 text-[#FFD15C]" />
            <h3 className="font-display text-base sm:text-lg font-extrabold tracking-wide text-white">
              Live Transaction Ledger
            </h3>
          </div>
          <span className="text-xs sm:text-sm font-currency font-bold text-[#FFD15C]">
            {filtered.length} entries
          </span>
        </div>

        {/* Search & Category Pills */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#B8D4C8] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter player, property, or transaction…"
            className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#0B1712] border-2 border-white/15 text-sm text-white placeholder-[#B8D4C8]/75 focus:outline-none focus:border-[#FFD15C]"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {FILTER_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`shrink-0 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold border-2 transition ${
                filter === t.id
                  ? 'bg-[#FFD15C] text-[#0B1712] border-[#FFD15C] shadow'
                  : 'bg-[#0B1712] text-[#D7EBE2] border-white/15 hover:border-[#FFD15C]/50 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className={`divide-y divide-white/10 overflow-y-auto ${maxHeightClass}`}>
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#D7EBE2] font-medium">
            No matching ledger transactions yet.
          </div>
        ) : (
          filtered.map((entry) => {
            const badge = getLedgerCategoryBadge(entry.category);
            const timeStr = new Date(entry.timestamp).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            });
            return (
              <div
                key={entry.id}
                className="px-4 sm:px-5 py-3.5 hover:bg-white/[0.04] transition flex items-start justify-between gap-3"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span
                      className={`px-2.5 py-0.5 rounded-md text-xs font-extrabold border ${badge.colorClass}`}
                    >
                      {badge.label}
                    </span>
                    <span className="text-xs font-currency font-semibold text-[#B8D4C8]">
                      {timeStr}
                    </span>
                  </div>
                  <p className="text-sm sm:text-base text-white font-medium leading-snug">
                    {entry.summary}
                  </p>
                </div>

                {entry.amount !== undefined && entry.amount > 0 && (
                  <div className="shrink-0 font-currency text-sm sm:text-base font-extrabold text-[#FFD15C] bg-[#0B1712] border border-[#FFD15C]/35 px-2.5 py-1 rounded-lg">
                    {formatCurrency(entry.amount)}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
