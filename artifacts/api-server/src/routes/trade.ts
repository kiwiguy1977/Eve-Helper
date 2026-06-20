import { Router } from "express";
import { getWalletBalance, getWalletTransactions, getMarketOrders, getOrderHistory, resolveNames } from "../lib/esi";
import { requireAuth } from "../middlewares/requireAuth";

const router = Router();

router.get("/characters/:characterId/wallet", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params['characterId'] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  const balance = await getWalletBalance(characterId);
  return res.json({ balance });
});

router.get("/characters/:characterId/wallet/transactions", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params['characterId'] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  let txs: Awaited<ReturnType<typeof getWalletTransactions>> = [];
  try {
    txs = await getWalletTransactions(characterId);
  } catch {
    return res.json([]);
  }
  const typeIds = [...new Set(txs.map((t) => t.type_id))];
  const locationIds = [...new Set(txs.map((t) => t.location_id))];
  const names = await resolveNames([...typeIds, ...locationIds]);

  const result = txs.slice(0, 100).map((t) => ({
    transactionId: t.transaction_id,
    date: t.date,
    quantity: t.quantity,
    typeId: t.type_id,
    typeName: names.get(t.type_id) ?? `Type ${t.type_id}`,
    unitPrice: t.unit_price,
    isBuy: t.is_buy,
    locationName: names.get(t.location_id) ?? `Location ${t.location_id}`,
  }));

  return res.json(result);
});

async function enrichOrders(orders: Awaited<ReturnType<typeof getMarketOrders>>) {
  const typeIds = [...new Set(orders.map((o) => o.type_id))];
  const locationIds = [...new Set(orders.map((o) => o.location_id))];
  const names = await resolveNames([...typeIds, ...locationIds]);

  return orders.map((o) => ({
    orderId: o.order_id,
    typeId: o.type_id,
    typeName: names.get(o.type_id) ?? `Type ${o.type_id}`,
    price: o.price,
    volumeRemain: o.volume_remain,
    volumeTotal: o.volume_total,
    isBuyOrder: o.is_buy_order,
    locationName: names.get(o.location_id) ?? `Location ${o.location_id}`,
    issued: o.issued,
    duration: o.duration,
    state: o.state,
    escrow: o.escrow ?? null,
  }));
}

router.get("/characters/:characterId/orders", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params['characterId'] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  const orders = await getMarketOrders(characterId);
  return res.json(await enrichOrders(orders));
});

router.get("/characters/:characterId/orders/history", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params['characterId'] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  const orders = await getOrderHistory(characterId);
  return res.json(await enrichOrders(orders.slice(0, 100)));
});

router.get("/characters/:characterId/trade/summary", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params['characterId'] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  const [orders, txs] = await Promise.all([
    getMarketOrders(characterId),
    getWalletTransactions(characterId).catch(() => [] as Awaited<ReturnType<typeof getWalletTransactions>>),
  ]);

  const sellOrders = orders.filter((o) => !o.is_buy_order);
  const buyOrders = orders.filter((o) => o.is_buy_order);
  const totalSellValue = sellOrders.reduce((sum, o) => sum + o.price * o.volume_remain, 0);
  const totalBuyEscrow = buyOrders.reduce((sum, o) => sum + (o.escrow ?? 0), 0);

  return res.json({
    activeSellOrders: sellOrders.length,
    activeBuyOrders: buyOrders.length,
    totalSellValue,
    totalBuyEscrow,
    recentTransactions: txs.length,
  });
});

export default router;
