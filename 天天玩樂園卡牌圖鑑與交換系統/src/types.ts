export interface Card {
  id: string;
  name: string;
  rarity: number; // 1 to 5 stars
  isGold: boolean; // Cannot be traded if true
  imageUrl: string;
  season: string; // e.g. "第一季：陽光夏日", "第二季：太空之旅"
  category: string; // e.g. "海洋家族", "太空冒險", "狂野動物"
}

export interface User {
  id: string; // e.g. "admin", "eggroll", "gamer123"
  username: string;
  displayName: string;
  googleName: string;
  avatarUrl: string;
  bio: string;
  createdAt: string;
  role?: "admin" | "vice_admin" | "user";
  email?: string;
}

export interface InventoryItem {
  cardId: string;
  quantity: number;
  wanted: boolean;
}

export interface UserInventory {
  userId: string;
  cards: {
    [cardId: string]: InventoryItem;
  };
}

export interface OperationLog {
  id: string;
  operatorId: string;
  operatorName: string;
  targetUserId: string;
  targetUserName: string;
  cardId: string | null;
  cardName: string | null;
  actionType: "add" | "reduce" | "wanted_on" | "wanted_off" | "exchange" | "friend_add" | "friend_remove";
  quantityChange: number;
  createdAt: string;
}

export interface TradeCardItem {
  cardId: string;
  name: string;
  quantity: number;
  rarity: number;
  isGold: boolean;
}

export interface Exchange {
  id: string;
  senderId: string;
  senderName: string;
  receiverId: string;
  receiverName: string;
  offeredCards: TradeCardItem[];
  requestedCards: TradeCardItem[];
  status: "pending" | "completed" | "cancelled"; // "進行中", "已完成", "已取消"
  timestamp: string;
}

export interface FriendRequest {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  receiverId: string;
  receiverName: string;
  receiverAvatar: string;
  status: "pending" | "accepted" | "declined";
  timestamp: string;
}

export interface Notification {
  id: string;
  userId: string;
  title: string;
  message: string;
  read: boolean;
  timestamp: string;
  type: "gift" | "trade" | "friend_request" | "system";
}

