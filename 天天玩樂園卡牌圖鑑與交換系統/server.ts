import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import { Card, User, InventoryItem, UserInventory, OperationLog, Exchange, TradeCardItem } from "./src/types";

dotenv.config();

const app = express();
const PORT = 3000;

// Enable large uploads for base64 image recognition
app.use(express.json({ limit: "20mb" }));
app.use(express.urlencoded({ limit: "20mb", extended: true }));

const DATA_FILE = path.join(process.cwd(), "data-store.json");

// Define structure of serialized store
interface DataStore {
  users: User[];
  cards: Card[];
  inventories: { [userId: string]: { [cardId: string]: InventoryItem } };
  friends: { [userId: string]: string[] }; // userId to fellow friends lists
  exchanges: Exchange[];
  logs: OperationLog[];
  activeUserId: string; // Simulate current logged-in user
}

// Initial default data if none is stored
const DEFAULT_CARDS: Card[] = [
  // Season 1: 第一季：陽光夏日
  {
    id: "pt-ocean-01",
    name: "粉紅海豚",
    rarity: 5,
    isGold: false,
    imageUrl: "🐬",
    season: "第一季：陽光夏日",
    category: "海洋家族"
  },
  {
    id: "pt-ocean-02",
    name: "巨型大王烏賊",
    rarity: 5,
    isGold: true,
    imageUrl: "🦑",
    season: "第一季：陽光夏日",
    category: "海洋家族"
  },
  {
    id: "pt-ocean-03",
    name: "木偶魚",
    rarity: 2,
    isGold: false,
    imageUrl: "🐠",
    season: "第一季：陽光夏日",
    category: "海洋家族"
  },
  {
    id: "pt-ocean-04",
    name: "藍色殺人鯨",
    rarity: 4,
    isGold: false,
    imageUrl: "🐳",
    season: "第一季：陽光夏日",
    category: "海洋家族"
  },
  {
    id: "pt-ocean-05",
    name: "尼莫小丑魚",
    rarity: 1,
    isGold: false,
    imageUrl: "🐟",
    season: "第一季：陽光夏日",
    category: "海洋家族"
  },
  {
    id: "pt-ocean-06",
    name: "鬼蝠魟",
    rarity: 3,
    isGold: false,
    imageUrl: "🪁",
    season: "第一季：陽光夏日",
    category: "海洋家族"
  },

  // Season 2: 第二季：太空之旅
  {
    id: "pt-space-01",
    name: "阿波羅火箭",
    rarity: 5,
    isGold: true,
    imageUrl: "🚀",
    season: "第二季：太空之旅",
    category: "太空冒險"
  },
  {
    id: "pt-space-02",
    name: "太空奇幻狗",
    rarity: 3,
    isGold: false,
    imageUrl: "🐕‍🚀",
    season: "第二季：太空之旅",
    category: "太空冒險"
  },
  {
    id: "pt-space-03",
    name: "外星小綠人",
    rarity: 4,
    isGold: false,
    imageUrl: "👽",
    season: "第二季：太空之旅",
    category: "太空冒險"
  },
  {
    id: "pt-space-04",
    name: "流星雨",
    rarity: 2,
    isGold: false,
    imageUrl: "☄️",
    season: "第二季：太空之旅",
    category: "太空冒險"
  },
  {
    id: "pt-space-05",
    name: "哈伯望遠鏡",
    rarity: 1,
    isGold: false,
    imageUrl: "🔭",
    season: "第二季：太空之旅",
    category: "太空冒險"
  },

  // Season 3: 第三季：森林探險
  {
    id: "pt-forest-01",
    name: "狂野金剛",
    rarity: 5,
    isGold: false,
    imageUrl: "🦍",
    season: "第三季：森林探險",
    category: "狂野動物"
  },
  {
    id: "pt-forest-02",
    name: "獨角獸精靈",
    rarity: 5,
    isGold: true,
    imageUrl: "🦄",
    season: "第三季：森林探險",
    category: "狂野動物"
  },
  {
    id: "pt-forest-03",
    name: "頑皮猴子",
    rarity: 1,
    isGold: false,
    imageUrl: "🐒",
    season: "第三季：森林探險",
    category: "狂野動物"
  },
  {
    id: "pt-forest-04",
    name: "微笑樹懶",
    rarity: 3,
    isGold: false,
    imageUrl: "🦥",
    season: "第三季：森林探險",
    category: "狂野動物"
  },
  {
    id: "pt-forest-05",
    name: "長頸鹿紳士",
    rarity: 4,
    isGold: false,
    imageUrl: "🦒",
    season: "第三季：森林探險",
    category: "狂野動物"
  }
];

