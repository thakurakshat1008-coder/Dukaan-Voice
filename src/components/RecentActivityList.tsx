import {
  ArrowDownLeft,
  ArrowUpRight,
  MessageSquareText,
  Package,
  ReceiptIndianRupee,
  UserCheck,
} from 'lucide-react';
import type { ActivityEvent } from '../types';
import { formatINR, formatRelativeTime } from '../lib/businessLogic';

interface RecentActivityListProps {
  activities: ActivityEvent[];
  limit?: number;
  onViewAll?: () => void;
}

export function RecentActivityList({
  activities,
  limit = 6,
  onViewAll,
}: RecentActivityListProps) {
  const visible = activities.slice(0, limit);

  const iconForKind = (kind: ActivityEvent['kind']) => {
    switch (kind) {
      case 'sale':
        return {
          Icon: ArrowDownLeft,
          cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400',
          sign: '+',
          amountCls: 'text-emerald-700 dark:text-emerald-400',
        };
      case 'expense':
        return {
          Icon: ArrowUpRight,
          cls: 'bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400',
          sign: '-',
          amountCls: 'text-red-600 dark:text-red-400',
        };
      case 'udhaar_given':
        return {
          Icon: ReceiptIndianRupee,
          cls: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400',
          sign: '',
          amountCls: 'text-amber-700 dark:text-amber-400',
        };
      case 'udhaar_payment':
        return {
          Icon: UserCheck,
          cls: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400',
          sign: '+',
          amountCls: 'text-blue-700 dark:text-blue-400',
        };
      case 'reminder':
        return {
          Icon: MessageSquareText,
          cls: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400',
          sign: '',
          amountCls: 'text-indigo-700 dark:text-indigo-400',
        };
      case 'inventory':
      default:
        return {
          Icon: Package,
          cls: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-400',
          sign: '',
          amountCls: 'text-stone-700 dark:text-slate-300',
        };
    }
  };

  return (
    <section className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-5 sm:p-6">
      <div className="flex items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-base font-semibold text-stone-900 dark:text-white">
            Recent Shop Activity
          </h2>
          <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">
            Live timeline of sales, payments, udhaar, and inventory changes
          </p>
        </div>
        {onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            View All Ledger
          </button>
        )}
      </div>

      {visible.length === 0 ? (
        <div className="py-10 text-center text-sm text-stone-500 dark:text-slate-400">
          No activity recorded yet. Speak a command or log your first sale to get started.
        </div>
      ) : (
        <ul className="divide-y divide-[#ECE8DF] dark:divide-[#222D3B]">
          {visible.map((event) => {
            const meta = iconForKind(event.kind);
            const Icon = meta.Icon;
            return (
              <li
                key={event.id}
                className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${meta.cls}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-stone-900 dark:text-slate-100 truncate">
                      {event.title}
                    </p>
                    <p className="text-xs text-stone-500 dark:text-slate-400 truncate">
                      {event.subtitle} · {formatRelativeTime(event.timestamp)}
                    </p>
                  </div>
                </div>
                {typeof event.amount === 'number' && (
                  <span
                    className={`font-mono text-sm font-semibold tabular-nums whitespace-nowrap shrink-0 ${meta.amountCls}`}
                  >
                    {meta.sign}
                    {formatINR(event.amount)}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
