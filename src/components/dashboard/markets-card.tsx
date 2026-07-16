"use client";

import {
  ArrowDownRight,
  ArrowUpRight,
  ChartLine,
} from "@appica/icons-react";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@appica/ui-react/tabs";
import { marketQuoteGroups } from "@/data/command-center";
import { CardShell } from "@/components/dashboard/card-shell";
import type {
  FinanceDashboardData,
  FinanceMarketAssetData,
} from "@/lib/dashboard-repository";
import { cn } from "@/lib/utils";

interface MarketsCardProps {
  markets?: FinanceDashboardData["markets"];
}

export function MarketsCard({ markets = defaultMarketsData }: MarketsCardProps) {
  return (
    <CardShell
      title="Markets"
      icon={ChartLine}
      action={
        <span className="text-xs text-foreground-muted">
          {markets.demoLabel}
        </span>
      }
      contentClassName="px-0 pb-0"
    >
      <Tabs
        defaultValue="market"
        variant="line"
        size="sm"
        className="w-full flex-col gap-0"
      >
        <div className="border-b border-border px-5">
          <TabsList
            aria-label="Market quote type"
            className="self-start justify-start gap-6"
          >
            {markets.categories.map((category) => (
              <TabsTrigger key={category.id} value={category.id}>
                {category.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {markets.categories.map((category) => (
          <TabsContent
            key={category.id}
            value={category.id}
            className="w-full px-5 py-4"
          >
            <ul className="divide-y divide-border">
              {markets.assetsByCategory[category.id].map((asset) => (
                <MarketQuoteRow key={asset.id} asset={asset} />
              ))}
            </ul>
            <p className="mt-4 border-t border-border pt-4 text-xs leading-5 text-foreground-muted">
              Demo market data is fictional placeholder content and is not live
              financial data.
            </p>
          </TabsContent>
        ))}
      </Tabs>
    </CardShell>
  );
}

function MarketQuoteRow({ asset }: { asset: FinanceMarketAssetData }) {
  const DirectionIcon =
    asset.direction === "up"
      ? ArrowUpRight
      : asset.direction === "down"
        ? ArrowDownRight
        : null;

  return (
    <li className="grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-2 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-foreground-intense">
          {asset.name}
        </p>
        {asset.symbol ? (
          <p className="mt-1 text-xs text-foreground-muted">{asset.symbol}</p>
        ) : null}
      </div>
      <div className="text-right">
        <p className="text-sm font-semibold text-foreground-intense">
          {asset.displayPrice}
        </p>
        <p
          aria-label={asset.movementAriaLabel}
          className={cn(
            "mt-1 flex items-center justify-end gap-1 text-xs",
            asset.direction === "flat"
              ? "text-foreground-subtle"
              : "text-foreground-muted",
          )}
        >
          {DirectionIcon ? (
            <DirectionIcon size={14} aria-hidden="true" />
          ) : (
            <span aria-hidden="true">0</span>
          )}
          <span>{asset.movementLabel}</span>
        </p>
      </div>
    </li>
  );
}

const defaultMarketsData = {
  categories: [
    { id: "market", label: "Market Data" },
    { id: "crypto", label: "Crypto" },
  ],
  assetsByCategory: {
    market: mapMockQuoteGroup("markets", "market"),
    crypto: mapMockQuoteGroup("crypto", "crypto"),
  },
  assetCountByCategory: {
    market: mapMockQuoteGroup("markets", "market").length,
    crypto: mapMockQuoteGroup("crypto", "crypto").length,
  },
  demoLabel: "Demo market data",
} satisfies FinanceDashboardData["markets"];

function mapMockQuoteGroup(
  groupId: "markets" | "crypto",
  category: "market" | "crypto",
) {
  const group = marketQuoteGroups.find((candidate) => candidate.id === groupId);

  return (
    group?.quotes.map((quote, index) => ({
      id: quote.id,
      name: quote.name,
      symbol: quote.symbol,
      displayPrice: quote.value,
      dailyChangePercent: Number(quote.change.replace("%", "")),
      direction: quote.direction,
      movementLabel: quote.change,
      movementAriaLabel:
        quote.direction === "up" ? `Up ${quote.change}` : `Down ${quote.change}`,
      category,
      order: index + 1,
    })) ?? []
  );
}