const DEFAULT_USERS: User[] = [
  {
    id: "admin",
    username: "admin",
    displayName: "資深卡商（admin）",
    googleName: "Administrator Google Account",
    avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80",
    bio: "天天玩樂園首席收集大師！第一季卡冊已全滿，熱烈尋求第二季流星雨與森林探險稀有卡。",
    createdAt: "2026-05-22T00:00:00Z"
  },
  {
    id: "eggroll",
    username: "eggroll",
    displayName: "黃金蛋捲（eggroll）",
    googleName: "Eggroll Play Together ID",
    avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&auto=format&fit=crop&q=80",
    bio: "一個普通的卡牌交換玩家。每天晚上九點會在廣場進行交換。歡迎直接提案交換！",
    createdAt: "2026-05-22T00:05:00Z"
  },
  {
    id: "gamer123",
    username: "gamer123",
    displayName: "天天玩家 123",
    googleName: "Player 123 Team",
    avatarUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=120&auto=format&fit=crop&q=80",
    bio: "佛系玩家，多多指教。目前還缺不少第一季卡，有的重卡可以跟我換任何我有多出來的唷。",
    createdAt: "2026-05-22T00:10:00Z"
  }
];

const DEFAULT_INVENTORIES: { [userId: string]: { [cardId: string]: InventoryItem } } = {
  admin: {
    "pt-ocean-01": { cardId: "pt-ocean-01", quantity: 2, wanted: false },
    "pt-ocean-03": { cardId: "pt-ocean-03", quantity: 0, wanted: true },
    "pt-ocean-05": { cardId: "pt-ocean-05", quantity: 3, wanted: false },
    "pt-space-02": { cardId: "pt-space-02", quantity: 1, wanted: false },
    "pt-space-04": { cardId: "pt-space-04", quantity: 0, wanted: true },
    "pt-forest-01": { cardId: "pt-forest-01", quantity: 0, wanted: true },
    "pt-forest-02": { cardId: "pt-forest-02", quantity: 1, wanted: false } // Gold card
  },
  eggroll: {
    "pt-ocean-01": { cardId: "pt-ocean-01", quantity: 0, wanted: true },
    "pt-ocean-03": { cardId: "pt-ocean-03", quantity: 4, wanted: false },
    "pt-space-02": { cardId: "pt-space-02", quantity: 0, wanted: true },
    "pt-space-04": { cardId: "pt-space-04", quantity: 3, wanted: false },
    "pt-forest-01": { cardId: "pt-forest-01", quantity: 2, wanted: false },
    "pt-forest-02": { cardId: "pt-forest-02", quantity: 0, wanted: true }
  },
  gamer123: {
    "pt-ocean-01": { cardId: "pt-ocean-01", quantity: 1, wanted: false },
    "pt-ocean-05": { cardId: "pt-ocean-05", quantity: 0, wanted: true },
    "pt-space-05": { cardId: "pt-space-05", quantity: 4, wanted: false },
    "pt-forest-01": { cardId: "pt-forest-01", quantity: 1, wanted: false },
    "pt-forest-03": { cardId: "pt-forest-03", quantity: 2, wanted: false }
  }
};

const DEFAULT_FRIENDS: { [userId: string]: string[] } = {
  admin: ["eggroll", "gamer123"],
  eggroll: ["admin", "gamer123"],
  gamer123: ["admin", "eggroll"]
};

