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
  maxHeightClass = 'max-h-[480px]',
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
    <div className="rounded-2xl bg-[#141D1A] border border-white/10 overflow-hidden">
      <div className="p-4 border-b border-white/10 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ReceiptText className="w-4 h-4 text-[#D4AF37]" />
            <h3 className="font-display text-sm font-bold tracking-wide text-[#F5F7F6]">
              Live Transaction Ledger
            </h3>
          </div>
          <span className="text-xs font-currency text-[#98ABA4]">{filtered.length} entries</span>
        </div>

        {/* Search & Category Pills */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#98ABA4] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter player, property, or transaction…"
            className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#0D1311] border border-white/10 text-xs text-[#F5F7F6] placeholder-[#98ABA4]/70 focus:outline-none focus:border-[#D4AF37]/50"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {FILTER_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                filter === t.id
                  ? 'bg-[#D4AF37] text-[#0D1311] border-[#D4AF37]'
                  : 'bg-[#0D1311] text-[#98ABA4] border-white/10 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className={`divide-y divide-white/5 overflow-y-auto ${maxHeightClass}`}>
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#98ABA4]">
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
                className="px-4 py-3 hover:bg-white/[0.02] transition flex items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border ${badge.colorClass}`}
                    >
                      {badge.label}
                    </span>
                    <span className="text-[11px] font-currency text-[#98ABA4]">{timeStr}</span>
                  </div>
                  <p className="text-xs text-[#E5ECE9] leading-relaxed">{entry.summary}</p>
                </div>

                {entry.amount !== undefined && entry.amount > 0 && (
                  <div className="shrink-0 font-currency text-xs font-bold text-[#D4AF37] pt-0.5">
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
