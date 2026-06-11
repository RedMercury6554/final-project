import { 
  db, 
  auth, 
  googleProvider, 
  OperationType, 
  handleFirestoreError 
} from "./firebase";
import { 
  signInWithPopup, 
  signOut, 
  User as FirebaseUser 
} from "firebase/auth";
import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  updateDoc, 
  addDoc,
  query, 
  where, 
  or,
  onSnapshot,
  orderBy,
  limit,
  writeBatch,
  deleteDoc
} from "firebase/firestore";
import { Card, User as UserType, InventoryItem, Exchange, OperationLog, TradeCardItem, FriendRequest, Notification } from "../types";

// Seed definitions
const DEFAULT_CARDS: Card[] = [
  { id: "pt-ocean-01", name: "粉紅海豚", rarity: 5, isGold: false, imageUrl: "🐬", season: "第一季：陽光夏日", category: "海洋家族" },
  { id: "pt-ocean-02", name: "巨型大王烏賊", rarity: 5, isGold: true, imageUrl: "🦑", season: "第一季：陽光夏日", category: "海洋家族" },
  { id: "pt-ocean-03", name: "木偶魚", rarity: 2, isGold: false, imageUrl: "🐠", season: "第一季：陽光夏日", category: "海洋家族" },
  { id: "pt-ocean-04", name: "藍色殺人鯨", rarity: 4, isGold: false, imageUrl: "🐳", season: "第一季：陽光夏日", category: "海洋家族" },
  { id: "pt-ocean-05", name: "尼莫小丑魚", rarity: 1, isGold: false, imageUrl: "🐟", season: "第一季：陽光夏日", category: "海洋家族" },
  { id: "pt-ocean-06", name: "鬼蝠魟", rarity: 3, isGold: false, imageUrl: "🪁", season: "第一季：陽光夏日", category: "海洋家族" },

  { id: "pt-space-01", name: "阿波羅火箭", rarity: 5, isGold: true, imageUrl: "🚀", season: "第二季：太空之旅", category: "太空冒險" },
  { id: "pt-space-02", name: "太空奇幻狗", rarity: 3, isGold: false, imageUrl: "🐕‍🚀", season: "第二季：太空之旅", category: "太空冒險" },
  { id: "pt-space-03", name: "外星小綠人", rarity: 4, isGold: false, imageUrl: "👽", season: "第二季：太空之旅", category: "太空冒險" },
  { id: "pt-space-04", name: "流星雨", rarity: 2, isGold: false, imageUrl: "☄️", season: "第二季：太空之旅", category: "太空冒險" },
  { id: "pt-space-05", name: "哈伯望遠鏡", rarity: 1, isGold: false, imageUrl: "🔭", season: "第二季：太空之旅", category: "太空冒險" },

  { id: "pt-forest-01", name: "狂野金剛", rarity: 5, isGold: false, imageUrl: "🦍", season: "第三季：森林探險", category: "狂野動物" },
  { id: "pt-forest-02", name: "獨角獸精靈", rarity: 5, isGold: true, imageUrl: "🦄", season: "第三季：森林探險", category: "狂野動物" },
  { id: "pt-forest-03", name: "頑皮猴子", rarity: 1, isGold: false, imageUrl: "🐒", season: "第三季：森林探險", category: "狂野動物" },
  { id: "pt-forest-04", name: "微笑樹懶", rarity: 3, isGold: false, imageUrl: "🦥", season: "第三季：森林探險", category: "狂野動物" },
  { id: "pt-forest-05", name: "長頸鹿紳士", rarity: 4, isGold: false, imageUrl: "🦒", season: "第三季：森林探險", category: "狂野動物" }
];

export async function loginWithGoogle(): Promise<FirebaseUser | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err) {
    console.error("Google authentication popup cancelled or failed:", err);
    return null;
  }
}

export async function logoutUser() {
  await signOut(auth);
}