const DEFAULT_LOGS: OperationLog[] = [
  {
    id: "log-seed-1",
    operatorId: "admin",
    operatorName: "資深卡商（admin）",
    targetUserId: "admin",
    targetUserName: "資深卡商（admin）",
    cardId: "pt-ocean-05",
    cardName: "尼莫小丑魚",
    actionType: "add",
    quantityChange: 3,
    createdAt: "2026-05-22T00:15:00Z"
  },
  {
    id: "log-seed-2",
    operatorId: "eggroll",
    operatorName: "黃金蛋捲（eggroll）",
    targetUserId: "eggroll",
    targetUserName: "黃金蛋捲（eggroll）",
    cardId: "pt-ocean-01",
    cardName: "粉紅海豚",
    actionType: "wanted_on",
    quantityChange: 0,
    createdAt: "2026-05-22T00:20:00Z"
  },
  {
    id: "log-seed-3",
    operatorId: "admin",
    operatorName: "資深卡商（admin）",
    targetUserId: "eggroll",
    targetUserName: "黃金蛋捲（eggroll）",
    cardId: "pt-ocean-03",
    cardName: "木偶魚",
    actionType: "add",
    quantityChange: 1,
    createdAt: "2026-05-22T00:30:00Z"
  }
];

const DEFAULT_EXCHANGES: Exchange[] = [
  {
    id: "swap-seed-1",
    senderId: "eggroll",
    senderName: "黃金蛋捲（eggroll）",
    receiverId: "admin",
    receiverName: "資深卡商（admin）",
    offeredCards: [
      { cardId: "pt-space-04", name: "流星雨", quantity: 1, rarity: 2, isGold: false }
    ],
    requestedCards: [
      { cardId: "pt-ocean-01", name: "粉紅海豚", quantity: 1, rarity: 5, isGold: false }
    ],
    status: "pending",
    timestamp: "2026-05-22T00:45:00Z"
  }
];

// Read-Write Helper to Persist State on File
function loadStore(): DataStore {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));
      // Basic validate
      if (parsed.users && parsed.cards && parsed.inventories) {
        return parsed as DataStore;
      }
    }
  } catch (err) {
    console.error("Failed to load store, seeding default:", err);
  }

  const newStore: DataStore = {
    users: [...DEFAULT_USERS],
    cards: [...DEFAULT_CARDS],
    inventories: JSON.parse(JSON.stringify(DEFAULT_INVENTORIES)),
    friends: JSON.parse(JSON.stringify(DEFAULT_FRIENDS)),
    exchanges: [...DEFAULT_EXCHANGES],
    logs: [...DEFAULT_LOGS],
    activeUserId: "admin"
  };
  saveStore(newStore);
  return newStore;
}

function saveStore(store: DataStore) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), "utf-8");
  } catch (err) {
    console.error("Failed to persist store on disk:", err);
  }
}

// ------------------ API Endpoints ------------------

// Session Check/Switch
app.get("/api/session", (req, res) => {
  const store = loadStore();
  const currentUser = store.users.find((u) => u.id === store.activeUserId) || store.users[0];
  res.json({
    activeUserId: store.activeUserId,
    user: currentUser,
    allUsers: store.users
  });
});

app.post("/api/session/switch", (req, res) => {
  const { userId } = req.body;
  const store = loadStore();
  const exists = store.users.find((u) => u.id === userId);
  if (!exists) {
    return res.status(404).json({ error: "User session node target not found." });
  }
  store.activeUserId = userId;
  saveStore(store);
  res.json({ success: true, activeUserId: userId, user: exists });
});

// Update Profile Detail (Title/Bio/Avatar)
app.post("/api/session/profile", (req, res) => {
  const { displayName, bio, avatarUrl } = req.body;
  const store = loadStore();
  const userIndex = store.users.findIndex((u) => u.id === store.activeUserId);
  if (userIndex === -1) {
    return res.status(404).json({ error: "Session user missing." });
  }

  if (displayName) store.users[userIndex].displayName = displayName;
  if (bio !== undefined) store.users[userIndex].bio = bio;
  if (avatarUrl) store.users[userIndex].avatarUrl = avatarUrl;

  saveStore(store);
  res.json({ success: true, user: store.users[userIndex] });
});

// Cards Master Book
app.get("/api/cards", (req, res) => {
  const store = loadStore();
  res.json(store.cards);
});

