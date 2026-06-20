import React, { useState } from "react";
import {
  useGetMarketOrders,
  getGetMarketOrdersQueryKey,
  useGetOrderHistory,
  getGetOrderHistoryQueryKey,
  useGetWalletTransactions,
  getGetWalletTransactionsQueryKey,
  useGetTradeSummary,
  getGetTradeSummaryQueryKey,
  useGetWallet,
  getGetWalletQueryKey,
  useGetWalletJournal,
  getGetWalletJournalQueryKey,
} from "@workspace/api-client-react";
import { CharacterSelector } from "@/components/CharacterSelector";
import { formatIsk, formatDateTime } from "@/lib/formatters";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ArrowRightLeft,
  TrendingUp,
  TrendingDown,
  Clock,
  Wallet,
  ListOrdered,
  BookOpen,
} from "lucide-react";

function formatRefType(refType: string): string {
  return refType
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function Trade() {
  const [characterId, setCharacterId] = useState<number | null>(null);

  const { data: summary, isLoading: isLoadingSummary } = useGetTradeSummary(
    characterId as number,
    { query: { enabled: !!characterId, queryKey: getGetTradeSummaryQueryKey(characterId as number) } }
  );

  const { data: wallet, isLoading: isLoadingWallet } = useGetWallet(characterId as number, {
    query: { enabled: !!characterId, queryKey: getGetWalletQueryKey(characterId as number) },
  });

  const { data: orders, isLoading: isLoadingOrders } = useGetMarketOrders(characterId as number, {
    query: { enabled: !!characterId, queryKey: getGetMarketOrdersQueryKey(characterId as number) },
  });

  const { data: transactions, isLoading: isLoadingTransactions } = useGetWalletTransactions(
    characterId as number,
    { query: { enabled: !!characterId, queryKey: getGetWalletTransactionsQueryKey(characterId as number) } }
  );

  const { data: journal, isLoading: isLoadingJournal } = useGetWalletJournal(
    characterId as number,
    { query: { enabled: !!characterId, queryKey: getGetWalletJournalQueryKey(characterId as number) } }
  );

  const activeBuyOrders = orders?.filter((o) => o.isBuyOrder && o.state === "active") || [];
  const activeSellOrders = orders?.filter((o) => !o.isBuyOrder && o.state === "active") || [];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end border-b border-border pb-2">
        <h2 className="text-2xl font-bold tracking-tight uppercase text-primary flex items-center gap-2">
          <ArrowRightLeft className="h-6 w-6" /> Market Terminal
        </h2>
        <CharacterSelector selectedId={characterId} onSelect={setCharacterId} />
      </div>

      {!characterId ? (
        <div className="p-12 text-center text-muted-foreground border border-dashed border-border rounded-lg">
          Please select a character to view market data.
        </div>
      ) : (
        <>
          {/* Summary Panel */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card className="bg-card border-border">
              <CardContent className="p-4 flex flex-col justify-center h-full">
                <div className="text-xs text-muted-foreground uppercase mb-1 flex items-center gap-1">
                  <Wallet className="w-3 h-3" /> Liquid ISK
                </div>
                <div className="text-xl font-mono font-bold text-emerald-500 truncate">
                  {isLoadingWallet ? (
                    <Skeleton className="h-6 w-32" />
                  ) : (
                    formatIsk(wallet?.balance)
                  )}
                </div>
              </CardContent>
            </Card>

            {isLoadingSummary ? (
              <>
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </>
            ) : summary ? (
              <>
                <Card className="bg-card border-border">
                  <CardContent className="p-4 flex flex-col justify-center h-full">
                    <div className="text-xs text-muted-foreground uppercase mb-1 flex items-center gap-1">
                      <ListOrdered className="w-3 h-3" /> Active Orders
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-sm font-mono">
                        <span className="text-green-500 font-bold">{summary.activeBuyOrders}</span>{" "}
                        BUY
                      </div>
                      <div className="text-muted-foreground">|</div>
                      <div className="text-sm font-mono">
                        <span className="text-blue-500 font-bold">{summary.activeSellOrders}</span>{" "}
                        SELL
                      </div>
                    </div>
                  </CardContent>
                </Card>
                <Card className="bg-card border-border">
                  <CardContent className="p-4 flex flex-col justify-center h-full">
                    <div className="text-xs text-muted-foreground uppercase mb-1 flex items-center gap-1">
                      <TrendingDown className="w-3 h-3 text-green-500" /> Total Buy Escrow
                    </div>
                    <div className="text-lg font-mono font-bold truncate">
                      {formatIsk(summary.totalBuyEscrow)}
                    </div>
                  </CardContent>
                </Card>
                <Card className="bg-card border-border">
                  <CardContent className="p-4 flex flex-col justify-center h-full">
                    <div className="text-xs text-muted-foreground uppercase mb-1 flex items-center gap-1">
                      <TrendingUp className="w-3 h-3 text-blue-500" /> Total Sell Value
                    </div>
                    <div className="text-lg font-mono font-bold truncate text-primary">
                      {formatIsk(summary.totalSellValue)}
                    </div>
                  </CardContent>
                </Card>
              </>
            ) : null}
          </div>

          <Tabs defaultValue="sell" className="w-full">
            <TabsList className="bg-card border border-border mb-4">
              <TabsTrigger
                value="sell"
                className="data-[state=active]:bg-blue-600/20 data-[state=active]:text-blue-400"
              >
                Sell Orders ({activeSellOrders.length})
              </TabsTrigger>
              <TabsTrigger
                value="buy"
                className="data-[state=active]:bg-green-600/20 data-[state=active]:text-green-400"
              >
                Buy Orders ({activeBuyOrders.length})
              </TabsTrigger>
              <TabsTrigger
                value="transactions"
                className="data-[state=active]:bg-primary/20 data-[state=active]:text-primary"
              >
                <Clock className="w-4 h-4 mr-2" /> Transactions
              </TabsTrigger>
              <TabsTrigger
                value="journal"
                className="data-[state=active]:bg-primary/20 data-[state=active]:text-primary"
              >
                <BookOpen className="w-4 h-4 mr-2" /> Wallet Journal
              </TabsTrigger>
            </TabsList>

            <TabsContent value="sell">
              <OrderTable orders={activeSellOrders} isLoading={isLoadingOrders} type="sell" />
            </TabsContent>

            <TabsContent value="buy">
              <OrderTable orders={activeBuyOrders} isLoading={isLoadingOrders} type="buy" />
            </TabsContent>

            <TabsContent value="transactions">
              <Card className="bg-card border-border overflow-hidden">
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="text-xs text-muted-foreground uppercase bg-secondary/50 border-b border-border">
                        <tr>
                          <th className="px-4 py-3 font-mono font-normal">Date</th>
                          <th className="px-4 py-3 font-mono font-normal">Type</th>
                          <th className="px-4 py-3 font-mono font-normal">Item</th>
                          <th className="px-4 py-3 font-mono font-normal text-right">Quantity</th>
                          <th className="px-4 py-3 font-mono font-normal text-right">Unit Price</th>
                          <th className="px-4 py-3 font-mono font-normal text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {isLoadingTransactions ? (
                          <tr>
                            <td colSpan={6} className="p-4">
                              <Skeleton className="h-8 w-full" />
                            </td>
                          </tr>
                        ) : !transactions || transactions.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="p-8 text-center text-muted-foreground">
                              No recent transactions found.
                            </td>
                          </tr>
                        ) : (
                          transactions.map((tx) => (
                            <tr
                              key={tx.transactionId}
                              className="hover:bg-secondary/30 transition-colors"
                            >
                              <td className="px-4 py-3 text-xs font-mono text-muted-foreground whitespace-nowrap">
                                {formatDateTime(tx.date)}
                              </td>
                              <td className="px-4 py-3">
                                {tx.isBuy ? (
                                  <span className="text-xs font-mono bg-green-500/10 text-green-500 px-2 py-1 rounded">
                                    BOUGHT
                                  </span>
                                ) : (
                                  <span className="text-xs font-mono bg-blue-500/10 text-blue-500 px-2 py-1 rounded">
                                    SOLD
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3 font-medium text-foreground truncate max-w-[200px]">
                                {tx.typeName}
                              </td>
                              <td className="px-4 py-3 text-right font-mono">
                                {tx.quantity.toLocaleString()}
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-muted-foreground">
                                {formatIsk(tx.unitPrice)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono font-bold">
                                <span className={tx.isBuy ? "text-destructive" : "text-green-500"}>
                                  {tx.isBuy ? "-" : "+"}
                                  {formatIsk(tx.unitPrice * tx.quantity)}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="journal">
              <Card className="bg-card border-border overflow-hidden">
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="text-xs text-muted-foreground uppercase bg-secondary/50 border-b border-border">
                        <tr>
                          <th className="px-4 py-3 font-mono font-normal">Date</th>
                          <th className="px-4 py-3 font-mono font-normal">Type</th>
                          <th className="px-4 py-3 font-mono font-normal">Description / Party</th>
                          <th className="px-4 py-3 font-mono font-normal text-right">Amount</th>
                          <th className="px-4 py-3 font-mono font-normal text-right">Balance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {isLoadingJournal ? (
                          <tr>
                            <td colSpan={5} className="p-4">
                              <Skeleton className="h-8 w-full" />
                            </td>
                          </tr>
                        ) : !journal || journal.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="p-8 text-center text-muted-foreground">
                              No journal entries found.
                            </td>
                          </tr>
                        ) : (
                          journal.slice(0, 500).map((entry) => (
                            <tr
                              key={entry.id}
                              className="hover:bg-secondary/30 transition-colors"
                            >
                              <td className="px-4 py-2.5 text-xs font-mono text-muted-foreground whitespace-nowrap">
                                {formatDateTime(entry.date)}
                              </td>
                              <td className="px-4 py-2.5">
                                <span className="text-xs font-mono bg-secondary text-muted-foreground px-2 py-0.5 rounded whitespace-nowrap">
                                  {formatRefType(entry.refType)}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 max-w-[260px]">
                                <div className="text-xs text-foreground truncate">
                                  {entry.description || entry.reason || "—"}
                                </div>
                                {(entry.firstPartyName || entry.secondPartyName) && (
                                  <div className="text-xs text-muted-foreground truncate mt-0.5">
                                    {[entry.firstPartyName, entry.secondPartyName]
                                      .filter(Boolean)
                                      .join(" → ")}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono font-bold whitespace-nowrap">
                                <span
                                  className={
                                    (entry.amount ?? 0) >= 0 ? "text-green-500" : "text-red-400"
                                  }
                                >
                                  {(entry.amount ?? 0) >= 0 ? "+" : ""}
                                  {formatIsk(entry.amount ?? 0)}
                                </span>
                                {entry.tax != null && entry.tax !== 0 && (
                                  <div className="text-xs text-muted-foreground font-normal">
                                    tax {formatIsk(entry.tax)}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono text-muted-foreground whitespace-nowrap">
                                {entry.balance != null ? formatIsk(entry.balance) : "—"}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}

function OrderTable({
  orders,
  isLoading,
  type,
}: {
  orders: any[];
  isLoading: boolean;
  type: "sell" | "buy";
}) {
  if (isLoading) {
    return (
      <Card className="bg-card border-border">
        <CardContent className="p-4">
          <Skeleton className="h-32 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="p-8 text-center text-muted-foreground border border-border bg-card rounded-lg">
        No active {type} orders found.
      </div>
    );
  }

  return (
    <Card className="bg-card border-border overflow-hidden">
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground uppercase bg-secondary/50 border-b border-border">
              <tr>
                <th className="px-4 py-3 font-mono font-normal">Item</th>
                <th className="px-4 py-3 font-mono font-normal text-right">Progress</th>
                <th className="px-4 py-3 font-mono font-normal text-right">
                  Vol (Remain / Total)
                </th>
                <th className="px-4 py-3 font-mono font-normal text-right">Price</th>
                <th className="px-4 py-3 font-mono font-normal text-right">Total Value</th>
                <th className="px-4 py-3 font-mono font-normal">Location</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {orders.map((order) => {
                const filled = order.volumeTotal - order.volumeRemain;
                const percent = (filled / order.volumeTotal) * 100;

                return (
                  <tr key={order.orderId} className="hover:bg-secondary/30 transition-colors">
                    <td className="px-4 py-3 font-medium text-foreground">{order.typeName}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <span className="text-xs font-mono">{percent.toFixed(1)}%</span>
                        <div className="w-16 h-1.5 bg-secondary rounded-full overflow-hidden">
                          <div
                            className={`h-full ${type === "sell" ? "bg-blue-500" : "bg-green-500"}`}
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-muted-foreground">
                      <span className="text-foreground">
                        {order.volumeRemain.toLocaleString()}
                      </span>{" "}
                      / {order.volumeTotal.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      <span className={type === "sell" ? "text-blue-400" : "text-green-400"}>
                        {formatIsk(order.price)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold">
                      {formatIsk(order.price * order.volumeRemain)}
                    </td>
                    <td
                      className="px-4 py-3 text-xs text-muted-foreground truncate max-w-[200px]"
                      title={order.locationName}
                    >
                      {order.locationName}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
