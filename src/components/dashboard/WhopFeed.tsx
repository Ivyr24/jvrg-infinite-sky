'use client';

import * as React from 'react';
import { ART_TOKENS } from '@/lib/art-system';
import type { DataMode, WhopOrder } from '@/lib/types';
import { cn, formatCurrency } from '@/lib/utils';
import { DuotoneIcon } from '@/components/icons/DuotoneIcons';
import { DuotonePillBadge } from '@/components/icons/DuotonePillBadge';

export interface WhopFeedProps {
  orders: WhopOrder[];
  dataMode: DataMode;
  activeBrandId?: string;
  className?: string;
}

export function WhopFeed({
  orders,
  dataMode,
  activeBrandId,
  className,
}: WhopFeedProps) {
  const visibleOrders = React.useMemo(() => orders.slice(0, 4), [orders]);

  return (
    <section
      aria-label="Whop Recent Checkouts"
      className={cn(
        'overflow-hidden rounded-2xl border border-slate-900/[0.08] bg-white p-3.5 shadow-[0_14px_38px_rgba(14,32,96,0.12)] [@media(max-height:780px)]:p-3',
        className,
      )}
    >
      {/* Editorial list header + Finance green badge */}
      <div className="mb-2 flex items-center justify-between gap-2 border-b border-slate-900/[0.06] pb-2 [@media(max-height:780px)]:mb-1.5 [@media(max-height:780px)]:pb-1.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-mono text-[10px] font-medium uppercase tracking-[0.09em] text-slate-500">
              WHOP · RECENT CHECKOUTS
            </h3>
            <span
              className={cn(
                'h-1.5 w-1.5 shrink-0 rounded-full',
                dataMode === 'live'
                  ? visibleOrders.length > 0
                    ? 'bg-[#129A67]'
                    : 'bg-slate-300'
                  : undefined,
              )}
              style={
                dataMode === 'preview'
                  ? { backgroundColor: ART_TOKENS.colors.solarOrange }
                  : undefined
              }
              title={dataMode === 'live' ? 'Live Whop API' : 'Preview Mode'}
            />
          </div>
        </div>

        <DuotonePillBadge
          icon="finance"
          label="Finance"
          tone="green"
          size="xs"
        />
      </div>

      {visibleOrders.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-900/[0.1] bg-[#FAF9F6] px-4 py-4 text-center [@media(max-height:780px)]:py-3">
          <div className="mb-1.5 flex h-8 w-8 items-center justify-center rounded-full border border-[#06A5B8]/25 bg-[#E7F9FB]">
            <DuotoneIcon name="sync" tone="cyan" size={16} />
          </div>
          <p className="text-[12px] font-medium text-slate-800">
            {dataMode === 'live'
              ? 'Nenhuma venda sincronizada ainda'
              : 'Nenhum checkout recente'}
          </p>
          <p className="mt-0.5 max-w-[235px] text-[11px] leading-snug text-slate-500">
            {dataMode === 'live'
              ? 'Conecte sua WHOP_API_KEY ou alterne para Preview no menu inferior.'
              : 'Os pedidos recentes da Whop aparecerão aqui.'}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-900/[0.06] [@media(max-height:750px)]:max-h-[116px] [@media(max-height:750px)]:overflow-y-auto">
          {visibleOrders.map((order) => {
            const isActiveBrand =
              activeBrandId !== undefined && order.brandId === activeBrandId;

            return (
              <li
                key={order.id}
                className="flex items-center justify-between gap-2 py-1.5 first:pt-0.5 last:pb-0.5 [@media(max-height:780px)]:py-1"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[#129A67]/20 bg-[#E8F8F0]"
                  >
                    <DuotoneIcon name="store" tone="green" size={12} />
                  </span>

                  <p
                    className={cn(
                      'min-w-0 flex-1 truncate text-[12px] leading-tight tracking-[-0.01em]',
                      isActiveBrand
                        ? 'font-medium text-slate-900'
                        : 'font-normal text-slate-700',
                    )}
                    title={
                      order.customerHint
                        ? `${order.productName} · ${order.customerHint}`
                        : order.productName
                    }
                  >
                    <span>{order.productName}</span>
                    {order.customerHint ? (
                      <span className="ml-1.5 text-[10.5px] font-normal text-slate-400">
                        · {order.customerHint}
                      </span>
                    ) : null}
                  </p>
                </div>

                <div className="flex shrink-0 items-baseline gap-2 tabular-nums">
                  <span className="text-[12px] font-semibold leading-tight text-slate-950">
                    {formatCurrency(order.amount, {
                      currency: order.currency === 'BRL' ? 'BRL' : 'USD',
                    })}
                  </span>
                  <span className="w-6 text-right font-mono text-[10px] text-slate-400">
                    {order.relativeTime}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default WhopFeed;