// Admin add or edit master cards
app.post("/api/cards/create", (req, res) => {
  const { name, rarity, isGold, imageUrl, season, category } = req.body;
  if (!name || !rarity || !season || !category) {
    return res.status(400).json({ error: "Missing required parameters to establish card data." });
  }

  const store = loadStore();
  const activeUser = store.users.find(u => u.id === store.activeUserId);
  const isAuthorized = activeUser && (
    activeUser.role === "admin" || 
    activeUser.role === "vice_admin" || 
    activeUser.id === "admin" || 
    activeUser.id === "sim-kade"
  );

  if (!isAuthorized) {
    return res.status(403).json({ error: "Only admin/vice-admin manager is authorized to modify core card collection dictionary." });
  }

  const newCard: Card = {
    id: `pt-custom-${Date.now()}`,
    name,
    rarity: Number(rarity),
    isGold: !!isGold,
    imageUrl: imageUrl || "🎁",
    season,
    category
  };

  store.cards.push(newCard);
  saveStore(store);
  res.json({ success: true, card: newCard });
});

// Friends Routes
app.get("/api/friends", (req, res) => {
  const store = loadStore();
  const activeId = store.activeUserId;
  const friendIds = store.friends[activeId] || [];
  const friendUsers = store.users.filter((u) => friendIds.includes(u.id));
  res.json(friendUsers);
});

app.post("/api/friends/add", (req, res) => {
  const { usernameOrId } = req.body;
  if (!usernameOrId) {
    return res.status(400).json({ error: "Missing Target Player ID." });
  }

  const store = loadStore();
  const activeId = store.activeUserId;

  // Search by ID/login username
  const target = store.users.find(
    (u) => u.id.toLowerCase() === usernameOrId.toLowerCase() || u.username.toLowerCase() === usernameOrId.toLowerCase()
  );

  if (!target) {
    return res.status(404).json({ error: "Player with provided ID or Username does not exist in the database." });
  }

  if (target.id === activeId) {
    return res.status(400).json({ error: "You cannot add yourself as a friend." });
  }

  // Initialize arrays if missing
  if (!store.friends[activeId]) store.friends[activeId] = [];
  if (!store.friends[target.id]) store.friends[target.id] = [];

  if (store.friends[activeId].includes(target.id)) {
    return res.status(400).json({ error: "You are already friends with this player." });
  }

  // Mutually add
  store.friends[activeId].push(target.id);
  store.friends[target.id].push(activeId);

  // Leave log
  const activeUser = store.users.find((u) => u.id === activeId)!;
  const newLog: OperationLog = {
    id: `log-${Date.now()}`,
    operatorId: activeId,
    operatorName: activeUser.displayName,
    targetUserId: target.id,
    targetUserName: target.displayName,
    cardId: null,
    cardName: null,
    actionType: "friend_add",
    quantityChange: 0,
    createdAt: new Date().toISOString()
  };
  store.logs.unshift(newLog);

  saveStore(store);
  res.json({ success: true, friend: target });
});

app.post("/api/friends/remove", (req, res) => {
  const { friendId } = req.body;
  const store = loadStore();
  const activeId = store.activeUserId;

  if (store.friends[activeId]) {
    store.friends[activeId] = store.friends[activeId].filter((id) => id !== friendId);
  }
  if (store.friends[friendId]) {
    store.friends[friendId] = store.friends[friendId].filter((id) => id !== activeId);
  }

  // Leave log
  const activeUser = store.users.find((u) => u.id === activeId)!;
  const targetUser = store.users.find((u) => u.id === friendId);
  const newLog: OperationLog = {
    id: `log-${Date.now()}`,
    operatorId: activeId,
    operatorName: activeUser.displayName,
    targetUserId: friendId,
    targetUserName: targetUser ? targetUser.displayName : friendId,
    cardId: null,
    cardName: null,
    actionType: "friend_remove",
    quantityChange: 0,
    createdAt: new Date().toISOString()
  };
  store.logs.unshift(newLog);

  saveStore(store);
  res.json({ success: true });
});

// Inventory Lookup
app.get("/api/inventories", (req, res) => {
  const store = loadStore();
  res.json(store.inventories);
});