// Check or establish user record in Firestore
export async function syncUserInFirestore(fbUser: FirebaseUser): Promise<UserType> {
  const userRef = doc(db, "users", fbUser.uid);
  try {
    const snap = await getDoc(userRef);
    let userProfile: UserType;
    if (snap.exists()) {
      userProfile = snap.data() as UserType;
    } else {
      // First time sign-in, create profile record
      const isSuperAdmin = fbUser.email === "eggrollpyparty@gmail.com";
      const username = fbUser.email ? fbUser.email.split("@")[0] : `user-${fbUser.uid.substring(0, 6)}`;
      const defaultUser: UserType & { email: string; role: string } = {
        id: fbUser.uid,
        username,
        displayName: fbUser.displayName || `玩家-${username}`,
        googleName: fbUser.displayName || fbUser.email || "Google Account User",
        avatarUrl: fbUser.photoURL || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120&auto=format&fit=crop&q=80",
        bio: isSuperAdmin ? "✨ 我是天天玩樂園主管理員，任何卡卡問題來找我！" : "天天玩樂園卡牌互助會，歡迎加我好友進行贈卡或交換！",
        email: fbUser.email || "",
        role: isSuperAdmin ? "admin" : "user", // "admin" | "vice_admin" | "user"
        createdAt: new Date().toISOString()
      };
      await setDoc(userRef, defaultUser);
      userProfile = defaultUser as UserType;
    }
    localStorage.setItem(`fs_cache_profile_${fbUser.uid}`, JSON.stringify(userProfile));
    
    // Also save into the global users list cache
    const cachedUsersStr = localStorage.getItem("fs_cache_users");
    let cachedUsersList = [];
    if (cachedUsersStr) {
      try { cachedUsersList = JSON.parse(cachedUsersStr); } catch (_) {}
    }
    if (!cachedUsersList.some((u: any) => u.id === userProfile.id)) {
      cachedUsersList.push(userProfile);
      localStorage.setItem("fs_cache_users", JSON.stringify(cachedUsersList));
    }

    return userProfile;
  } catch (err) {
    console.warn("syncUserInFirestore error, using local cached or default profile", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
    
    const cached = localStorage.getItem(`fs_cache_profile_${fbUser.uid}`);
    if (cached) {
      try { return JSON.parse(cached); } catch (_) {}
    }

    const isSuperAdmin = fbUser.email === "eggrollpyparty@gmail.com";
    const username = fbUser.email ? fbUser.email.split("@")[0] : `user-${fbUser.uid.substring(0, 6)}`;
    return {
      id: fbUser.uid,
      username,
      displayName: fbUser.displayName || `玩家-${username}`,
      googleName: fbUser.displayName || fbUser.email || "Google Account User",
      avatarUrl: fbUser.photoURL || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120&auto=format&fit=crop&q=80",
      bio: isSuperAdmin ? "✨ 我是天天玩樂園主管理員，任何卡卡問題來找我！" : "天天玩樂園卡牌互助會，歡迎加我好友進行贈卡或交換！",
      email: fbUser.email || "",
      role: isSuperAdmin ? "admin" : "user",
      createdAt: new Date().toISOString()
    };
  }
}

// Assign user permission (Admin only)
export async function assignUserRole(targetUserId: string, role: "admin" | "vice_admin" | "user"): Promise<void> {
  const userRef = doc(db, "users", targetUserId);
  
  // Local first
  const cachedUsersStr = localStorage.getItem("fs_cache_users");
  if (cachedUsersStr) {
    try {
      const cachedUsers = JSON.parse(cachedUsersStr) as UserType[];
      const updated = cachedUsers.map(u => u.id === targetUserId ? { ...u, role } : u);
      localStorage.setItem("fs_cache_users", JSON.stringify(updated));
    } catch (_) {}
  }
  
  try {
    await updateDoc(userRef, { role });
  } catch (err) {
    console.warn("Firestore assignUserRole failed, fallback to local storage.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}

// Get all system cards (or fetch empty array if none)
export async function ensureAndFetchCards(): Promise<Card[]> {
  const cardsCol = collection(db, "cards");
  try {
    const snap = await getDocs(cardsCol);
    const cards: Card[] = [];
    snap.forEach((doc) => {
      cards.push(doc.data() as Card);
    });
    localStorage.setItem("fs_cache_cards", JSON.stringify(cards));
    return cards;
  } catch (err) {
    console.warn("Firestore ensureAndFetchCards failed, fallback to local cache", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
    const cached = localStorage.getItem("fs_cache_cards");
    if (cached) {
      try { return JSON.parse(cached); } catch (_) {}
    }
    return DEFAULT_CARDS;
  }
}

// Real-time cards dictionary listener
export function listenToCards(onUpdate: (cards: Card[]) => void) {
  // Load initially from local storage to prevent blank screen and load instantly
  const cached = localStorage.getItem("fs_cache_cards");
  if (cached) {
    try { onUpdate(JSON.parse(cached)); } catch (_) {}
  } else {
    onUpdate(DEFAULT_CARDS);
  }

  try {
    return onSnapshot(collection(db, "cards"), (snap) => {
      const list: Card[] = [];
      snap.forEach((d) => {
        list.push(d.data() as Card);
      });
      localStorage.setItem("fs_cache_cards", JSON.stringify(list));
      onUpdate(list);
    }, (err) => {
      console.warn("listenToCards snapshot failed, utilizing persistent local storage cache.", err);
      window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
    });
  } catch (error) {
    console.error("onSnapshot initialization for cards failed", error);
    return () => {};
  }
}

// Real-time users catalogs listener
export function listenToUsers(onUpdate: (users: UserType[]) => void) {
  const cached = localStorage.getItem("fs_cache_users");
  if (cached) {
    try { onUpdate(JSON.parse(cached)); } catch (_) {}
  } else {
    onUpdate([
      {
        id: "sim-kade",
        username: "sim-kade",
        displayName: "資深卡商（Kade）",
        googleName: "Kade Simulated Account",
        avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80",
        bio: "天天玩樂園首席收集大師！第一季卡冊已全滿，熱烈尋求第二季與第三季流星雨、狂野金剛。",
        email: "sim.kade@example.com",
        role: "vice_admin",
        createdAt: new Date().toISOString()
      },
      {
        id: "sim-gamer",
        username: "sim-gamer",
        displayName: "精明卡友 123",
        googleName: "模擬好友 Gamer 123",
        avatarUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=120&auto=format&fit=crop&q=80",
        bio: "佛系玩家，多多指教。目前還缺不少第一季卡，多的重卡可以跟我換任何我有多出來的唷。",
        email: "sim.gamer@example.com",
        role: "user",
        createdAt: new Date().toISOString()
      }
    ]);
  }

  try {
    return onSnapshot(collection(db, "users"), (snap) => {
      const list: UserType[] = [];
      snap.forEach((d) => {
        list.push(d.data() as UserType);
      });
      localStorage.setItem("fs_cache_users", JSON.stringify(list));
      onUpdate(list);
    }, (err) => {
      console.warn("listenToUsers snapshot failed, utilizing persistent local cache.", err);
      window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
    });
  } catch (error) {
    console.error("onSnapshot initialization for users failed", error);
    return () => {};
  }
}

// Real-time single user inventory listener
export function listenToUserInventory(userId: string, onUpdate: (inventory: { [cardId: string]: InventoryItem }) => void) {
  const cacheKey = `fs_cache_inventory_${userId}`;
  const cached = localStorage.getItem(cacheKey);
  if (cached) {
    try { onUpdate(JSON.parse(cached)); } catch (_) {}
  } else {
    onUpdate({});
  }

  try {
    const colRef = collection(db, "users", userId, "inventory");
    return onSnapshot(colRef, (snap) => {
      const inv: { [cardId: string]: InventoryItem } = {};
      snap.forEach((d) => {
        const item = d.data() as InventoryItem;
        inv[item.cardId] = item;
      });
      localStorage.setItem(cacheKey, JSON.stringify(inv));
      onUpdate(inv);
    }, (err) => {
      console.warn(`listenToUserInventory of user ${userId} failed, utilizing local cache`, err);
      window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
    });
  } catch (error) {
    console.error(`onSnapshot initialization for user ${userId} inventory failed`, error);
    return () => {};
  }
}

// Write or update inventory holding
export async function updateInventory(userId: string, cardId: string, quantity: number, wanted: boolean): Promise<void> {
  const cacheKey = `fs_cache_inventory_${userId}`;
  const cachedStr = localStorage.getItem(cacheKey);
  let currentInv: { [id: string]: InventoryItem } = {};
  if (cachedStr) {
    try { currentInv = JSON.parse(cachedStr); } catch (_) {}
  }
  currentInv[cardId] = { cardId, quantity: Math.max(0, quantity), wanted };
  localStorage.setItem(cacheKey, JSON.stringify(currentInv));

  const docRef = doc(db, "users", userId, "inventory", cardId);
  try {
    await setDoc(docRef, { cardId, quantity: Math.max(0, quantity), wanted });
  } catch (err) {
    console.warn("Firestore updateInventory failed, successfully committed to local Cache.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}

// Real-time friends lists registry
export function listenToFriends(userId: string, onUpdate: (friends: string[]) => void) {
  const cacheKey = `fs_cache_friends_${userId}`;
  const cached = localStorage.getItem(cacheKey);
  if (cached) {
    try { onUpdate(JSON.parse(cached)); } catch (_) {}
  } else {
    // defaults for simulated users to support offline matching
    if (userId === "sim-kade" || userId === "sim-gamer") {
      onUpdate(["sim-kade", "sim-gamer"]);
    } else {
      onUpdate([]);
    }
  }

  try {
    const colRef = collection(db, "users", userId, "friends");
    return onSnapshot(colRef, (snap) => {
      const list: string[] = [];
      snap.forEach((d) => {
        const data = d.data();
        if (data.active) {
          list.push(d.id);
        }
      });
      localStorage.setItem(cacheKey, JSON.stringify(list));
      onUpdate(list);
    }, (err) => {
      console.warn(`listenToFriends of ${userId} failed, falling back to local storage cache`, err);
      window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
    });
  } catch (error) {
    console.error(`onSnapshot initialization for friend tracking of ${userId} failed`, error);
    return () => {};
  }
}

// Mutually link friends
export async function addFriendRelation(userId: string, userDisplayName: string, userAvatar: string, friendId: string, friendDisplayName: string, friendAvatar: string): Promise<void> {
  // Update local cache list first
  const selfKey = `fs_cache_friends_${userId}`;
  const peerKey = `fs_cache_friends_${friendId}`;
  
  let selfFriends: string[] = [];
  try { selfFriends = JSON.parse(localStorage.getItem(selfKey) || "[]"); } catch (_) {}
  if (!selfFriends.includes(friendId)) {
    selfFriends.push(friendId);
    localStorage.setItem(selfKey, JSON.stringify(selfFriends));
  }

  let peerFriends: string[] = [];
  try { peerFriends = JSON.parse(localStorage.getItem(peerKey) || "[]"); } catch (_) {}
  if (!peerFriends.includes(userId)) {
    peerFriends.push(userId);
    localStorage.setItem(peerKey, JSON.stringify(peerFriends));
  }

  try {
    const batch = writeBatch(db);
    const selfFriendRef = doc(db, "users", userId, "friends", friendId);
    const peerFriendRef = doc(db, "users", friendId, "friends", userId);

    batch.set(selfFriendRef, { friendId, displayName: friendDisplayName, avatarUrl: friendAvatar, active: true });
    batch.set(peerFriendRef, { friendId: userId, displayName: userDisplayName, avatarUrl: userAvatar, active: true });
    
    await batch.commit();
  } catch (err) {
    console.warn("addFriendRelation failed on Firestore, saved of local cache relation.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}

// Mutually dissociate friends
export async function removeFriendRelation(userId: string, friendId: string): Promise<void> {
  const selfKey = `fs_cache_friends_${userId}`;
  const peerKey = `fs_cache_friends_${friendId}`;

  let selfFriends: string[] = [];
  try { selfFriends = JSON.parse(localStorage.getItem(selfKey) || "[]"); } catch (_) {}
  selfFriends = selfFriends.filter(id => id !== friendId);
  localStorage.setItem(selfKey, JSON.stringify(selfFriends));

  let peerFriends: string[] = [];
  try { peerFriends = JSON.parse(localStorage.getItem(peerKey) || "[]"); } catch (_) {}
  peerFriends = peerFriends.filter(id => id !== userId);
  localStorage.setItem(peerKey, JSON.stringify(peerFriends));

  try {
    const batch = writeBatch(db);
    const selfFriendRef = doc(db, "users", userId, "friends", friendId);
    const peerFriendRef = doc(db, "users", friendId, "friends", userId);

    batch.delete(selfFriendRef);
    batch.delete(peerFriendRef);

    await batch.commit();
  } catch (err) {
    console.warn("removeFriendRelation failed on Firestore, severed local cache relation.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}

function updateLocalCardsList(modifier: (cards: Card[]) => Card[]) {
  const cached = localStorage.getItem("fs_cache_cards");
  let list = [];
  if (cached) {
    try { list = JSON.parse(cached); } catch(_) {}
  } else {
    list = [...DEFAULT_CARDS];
  }
  const updated = modifier(list);
  localStorage.setItem("fs_cache_cards", JSON.stringify(updated));
}

// Create Card
export async function createCard(cardName: string, rarity: number, isGold: boolean, imageUrl: string, season: string, category: string): Promise<Card> {
  const id = `pt-custom-${Date.now()}`;
  const card: Card = { id, name: cardName, rarity, isGold, imageUrl: imageUrl || "🎁", season, category };
  
  // Local first
  updateLocalCardsList((cards) => [...cards, card]);

  try {
    await setDoc(doc(db, "cards", id), card);
    return card;
  } catch (err) {
    console.warn("createCard failed on firestore, successfully updated local cache.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
    return card;
  }
}

// Delete Card
export async function deleteCard(cardId: string): Promise<void> {
  // Local first
  updateLocalCardsList((cards) => cards.filter(c => c.id !== cardId));

  try {
    await deleteDoc(doc(db, "cards", cardId));
  } catch (err) {
    console.warn("deleteCard failed on firestore, successfully updated local cache.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}

// Update Card
export async function updateCard(cardId: string, cardName: string, rarity: number, isGold: boolean, imageUrl: string, season: string, category: string): Promise<void> {
  // Local first
  updateLocalCardsList((cards) => cards.map(c => c.id === cardId ? { ...c, name: cardName, rarity, isGold, imageUrl: imageUrl || "🎁", season, category } : c));

  try {
    await updateDoc(doc(db, "cards", cardId), {
      name: cardName,
      rarity,
      isGold,
      imageUrl: imageUrl || "🎁",
      season,
      category
    });
  } catch (err) {
    console.warn("updateCard failed on firestore, successfully updated local cache.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}

// Rename a season across all cards
export async function renameSeason(oldSeason: string, newSeason: string): Promise<void> {
  // Local first
  updateLocalCardsList((cards) => cards.map(c => c.season === oldSeason ? { ...c, season: newSeason } : c));

  try {
    const q = query(collection(db, "cards"), where("season", "==", oldSeason));
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.forEach((d) => {
      batch.update(d.ref, { season: newSeason });
    });
    await batch.commit();
  } catch (err) {
    console.warn("renameSeason failed on firestore, updated local cache.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}

// Delete a season (sets to "未分類賽季")
export async function deleteSeason(seasonName: string): Promise<void> {
  // Local first
  updateLocalCardsList((cards) => cards.map(c => c.season === seasonName ? { ...c, season: "未分類賽季" } : c));

  try {
    const q = query(collection(db, "cards"), where("season", "==", seasonName));
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.forEach((d) => {
      batch.update(d.ref, { season: "未分類賽季" });
    });
    await batch.commit();
  } catch (err) {
    console.warn("deleteSeason failed on firestore, updated local cache.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}

// Rename a category across all cards
export async function renameCategory(oldCategory: string, newCategory: string): Promise<void> {
  // Local first
  updateLocalCardsList((cards) => cards.map(c => c.category === oldCategory ? { ...c, category: newCategory } : c));

  try {
    const q = query(collection(db, "cards"), where("category", "==", oldCategory));
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.forEach((d) => {
      batch.update(d.ref, { category: newCategory });
    });
    await batch.commit();
  } catch (err) {
    console.warn("renameCategory failed on firestore, updated local cache.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}

// Delete a category (sets to "未分類")
export async function deleteCategory(categoryName: string): Promise<void> {
  // Local first
  updateLocalCardsList((cards) => cards.map(c => c.category === categoryName ? { ...c, category: "未分類" } : c));

  try {
    const q = query(collection(db, "cards"), where("category", "==", categoryName));
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.forEach((d) => {
      batch.update(d.ref, { category: "未分類" });
    });
    await batch.commit();
  } catch (err) {
    console.warn("deleteCategory failed on firestore, updated local cache.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}

// Real-time system trades listener
export function listenToTrades(userId: string, onUpdate: (exchanges: Exchange[]) => void) {
  const cacheKey = `fs_cache_trades_${userId}`;
  const cached = localStorage.getItem(cacheKey);
  if (cached) {
    try { onUpdate(JSON.parse(cached)); } catch (_) {}
  } else {
    onUpdate([]);
  }

  try {
    const q = query(
      collection(db, "exchanges"),
      or(
        where("senderId", "==", userId),
        where("receiverId", "==", userId)
      )
    );
    return onSnapshot(q, (snap) => {
      const trades: Exchange[] = [];
      snap.forEach((d) => {
        const ex = d.data() as Exchange;
        trades.push(ex);
      });
      // Sort descending by timestamp
      trades.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      localStorage.setItem(cacheKey, JSON.stringify(trades));
      onUpdate(trades);
    }, (err) => {
      console.warn("listenToTrades snapshot failed, utilizing local cache", err);
      window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
    });
  } catch (error) {
    console.error("onSnapshot initialization for trades failed", error);
    return () => {};
  }
}

// Create new Exchange Proposal
export async function createTradeExchange(
  senderId: string, 
  senderName: string, 
  receiverId: string, 
  receiverName: string, 
  offeredCards: TradeCardItem[], 
  requestedCards: TradeCardItem[]
): Promise<Exchange> {
  const id = `swap-${Date.now()}`;
  const exchange: Exchange = {
    id,
    senderId,
    senderName,
    receiverId,
    receiverName,
    offeredCards,
    requestedCards,
    status: "pending",
    timestamp: new Date().toISOString()
  };

  // Local update first
  const cacheKeys = [`fs_cache_trades_${senderId}`, `fs_cache_trades_${receiverId}`];
  cacheKeys.forEach(key => {
    let list = [];
    try { list = JSON.parse(localStorage.getItem(key) || "[]"); } catch(_) {}
    list.unshift(exchange);
    localStorage.setItem(key, JSON.stringify(list));
  });

  try {
    await setDoc(doc(db, "exchanges", id), exchange);
    return exchange;
  } catch (err) {
    console.warn("createTradeExchange failed on firestore, saved to local cache.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
    return exchange;
  }
}

// Execute accept or cancel of trades atomically (FR-303 bilateral balance updates)
export async function processTradeAction(exchangeId: string, action: "accept" | "cancel", activeUserId: string): Promise<void> {
  // Local first state lookup & swap
  const updateLocalTradeStatus = (exId: string, itemStatus: "completed" | "cancelled") => {
    const usersStr = localStorage.getItem("fs_cache_users");
    let users = [];
    if (usersStr) {
      try { users = JSON.parse(usersStr); } catch(_) {}
    }
    
    // We update trades list for any potential logged user caches
    users.forEach((u: any) => {
      const tKey = `fs_cache_trades_${u.id}`;
      let tradesList = [];
      try { tradesList = JSON.parse(localStorage.getItem(tKey) || "[]"); } catch(_) {}
      const updated = tradesList.map((t: any) => t.id === exId ? { ...t, status: itemStatus } : t);
      localStorage.setItem(tKey, JSON.stringify(updated));
    });
  };

  const tradeRef = doc(db, "exchanges", exchangeId);
  let ex: Exchange | null = null;

  // Let's find it in local storage first to be lightning fast and robust
  const fallbackScan = () => {
    const cachedUsers = ["sim-kade", "sim-gamer", activeUserId];
    for (const uid of cachedUsers) {
      const listStr = localStorage.getItem(`fs_cache_trades_${uid}`);
      if (listStr) {
        try {
          const list = JSON.parse(listStr);
          const found = list.find((t: any) => t.id === exchangeId);
          if (found) return found as Exchange;
        } catch (_) {}
      }
    }
    return null;
  };

  ex = fallbackScan();

  if (action === "cancel") {
    updateLocalTradeStatus(exchangeId, "cancelled");
    try {
      await updateDoc(tradeRef, { status: "cancelled" });
    } catch (_) {
      window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: _ }));
    }
    return;
  }

  if (ex && action === "accept") {
    // 1. Swap offered cards locally
    const senderInvKey = `fs_cache_inventory_${ex.senderId}`;
    const receiverInvKey = `fs_cache_inventory_${ex.receiverId}`;

    let senderInv: { [id: string]: InventoryItem } = {};
    let receiverInv: { [id: string]: InventoryItem } = {};

    try { senderInv = JSON.parse(localStorage.getItem(senderInvKey) || "{}"); } catch (_) {}
    try { receiverInv = JSON.parse(localStorage.getItem(receiverInvKey) || "{}"); } catch (_) {}

    for (const item of ex.offeredCards) {
      const originalSenderQty = senderInv[item.cardId]?.quantity || 0;
      const originalReceiverQty = receiverInv[item.cardId]?.quantity || 0;

      senderInv[item.cardId] = { cardId: item.cardId, quantity: Math.max(0, originalSenderQty - item.quantity), wanted: false };
      receiverInv[item.cardId] = { cardId: item.cardId, quantity: originalReceiverQty + item.quantity, wanted: false };
    }

    // 2. Swap requested cards locally
    for (const item of ex.requestedCards) {
      const originalSenderQty = senderInv[item.cardId]?.quantity || 0;
      const originalReceiverQty = receiverInv[item.cardId]?.quantity || 0;

      receiverInv[item.cardId] = { cardId: item.cardId, quantity: Math.max(0, originalReceiverQty - item.quantity), wanted: false };
      senderInv[item.cardId] = { cardId: item.cardId, quantity: originalSenderQty + item.quantity, wanted: false };
    }

    localStorage.setItem(senderInvKey, JSON.stringify(senderInv));
    localStorage.setItem(receiverInvKey, JSON.stringify(receiverInv));

    updateLocalTradeStatus(exchangeId, "completed");

    // Send local notifications
    const nSenderKey = `fs_cache_notifications_${ex.senderId}`;
    const nReceiverKey = `fs_cache_notifications_${ex.receiverId}`;
    
    let nSender = [];
    let nReceiver = [];
    try { nSender = JSON.parse(localStorage.getItem(nSenderKey) || "[]"); } catch(_) {}
    try { nReceiver = JSON.parse(localStorage.getItem(nReceiverKey) || "[]"); } catch(_) {}

    const createNtf = (uid: string, title: string, text: string) => ({
      id: `ntf-local-${Date.now()}-${Math.random()}`,
      userId: uid,
      title,
      message: text,
      read: false,
      timestamp: new Date().toISOString(),
      type: "trade" as const
    });

    nSender.unshift(createNtf(ex.senderId, "交易成功完成 🤝 (模擬)", `好消息！與「${ex.receiverName}」的交易已在離線沙盒中完成！`));
    nReceiver.unshift(createNtf(ex.receiverId, "交易成功完成 🤝 (模擬)", `好消息！與「${ex.senderName}」的交易已在離線沙盒中完成！`));

    localStorage.setItem(nSenderKey, JSON.stringify(nSender));
    localStorage.setItem(nReceiverKey, JSON.stringify(nReceiver));
  }

  // Attempt Firestore real transactional swaps
  try {
    const snap = await getDoc(tradeRef);
    if (!snap.exists()) {
      return; // Already deleted or handled
    }
    const dbEx = snap.data() as Exchange;
    if (dbEx.status !== "pending") {
      return;
    }

    const batch = writeBatch(db);

    for (const item of dbEx.offeredCards) {
      const senderCardRef = doc(db, "users", dbEx.senderId, "inventory", item.cardId);
      const receiverCardRef = doc(db, "users", dbEx.receiverId, "inventory", item.cardId);

      const senderDoc = await getDoc(senderCardRef);
      const currentSenderQty = senderDoc.exists() ? (senderDoc.data() as InventoryItem).quantity : 0;
      const receiverDoc = await getDoc(receiverCardRef);
      const currentReceiverQty = receiverDoc.exists() ? (receiverDoc.data() as InventoryItem).quantity : 0;

      batch.set(senderCardRef, { cardId: item.cardId, quantity: Math.max(0, currentSenderQty - item.quantity), wanted: false });
      batch.set(receiverCardRef, { cardId: item.cardId, quantity: currentReceiverQty + item.quantity, wanted: false });
    }

    for (const item of dbEx.requestedCards) {
      const senderCardRef = doc(db, "users", dbEx.senderId, "inventory", item.cardId);
      const receiverCardRef = doc(db, "users", dbEx.receiverId, "inventory", item.cardId);

      const receiverDoc = await getDoc(receiverCardRef);
      const currentReceiverQty = receiverDoc.exists() ? (receiverDoc.data() as InventoryItem).quantity : 0;
      const senderDoc = await getDoc(senderCardRef);
      const currentSenderQty = senderDoc.exists() ? (senderDoc.data() as InventoryItem).quantity : 0;

      batch.set(receiverCardRef, { cardId: item.cardId, quantity: Math.max(0, currentReceiverQty - item.quantity), wanted: false });
      batch.set(senderCardRef, { cardId: item.cardId, quantity: currentSenderQty + item.quantity, wanted: false });
    }

    batch.update(tradeRef, { status: "completed" });
    await batch.commit();

    try {
      await sendNotification(dbEx.senderId, "交易成功完成 🤝", `好消息！您發起與「${dbEx.receiverName}」的卡牌交換提案已順利落實！`, "trade");
      await sendNotification(dbEx.receiverId, "交易成功完成 🤝", `好消息！您同意與「${dbEx.senderName}」的卡牌交換提案已順利落實！`, "trade");
    } catch (_) {}

  } catch (err: any) {
    console.warn("processTradeAction failed on Firestore, but executed successfully in offline sandbox.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}

// Real-time system logs database listener
export function listenToLogs(onUpdate: (logs: OperationLog[]) => void) {
  const cacheKey = "fs_cache_logs";
  const cached = localStorage.getItem(cacheKey);
  if (cached) {
    try { onUpdate(JSON.parse(cached)); } catch (_) {}
  } else {
    onUpdate([]);
  }

  try {
    const colRef = collection(db, "logs");
    return onSnapshot(colRef, (snap) => {
      const list: OperationLog[] = [];
      snap.forEach((d) => {
        list.push(d.data() as OperationLog);
      });
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const selected = list.slice(0, 50);
      localStorage.setItem(cacheKey, JSON.stringify(selected));
      onUpdate(selected);
    }, (err) => {
      console.warn("listenToLogs snapshot failed, using local cache", err);
      window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
    });
  } catch (error) {
    console.error("onSnapshot initialization for audit logs failed", error);
    return () => {};
  }
}

// Write record to central audit log tracker
export async function writeAuditLog(
  operatorId: string,
  operatorName: string,
  targetUserId: string,
  targetUserName: string,
  cardId: string | null,
  cardName: string | null,
  actionType: "add" | "reduce" | "wanted_on" | "wanted_off" | "exchange" | "friend_add" | "friend_remove",
  quantityChange: number
): Promise<void> {
  const id = `log-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
  const itemLog: OperationLog = {
    id,
    operatorId,
    operatorName,
    targetUserId,
    targetUserName,
    cardId,
    cardName,
    actionType,
    quantityChange,
    createdAt: new Date().toISOString()
  };

  // Local first
  const cacheKey = "fs_cache_logs";
  let logs = [];
  try { logs = JSON.parse(localStorage.getItem(cacheKey) || "[]"); } catch(_) {}
  logs.unshift(itemLog);
  localStorage.setItem(cacheKey, JSON.stringify(logs.slice(0, 50)));

  try {
    await setDoc(doc(db, "logs", id), itemLog);
  } catch (err) {
    console.warn("writeAuditLog failed on Firestore, saved locally.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}

// Admin profiles setup profile
export async function updateProfileDetails(userId: string, displayName: string, bio: string, avatarUrl: string): Promise<void> {
  // Update local caches
  const profileKey = `fs_cache_profile_${userId}`;
  const localProfileStr = localStorage.getItem(profileKey);
  if (localProfileStr) {
    try {
      const p = JSON.parse(localProfileStr);
      localStorage.setItem(profileKey, JSON.stringify({ ...p, displayName, bio, avatarUrl }));
    } catch (_) {}
  }

  const cachedUsersStr = localStorage.getItem("fs_cache_users");
  if (cachedUsersStr) {
    try {
      const users = JSON.parse(cachedUsersStr) as UserType[];
      const updated = users.map(u => u.id === userId ? { ...u, displayName, bio, avatarUrl } : u);
      localStorage.setItem("fs_cache_users", JSON.stringify(updated));
    } catch (_) {}
  }

  const docRef = doc(db, "users", userId);
  try {
    await updateDoc(docRef, { displayName, bio, avatarUrl });
  } catch (err) {
    console.warn("updateProfileDetails failed on Firestore, saved in local cache.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}

// Complete database reset to demonstration values (Administrator only)
export async function resetFirestoreDemoDatabase() {
  const batchUsers = [
    {
      id: "sim-kade",
      username: "sim-kade",
      displayName: "資深卡商（Kade）",
      googleName: "Kade Simulated Account",
      avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80",
      bio: "天天玩樂園首席收集大師！第一季卡冊已全滿，熱烈尋求第二季與第三季流星雨、狂野金剛。",
      email: "sim.kade@example.com",
      role: "vice_admin", // Pre-assigned vice admin
      createdAt: new Date().toISOString()
    },
    {
      id: "sim-gamer",
      username: "sim-gamer",
      displayName: "精明卡友 123",
      googleName: "模擬好友 Gamer 123",
      avatarUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=120&auto=format&fit=crop&q=80",
      bio: "佛系玩家，多多指教。目前還缺不少第一季卡，多的重卡可以跟我換任何我有多出來的唷。",
      email: "sim.gamer@example.com",
      role: "user",
      createdAt: new Date().toISOString()
    }
  ];

  // 1. Reset local storage caches first to build full consistency instantly
  localStorage.setItem("fs_cache_cards", JSON.stringify(DEFAULT_CARDS));
  localStorage.setItem("fs_cache_users", JSON.stringify(batchUsers));

  const kadeInv = {
    "pt-ocean-01": { cardId: "pt-ocean-01", quantity: 2, wanted: false },
    "pt-ocean-03": { cardId: "pt-ocean-03", quantity: 0, wanted: true },
    "pt-ocean-05": { cardId: "pt-ocean-05", quantity: 3, wanted: false },
    "pt-space-02": { cardId: "pt-space-02", quantity: 1, wanted: false },
    "pt-space-04": { cardId: "pt-space-04", quantity: 0, wanted: true },
    "pt-forest-01": { cardId: "pt-forest-01", quantity: 0, wanted: true },
    "pt-forest-02": { cardId: "pt-forest-02", quantity: 1, wanted: false }
  };
  localStorage.setItem("fs_cache_inventory_sim-kade", JSON.stringify(kadeInv));

  const gamerInv = {
    "pt-ocean-01": { cardId: "pt-ocean-01", quantity: 0, wanted: true },
    "pt-ocean-03": { cardId: "pt-ocean-03", quantity: 4, wanted: false },
    "pt-space-02": { cardId: "pt-space-02", quantity: 0, wanted: true },
    "pt-space-04": { cardId: "pt-space-04", quantity: 3, wanted: false },
    "pt-forest-01": { cardId: "pt-forest-01", quantity: 2, wanted: false },
    "pt-forest-02": { cardId: "pt-forest-02", quantity: 0, wanted: true }
  };
  localStorage.setItem("fs_cache_inventory_sim-gamer", JSON.stringify(gamerInv));

  localStorage.setItem("fs_cache_trades_sim-kade", JSON.stringify([]));
  localStorage.setItem("fs_cache_trades_sim-gamer", JSON.stringify([]));
  localStorage.setItem("fs_cache_friendRequests", JSON.stringify([]));
  localStorage.setItem("fs_cache_friends_sim-kade", JSON.stringify(["sim-gamer"]));
  localStorage.setItem("fs_cache_friends_sim-gamer", JSON.stringify(["sim-kade"]));

  const initialLog: OperationLog = {
    id: "log-init",
    operatorId: "system",
    operatorName: "系統管理員",
    targetUserId: "all",
    targetUserName: "全體玩家",
    cardId: null,
    cardName: null,
    actionType: "exchange",
    quantityChange: 0,
    createdAt: new Date().toISOString()
  };
  localStorage.setItem("fs_cache_logs", JSON.stringify([initialLog]));

  // Attempt real database reset in Firestore
  try {
    for (const card of DEFAULT_CARDS) {
      await setDoc(doc(db, "cards", card.id), card);
    }
    for (const dUser of batchUsers) {
      await setDoc(doc(db, "users", dUser.id), dUser);
      if (dUser.id === "sim-kade") {
        for (const item of Object.values(kadeInv)) {
          await setDoc(doc(db, "users", "sim-kade", "inventory", item.cardId), item);
        }
      }
      if (dUser.id === "sim-gamer") {
        for (const item of Object.values(gamerInv)) {
          await setDoc(doc(db, "users", "sim-gamer", "inventory", item.cardId), item);
        }
      }
    }
    const exSnaps = await getDocs(collection(db, "exchanges"));
    for (const doc of exSnaps.docs) {
      await deleteDoc(doc.ref);
    }
    const logSnaps = await getDocs(collection(db, "logs"));
    for (const doc of logSnaps.docs) {
      await deleteDoc(doc.ref);
    }
    await writeAuditLog("system", "系統管理員", "all", "全體玩家", null, "初始化範例資料庫", "exchange", 0);
  } catch (err) {
    console.warn("resetFirestoreDemoDatabase partially failed on cloud db. Sandbox simulated database was successfully rebuilt offline.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}

// ----------------------------------------------------
// FRIEND REQUESTS SERVICE HELPERS
// ----------------------------------------------------

export async function sendFriendRequest(
  senderId: string,
  senderName: string,
  senderAvatar: string,
  receiverId: string,
  receiverName: string,
  receiverAvatar: string
): Promise<void> {
  const id = `req-${Date.now()}`;
  const payload: FriendRequest = {
    id,
    senderId,
    senderName,
    senderAvatar,
    receiverId,
    receiverName,
    receiverAvatar,
    status: "pending",
    timestamp: new Date().toISOString()
  };

  // Local first
  let list: FriendRequest[] = [];
  try { list = JSON.parse(localStorage.getItem("fs_cache_friendRequests") || "[]"); } catch(_) {}
  
  const duplicate = list.some(r => 
    ((r.senderId === senderId && r.receiverId === receiverId) || (r.senderId === receiverId && r.receiverId === senderId)) && 
    (r.status === "pending" || r.status === "accepted")
  );

  if (duplicate) {
    throw new Error("您與對方已存在好友申請，正在等待審查或雙方已是好友！");
  }

  list.unshift(payload);
  localStorage.setItem("fs_cache_friendRequests", JSON.stringify(list));

  // Local notify
  const rcvNtfKey = `fs_cache_notifications_${receiverId}`;
  let rcvNtfs = [];
  try { rcvNtfs = JSON.parse(localStorage.getItem(rcvNtfKey) || "[]"); } catch(_) {}
  rcvNtfs.unshift({
    id: `ntf-freq-${Date.now()}`,
    userId: receiverId,
    title: "收到好友申請 📬 (模擬)",
    message: `玩家「${senderName}」向您發送了好友申請！`,
    read: false,
    timestamp: new Date().toISOString(),
    type: "friend_request" as const
  });
  localStorage.setItem(rcvNtfKey, JSON.stringify(rcvNtfs));

  // Try Firestore
  try {
    const docRef = doc(db, "friendRequests", id);
    await setDoc(docRef, payload);
    await sendNotification(
      receiverId,
      "收到好友申請 📬",
      `玩家「${senderName}」向您發送了好友申請！可前往「天天好友聯絡簿」進行審理。`,
      "friend_request"
    );
  } catch (err) {
    console.warn("sendFriendRequest failed on Firestore, saved locally.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}

export function listenToFriendRequests(userId: string, onUpdate: (requests: FriendRequest[]) => void) {
  const cached = localStorage.getItem("fs_cache_friendRequests");
  if (cached) {
    try {
      const all: FriendRequest[] = JSON.parse(cached);
      const filtered = all.filter(r => r.senderId === userId || r.receiverId === userId);
      onUpdate(filtered);
    } catch (_) {}
  } else {
    onUpdate([]);
  }

  try {
    const q = query(
      collection(db, "friendRequests"),
      or(
        where("senderId", "==", userId),
        where("receiverId", "==", userId)
      )
    );
    return onSnapshot(q, (snap) => {
      const list: FriendRequest[] = [];
      snap.forEach((d) => {
        list.push(d.data() as FriendRequest);
      });
      list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      localStorage.setItem("fs_cache_friendRequests", JSON.stringify(list));
      onUpdate(list);
    }, (err) => {
      console.warn("listenToFriendRequests snapshot failed, using local storage cache", err);
      window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
    });
  } catch (error) {
    console.error("onSnapshot initialization for friend requests failed", error);
    return () => {};
  }
}

export async function acceptFriendRequest(request: FriendRequest): Promise<void> {
  // Update local Request status
  let list: FriendRequest[] = [];
  try { list = JSON.parse(localStorage.getItem("fs_cache_friendRequests") || "[]"); } catch(_) {}
  const updated = list.map(r => r.id === request.id ? { ...r, status: "accepted" as const } : r);
  localStorage.setItem("fs_cache_friendRequests", JSON.stringify(updated));

  // Trigger local buddy link
  await addFriendRelation(
    request.senderId,
    request.senderName,
    request.senderAvatar,
    request.receiverId,
    request.receiverName,
    request.receiverAvatar
  );

  // Local notify sender
  const sndNtfKey = `fs_cache_notifications_${request.senderId}`;
  let sndNtfs = [];
  try { sndNtfs = JSON.parse(localStorage.getItem(sndNtfKey) || "[]"); } catch(_) {}
  sndNtfs.unshift({
    id: `ntf-faccept-${Date.now()}`,
    userId: request.senderId,
    title: "好友申請已通過 🎉 (模擬)",
    message: `「${request.receiverName}」已接受您的好友申請！`,
    read: false,
    timestamp: new Date().toISOString(),
    type: "friend_request" as const
  });
  localStorage.setItem(sndNtfKey, JSON.stringify(sndNtfs));

  // Try Firestore
  try {
    const batch = writeBatch(db);
    const reqRef = doc(db, "friendRequests", request.id);
    batch.update(reqRef, { status: "accepted" });
    await batch.commit();

    await addFriendRelation(
      request.senderId,
      request.senderName,
      request.senderAvatar,
      request.receiverId,
      request.receiverName,
      request.receiverAvatar
    );

    await sendNotification(
      request.senderId,
      "好友申請已通過 🎉",
      `「${request.receiverName}」已接受您的好友申請！歡迎即時查看對方收藏並相互送卡或交換拉。`,
      "friend_request"
    );

    await writeAuditLog(
      request.receiverId,
      request.receiverName,
      request.senderId,
      request.senderName,
      null,
      null,
      "friend_add",
      0
    );
  } catch (err) {
    console.warn("acceptFriendRequest failed on Firestore, but successfully set in offline sandbox.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}

export async function declineFriendRequest(requestId: string, receiverId: string, receiverName: string, senderId: string): Promise<void> {
  // Local first
  let list: FriendRequest[] = [];
  try { list = JSON.parse(localStorage.getItem("fs_cache_friendRequests") || "[]"); } catch(_) {}
  const updated = list.map(r => r.id === requestId ? { ...r, status: "declined" as const } : r);
  localStorage.setItem("fs_cache_friendRequests", JSON.stringify(updated));

  const sndNtfKey = `fs_cache_notifications_${senderId}`;
  let sndNtfs = [];
  try { sndNtfs = JSON.parse(localStorage.getItem(sndNtfKey) || "[]"); } catch(_) {}
  sndNtfs.unshift({
    id: `ntf-fdecline-${Date.now()}`,
    userId: senderId,
    title: "好友申請未通過 🚫 (模擬)",
    message: `玩家「${receiverName}」婉拒了您的好友申請。`,
    read: false,
    timestamp: new Date().toISOString(),
    type: "friend_request" as const
  });
  localStorage.setItem(sndNtfKey, JSON.stringify(sndNtfs));

  try {
    const reqRef = doc(db, "friendRequests", requestId);
    await updateDoc(reqRef, { status: "declined" });
    await sendNotification(
      senderId,
      "好友申請未通過 🚫",
      `玩家「${receiverName}」婉拒了您的好友申請。`,
      "friend_request"
    );
  } catch (err) {
    console.warn("declineFriendRequest failed on Firestore, executed local decline fallback.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}

// ----------------------------------------------------
// NOTIFICATIONS SERVICE HELPERS
// ----------------------------------------------------

export async function sendNotification(
  userId: string,
  title: string,
  message: string,
  type: "gift" | "trade" | "friend_request" | "system"
): Promise<void> {
  const id = `ntf-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
  const payload: Notification = {
    id,
    userId,
    title,
    message,
    read: false,
    timestamp: new Date().toISOString(),
    type
  };

  // Local first
  const cacheKey = `fs_cache_notifications_${userId}`;
  let list = [];
  try { list = JSON.parse(localStorage.getItem(cacheKey) || "[]"); } catch(_) {}
  list.unshift(payload);
  localStorage.setItem(cacheKey, JSON.stringify(list));

  try {
    const docRef = doc(db, "notifications", id);
    await setDoc(docRef, payload);
  } catch (err) {
    console.warn("sendNotification failed on Firestore, saved to local cache.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}

export function listenToNotifications(userId: string, onUpdate: (notifications: Notification[]) => void) {
  const cacheKey = `fs_cache_notifications_${userId}`;
  const cached = localStorage.getItem(cacheKey);
  if (cached) {
    try { onUpdate(JSON.parse(cached)); } catch (_) {}
  } else {
    onUpdate([]);
  }

  try {
    const q = query(collection(db, "notifications"), where("userId", "==", userId));
    return onSnapshot(q, (snap) => {
      const list: Notification[] = [];
      snap.forEach((d) => {
        list.push(d.data() as Notification);
      });
      list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      localStorage.setItem(cacheKey, JSON.stringify(list));
      onUpdate(list);
    }, (err) => {
      console.warn("listenToNotifications snapshot failed, utilizing local fallback.", err);
      window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
    });
  } catch (error) {
    console.error("onSnapshot initialization for notifications failed", error);
    return () => {};
  }
}

export async function markNotificationAsRead(id: string): Promise<void> {
  // Try scanning local items and mutating read state
  const scanUsers = ["sim-kade", "sim-gamer"];
  // Add active user from logged profiles if cached
  const profileKeys = Object.keys(localStorage).filter(k => k.startsWith("fs_cache_profile_"));
  profileKeys.forEach(k => {
    const uid = k.replace("fs_cache_profile_", "");
    if (!scanUsers.includes(uid)) scanUsers.push(uid);
  });

  scanUsers.forEach(uid => {
    const key = `fs_cache_notifications_${uid}`;
    const ntfStr = localStorage.getItem(key);
    if (ntfStr) {
      try {
        const list = JSON.parse(ntfStr) as Notification[];
        const updated = list.map(n => n.id === id ? { ...n, read: true } : n);
        localStorage.setItem(key, JSON.stringify(updated));
      } catch (_) {}
    }
  });

  try {
    const docRef = doc(db, "notifications", id);
    await updateDoc(docRef, { read: true });
  } catch (err) {
    console.warn("markNotificationAsRead failed on Firestore, marked locally.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}

export async function markAllNotificationsAsRead(userId: string, notifications: Notification[]): Promise<void> {
  const cacheKey = `fs_cache_notifications_${userId}`;
  let list: Notification[] = [];
  try { list = JSON.parse(localStorage.getItem(cacheKey) || "[]"); } catch(_) {}
  const updated = list.map(n => n.userId === userId ? { ...n, read: true } : n);
  localStorage.setItem(cacheKey, JSON.stringify(updated));

  try {
    const batch = writeBatch(db);
    for (const n of notifications) {
      if (!n.read && n.userId === userId) {
        const docRef = doc(db, "notifications", n.id);
        batch.update(docRef, { read: true });
      }
    }
    await batch.commit();
  } catch (err) {
    console.warn("markAllNotificationsAsRead failed on Firestore, updated local caches.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}

// ----------------------------------------------------
// GIFT CARDS SERVICE HELPER
// ----------------------------------------------------

export async function giftCardToFriend(
  senderId: string,
  senderName: string,
  receiverId: string,
  receiverName: string,
  cardId: string,
  cardName: string,
  cardImg: string
): Promise<void> {
  // Local swap first
  const senderInvKey = `fs_cache_inventory_${senderId}`;
  const receiverInvKey = `fs_cache_inventory_${receiverId}`;

  let senderInv: { [id: string]: InventoryItem } = {};
  let receiverInv: { [id: string]: InventoryItem } = {};

  try { senderInv = JSON.parse(localStorage.getItem(senderInvKey) || "{}"); } catch (_) {}
  try { receiverInv = JSON.parse(localStorage.getItem(receiverInvKey) || "{}"); } catch (_) {}

  const currentSndQty = senderInv[cardId]?.quantity || 0;
  if (currentSndQty < 1) {
    throw new Error(`贈卡失敗：您擁有的「${cardName}」庫存不足，無法贈送！`);
  }

  const currentRcvQty = receiverInv[cardId]?.quantity || 0;

  senderInv[cardId] = { cardId, quantity: Math.max(0, currentSndQty - 1), wanted: false };
  receiverInv[cardId] = { cardId, quantity: currentRcvQty + 1, wanted: false };

  localStorage.setItem(senderInvKey, JSON.stringify(senderInv));
  localStorage.setItem(receiverInvKey, JSON.stringify(receiverInv));

  // Local notifications and audit logging
  await sendNotification(
    receiverId,
    "收到贈送卡牌 🎁 (模擬)",
    `好消息！「${senderName}」向您贈送了一張卡牌「${cardImg} ${cardName}」！`,
    "gift"
  );
  await writeAuditLog(senderId, senderName, receiverId, receiverName, cardId, cardName, "reduce", 1);

  // Attempt real Firestore transactions
  try {
    const senderCardRef = doc(db, "users", senderId, "inventory", cardId);
    const receiverCardRef = doc(db, "users", receiverId, "inventory", cardId);

    const senderDoc = await getDoc(senderCardRef);
    const currentSenderQty = senderDoc.exists() ? (senderDoc.data() as InventoryItem).quantity : 0;
    
    if (currentSenderQty < 1) {
      return; // Handled locally anyway
    }

    const receiverDoc = await getDoc(receiverCardRef);
    const currentReceiverQty = receiverDoc.exists() ? (receiverDoc.data() as InventoryItem).quantity : 0;

    const batch = writeBatch(db);
    batch.set(senderCardRef, {
      cardId,
      quantity: Math.max(0, currentSenderQty - 1),
      wanted: false
    });
    batch.set(receiverCardRef, {
      cardId,
      quantity: currentReceiverQty + 1,
      wanted: false
    });

    await batch.commit();

    await sendNotification(
      receiverId,
      "收到贈送卡牌 🎁",
      `好消息！「${senderName}」向您贈送了一張卡牌「${cardImg} ${cardName}」！已自動加入您的卡盤收藏中。`,
      "gift"
    );

    await writeAuditLog(
      senderId,
      senderName,
      receiverId,
      receiverName,
      cardId,
      cardName,
      "reduce",
      1
    );
  } catch (err) {
    console.warn("giftCardToFriend failed on Firestore, but gifted successfully in offline sandbox.", err);
    window.dispatchEvent(new CustomEvent("firestore-quota-exceeded", { detail: err }));
  }
}