// Update standard inventory check
app.post("/api/inventory/update", (req, res) => {
  const { targetUserId, cardId, quantity, wanted } = req.body;
  if (!targetUserId || !cardId) {
    return res.status(400).json({ error: "Missing parameter details to apply inventory adjustment." });
  }

  const store = loadStore();
  const activeId = store.activeUserId;

  // Authorization check: Self or Friend (FR-301: "好友可協助修改卡牌數量")
  const isSelf = activeId === targetUserId;
  const friendList = store.friends[activeId] || [];
  const isFriend = friendList.includes(targetUserId);
  const isAdmin = activeId === "admin";

  if (!isSelf && !isFriend && !isAdmin) {
    return res.status(403).json({ error: "Unauthorized. You can only adjust your own inventory or your friends' inventories." });
  }

  // Initialize user inventory record if it does not exist
  if (!store.inventories[targetUserId]) {
    store.inventories[targetUserId] = {};
  }

  const currentItem = store.inventories[targetUserId][cardId] || { cardId, quantity: 0, wanted: false };
  const cardDef = store.cards.find((c) => c.id === cardId);
  if (!cardDef) {
    return res.status(404).json({ error: "Card type does not exist." });
  }

  const prevQty = currentItem.quantity;
  const prevWanted = currentItem.wanted;

  let finalQty = prevQty;
  if (quantity !== undefined) {
    finalQty = Math.max(0, Number(quantity)); // FR-305: "防止數量低於 0"
  }

  let finalWanted = prevWanted;
  if (wanted !== undefined) {
    finalWanted = !!wanted;
  }

  store.inventories[targetUserId][cardId] = {
    cardId,
    quantity: finalQty,
    wanted: finalWanted
  };

  // Build Operation Logs (FR-501 to FR-504)
  const operatorUser = store.users.find((u) => u.id === activeId)!;
  const targetUser = store.users.find((u) => u.id === targetUserId)!;

  if (prevQty !== finalQty) {
    store.logs.unshift({
      id: `log-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      operatorId: activeId,
      operatorName: operatorUser.displayName,
      targetUserId: targetUserId,
      targetUserName: targetUser.displayName,
      cardId: cardId,
      cardName: cardDef.name,
      actionType: finalQty > prevQty ? "add" : "reduce",
      quantityChange: finalQty - prevQty,
      createdAt: new Date().toISOString()
    });
  }

  if (prevWanted !== finalWanted) {
    store.logs.unshift({
      id: `log-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      operatorId: activeId,
      operatorName: operatorUser.displayName,
      targetUserId: targetUserId,
      targetUserName: targetUser.displayName,
      cardId: cardId,
      cardName: cardDef.name,
      actionType: finalWanted ? "wanted_on" : "wanted_off",
      quantityChange: 0,
      createdAt: new Date().toISOString()
    });
  }

  saveStore(store);
  res.json({
    success: true,
    inventory: store.inventories[targetUserId],
    logs: store.logs.slice(0, 10)
  });
});

// Exchanges API
app.get("/api/trades", (req, res) => {
  const store = loadStore();
  const activeId = store.activeUserId;
  // Get all exchanges relating to active user
  const relatedTrades = store.exchanges.filter(
    (ex) => ex.senderId === activeId || ex.receiverId === activeId
  );
  res.json(relatedTrades);
});

app.post("/api/trades/create", (req, res) => {
  const { receiverId, offeredCards, requestedCards } = req.body;
  if (!receiverId || (!offeredCards?.length && !requestedCards?.length)) {
    return res.status(400).json({ error: "Missing parameters or empty items for trade transaction." });
  }

  const store = loadStore();
  const activeId = store.activeUserId;

  if (activeId === receiverId) {
    return res.status(400).json({ error: "You cannot trade with yourself." });
  }

  const senderUser = store.users.find((u) => u.id === activeId)!;
  const receiverUser = store.users.find((u) => u.id === receiverId);
  if (!receiverUser) {
    return res.status(404).json({ error: "Receiver player not found in registration rosters." });
  }

  // check friendship
  const activeFriends = store.friends[activeId] || [];
  if (!activeFriends.includes(receiverId)) {
    return res.status(403).json({ error: "You can only initiate exchanges with players on your Friends List." });
  }

  // Validate Gold block (FR-304: "金卡不可進行交換")
  const hasGoldSender = offeredCards.some((item: TradeCardItem) => item.isGold);
  const hasGoldReceiver = requestedCards.some((item: TradeCardItem) => item.isGold);
  if (hasGoldSender || hasGoldReceiver) {
    return res.status(400).json({ error: "Gold cards are special untradable assets. Gold cards cannot be gifted or swapped!" });
  }

  // Validate quantities: Sender must have enough offeredCards
  const senderInv = store.inventories[activeId] || {};
  for (const requestedItem of offeredCards) {
    const cardOwned = senderInv[requestedItem.cardId]?.quantity || 0;
    if (cardOwned < requestedItem.quantity) {
      return res.status(400).json({
        error: `Insufficient stocks: You do not have enough cards of [${requestedItem.name}] to complete this proposal. (持有: ${cardOwned}, 提案: ${requestedItem.quantity})`
      });
    }
  }

  // Validate quantities: Receiver must have enough requestedCards
  const receiverInv = store.inventories[receiverId] || {};
  for (const requestedItem of requestedCards) {
    const cardOwned = receiverInv[requestedItem.cardId]?.quantity || 0;
    if (cardOwned < requestedItem.quantity) {
      return res.status(400).json({
        error: `Target player [${receiverUser.displayName}] does not currently hold enough cards of [${requestedItem.name}].`
      });
    }
  }

  const newExchange: Exchange = {
    id: `swap-${Date.now()}`,
    senderId: activeId,
    senderName: senderUser.displayName,
    receiverId,
    receiverName: receiverUser.displayName,
    offeredCards,
    requestedCards,
    status: "pending",
    timestamp: new Date().toISOString()
  };

  store.exchanges.unshift(newExchange);
  saveStore(store);
  res.json({ success: true, exchange: newExchange });
});

// Execute exchange action: accept or cancel
app.post("/api/trades/action", (req, res) => {
  const { exchangeId, action } = req.body; // action: "accept" | "cancel"
  if (!exchangeId || !action) {
    return res.status(400).json({ error: "Missing identity parameter or action selection flag." });
  }

  const store = loadStore();
  const activeId = store.activeUserId;

  const tradeIdx = store.exchanges.findIndex((ex) => ex.id === exchangeId);
  if (tradeIdx === -1) {
    return res.status(404).json({ error: "Swap transaction record not found." });
  }

  const exchange = store.exchanges[tradeIdx];
  if (exchange.status !== "pending") {
    return res.status(400).json({ error: "This exchange is already completed or cancelled." });
  }

  const isSender = exchange.senderId === activeId;
  const isReceiver = exchange.receiverId === activeId;

  if (action === "cancel") {
    // Both sender and receiver can cancel
    if (!isSender && !isReceiver) {
      return res.status(403).json({ error: "Unauthorized access parameter to alter transaction status." });
    }

    exchange.status = "cancelled";

    // Operation Log
    const operator = store.users.find((u) => u.id === activeId)!;
    store.logs.unshift({
      id: `log-${Date.now()}`,
      operatorId: activeId,
      operatorName: operator.displayName,
      targetUserId: isSender ? exchange.receiverId : exchange.senderId,
      targetUserName: isSender ? exchange.receiverName : exchange.senderName,
      cardId: null,
      cardName: null,
      actionType: "exchange",
      quantityChange: 0,
      createdAt: new Date().toISOString()
    });

    saveStore(store);
    return res.json({ success: true, exchange });
  }

  if (action === "accept") {
    // Only the receiver can accept the proposal
    if (!isReceiver) {
      return res.status(403).json({ error: "Only the receiving friend is authorized to accept this swap request." });
    }

    // Perform balance / stock check again
    const senderInv = store.inventories[exchange.senderId] || {};
    const receiverInv = store.inventories[exchange.receiverId] || {};

    // Check sender inventory has enough to offer
    for (const item of exchange.offeredCards) {
      const owned = senderInv[item.cardId]?.quantity || 0;
      if (owned < item.quantity) {
        return res.status(400).json({
          error: `Swap aborted! The sender [${exchange.senderName}] no longer has sufficient quantity of card: ${item.name} (持有: ${owned})`
        });
      }
    }

    // Check receiver inventory has enough requested items
    for (const item of exchange.requestedCards) {
      const owned = receiverInv[item.cardId]?.quantity || 0;
      if (owned < item.quantity) {
        return res.status(400).json({
          error: `Swap aborted! You represent the receiver and no longer hold enough: ${item.name}. (Hold: ${owned})`
        });
      }
    }

    // Process trade: Deduct and credit (FR-303: "雙方庫存同步更新")
    // Deduct OfferedCards from Sender, Add to Receiver
    for (const item of exchange.offeredCards) {
      if (!senderInv[item.cardId]) senderInv[item.cardId] = { cardId: item.cardId, quantity: 0, wanted: false };
      if (!receiverInv[item.cardId]) receiverInv[item.cardId] = { cardId: item.cardId, quantity: 0, wanted: false };

      senderInv[item.cardId].quantity -= item.quantity;
      receiverInv[item.cardId].quantity += item.quantity;

      // Automatically turn off wanted tracker on receiver if they acquired it
      if (receiverInv[item.cardId].quantity > 0) {
        receiverInv[item.cardId].wanted = false;
      }
    }

    // Deduct RequestedCards from Receiver, Add to Sender
    for (const item of exchange.requestedCards) {
      if (!senderInv[item.cardId]) senderInv[item.cardId] = { cardId: item.cardId, quantity: 0, wanted: false };
      if (!receiverInv[item.cardId]) receiverInv[item.cardId] = { cardId: item.cardId, quantity: 0, wanted: false };

      receiverInv[item.cardId].quantity -= item.quantity;
      senderInv[item.cardId].quantity += item.quantity;

      // Automatically turn off wanted tracker on sender if they acquired it
      if (senderInv[item.cardId].quantity > 0) {
        senderInv[item.cardId].wanted = false;
      }
    }

    exchange.status = "completed";

    // Write audit logs
    const operator = store.users.find((u) => u.id === activeId)!;
    const itemsOfferedStr = exchange.offeredCards.map((c) => `${c.name} x${c.quantity}`).join(", ") || "無";
    const itemsRequestedStr = exchange.requestedCards.map((c) => `${c.name} x${c.quantity}`).join(", ") || "無";

    store.logs.unshift({
      id: `log-${Date.now()}-trade0`,
      operatorId: activeId,
      operatorName: operator.displayName,
      targetUserId: exchange.senderId,
      targetUserName: exchange.senderName,
      cardId: null,
      cardName: "卡牌交易交換完成",
      actionType: "exchange",
      quantityChange: 0,
      createdAt: new Date().toISOString()
    });

    saveStore(store);
    return res.json({ success: true, exchange, inventories: store.inventories });
  }

  res.status(400).json({ error: "Invalid exchange transactional instruction parameters." });
});

// Logs API (FR-501 to FR-504)
app.get("/api/logs", (req, res) => {
  const store = loadStore();
  res.json(store.logs);
});

// AI OCR Scanning using Gemini 3.5-flash
// Uses the modern @google/genai SDK on the server-side safely.
app.post("/api/ocr", async (req, res) => {
  const { imageBase64, mimeType } = req.body;
  if (!imageBase64 || !mimeType) {
    return res.status(400).json({ error: "Missing required screenshot base64 streams or mime metrics." });
  }

  try {
    const key = process.env.GEMINI_API_KEY;
    if (!key || key.includes("MY_GEMINI_API_KEY")) {
      // In case key is not filled yet, return a mock response that demonstrates correct system flow
      console.warn("GEMINI_API_KEY not configured. Falling back to fuzzy matching client helper scanning simulation.");
      
      const store = loadStore();
      const randomCard = store.cards[Math.floor(Math.random() * store.cards.length)];
      return res.json({
        success: true,
        detected: {
          cardName: randomCard.name,
          rarity: randomCard.rarity,
          isGold: randomCard.isGold,
          cardId: randomCard.id
        }
      });
    }

    const ai = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });

    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, "");

    // Structure prompt in traditional Chinese as expected by the card book metadata
    const promptText = `
Analyze this user uploaded screenshot from the mobile game "天天玩樂園" (Play Together) card book.
This screenshot may show a single card detail OR a composite screen with multiple cards (e.g. quest books, collection albums, or a list containing columns and rows of multiple cards like "捕捉昆蟲 1", containing cards with plus quantity indicators).

### If the screenshot displays MULTIPLE cards in a catalog, list, or grid:
Identify all cards shown. For each card, extract:
1. Card Name (Traditional Chinese e.g. "準備完畢", "諮詢專家", "燈蛾", "日本棘腳蠡", "橙端粉蝶", "殭屍跳蛛", "捕鳥去!", "王冠麻雀").
2. Rarity stars (Integer 1 to 5).
3. Whether it represents a Gold card (true/false).
4. Quantity indicator value (e.g., if there's a +7, +1 badge, set quantity to the integer like 7 or 1. If it's a grayed out / empty card e.g. "橙端粉蝶" or "王冠麻雀", set quantity to 0).
5. "action" code:
   - Green/white plus badges (like "+7" or "+1"): action should be "add".
   - Grayed out/empty slots or zero backgrounds (like "橙端粉蝶" or "王冠麻雀"): action should be "set_zero".
   - Cards where quantity numbers remain unchanged or have no plus count badge (like "殭屍跳蛛"): action should be "none".

Return the complete array in the "detectedList" field.

### If the screenshot displays a SINGLE card detail:
Set "cardName", "rarity", and "isGold" fields directly.
`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: [
        {
          inlineData: {
            mimeType: mimeType,
            data: cleanBase64
          }
        },
        {
          text: promptText
        }
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detectedList: {
              type: Type.ARRAY,
              description: "Array of multiple cards detected from a grid or list view",
              items: {
                type: Type.OBJECT,
                properties: {
                  cardName: { type: Type.STRING },
                  rarity: { type: Type.INTEGER, description: "Star count 1 to 5" },
                  isGold: { type: Type.BOOLEAN },
                  quantity: { type: Type.INTEGER, description: "Extracted relative quantity (e.g. 7 for +7, 0 if empty/none)" },
                  action: { type: Type.STRING, description: "Must be 'add', 'set_zero', or 'none'" }
                },
                required: ["cardName", "rarity", "isGold", "quantity", "action"]
              }
            },
            cardName: { type: Type.STRING },
            rarity: { type: Type.INTEGER },
            isGold: { type: Type.BOOLEAN }
          }
        }
      }
    });

    const resultText = response.text;
    if (!resultText) {
      throw new Error("Empty analysis payload from model.");
    }

    const ocrData = JSON.parse(resultText.trim());
    const store = loadStore();

    if (ocrData.detectedList && Array.isArray(ocrData.detectedList)) {
      res.json({
        success: true,
        detectedList: ocrData.detectedList
      });
    } else {
      // Try hard matching to existing cards to link it!
      const matchedCard = store.cards.find(
        (c) => c.name.toLowerCase() === ocrData.cardName.toLowerCase() ||
               ocrData.cardName.toLowerCase().includes(c.name.toLowerCase()) ||
               c.name.toLowerCase().includes(ocrData.cardName.toLowerCase())
      );

      res.json({
        success: true,
        detected: {
          cardName: matchedCard ? matchedCard.name : ocrData.cardName,
          rarity: matchedCard ? matchedCard.rarity : (ocrData.rarity || 3),
          isGold: matchedCard ? matchedCard.isGold : !!ocrData.isGold,
          cardId: matchedCard ? matchedCard.id : null
        }
      });
    }

  } catch (error: any) {
    console.error("Gemini Card Recognition API error:", error);
    res.status(500).json({
      error: "圖像辨識模組回報異常: " + error.message,
      success: false
    });
  }
});


// Reset database path for demonstration
app.post("/api/admin/reset", (req, res) => {
  const newStore: DataStore = {
    users: [...DEFAULT_USERS],
    cards: [...DEFAULT_CARDS],
    inventories: JSON.parse(JSON.stringify(DEFAULT_INVENTORIES)),
    friends: JSON.parse(JSON.stringify(DEFAULT_FRIENDS)),
    exchanges: [...DEFAULT_EXCHANGES],
    logs: [...DEFAULT_LOGS],
    activeUserId: "admin"
  };
  saveStore(newStore);
  res.json({ success: true, store: newStore });
});


// ------------------ Vite Server Setup / Production static paths ------------------

async function bootstrap() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    // Production serves client static files in dist/
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[SYS] Play Together Card Manager service is listening on port ${PORT}`);
  });
}

bootstrap();
