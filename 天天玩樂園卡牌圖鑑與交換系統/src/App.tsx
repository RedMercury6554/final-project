import React, { useState, useEffect } from "react";
import { 
  BookOpen, 
  ArrowLeftRight, 
  Sparkles, 
  UserPlus, 
  ClipboardList, 
  Settings, 
  User, 
  Loader2, 
  RefreshCw, 
  CheckCircle,
  HelpCircle,
  ShieldCheck,
  Award,
  LogOut,
  ShieldAlert,
  Bell,
  BellRing
} from "lucide-react";
import { Card, User as UserType, Exchange, OperationLog, InventoryItem, FriendRequest, Notification } from "./types";
import CardGrid from "./components/CardGrid";
import ExchangeManager from "./components/ExchangeManager";
import OcrUploader from "./components/OcrUploader";
import FriendsList from "./components/FriendsList";
import LogsViewer from "./components/LogsViewer";
import PersonalSettings from "./components/PersonalSettings";

// Import firebase services
import { auth, isPlaceholderConfig } from "./lib/firebase";
import { 
  loginWithGoogle, 
  logoutUser, 
  syncUserInFirestore, 
  assignUserRole, 
  listenToCards, 
  listenToUsers, 
  listenToUserInventory, 
  updateInventory, 
  listenToFriends, 
  addFriendRelation, 
  removeFriendRelation, 
  listenToTrades, 
  createTradeExchange, 
  processTradeAction, 
  listenToLogs, 
  writeAuditLog, 
  updateProfileDetails, 
  resetFirestoreDemoDatabase,
  ensureAndFetchCards,
  sendFriendRequest,
  listenToFriendRequests,
  acceptFriendRequest,
  declineFriendRequest,
  listenToNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  giftCardToFriend
} from "./lib/firebaseService";
import { onAuthStateChanged, User as FirebaseUser } from "firebase/auth";

export default function App() {
  const [activeTab, setActiveTab] = useState<"cards" | "exchange" | "ocr" | "friends" | "logs" | "settings">("cards");
  
  // Custom dialogs state for superior native iFrame compliance (replaces confirm & alert)
  const [confirmModal, setConfirmModal] = useState<{
    show: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  const [alertModal, setAlertModal] = useState<{
    show: boolean;
    title: string;
    message: string;
  } | null>(null);

  const askConfirmation = (title: string, message: string, onConfirm: () => void) => {
    setConfirmModal({ show: true, title, message, onConfirm });
  };

  const triggerAlert = (message: string, title: string = "系統提示") => {
    setAlertModal({ show: true, title, message });
  };

  useEffect(() => {
    window.alert = (msg: string) => {
      triggerAlert(msg);
    };
  }, []);

  // Storage state
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [currentUser, setCurrentUser] = useState<UserType | null>(null);
  const [allUsers, setAllUsers] = useState<UserType[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [inventories, setInventories] = useState<{ [userId: string]: { [cardId: string]: InventoryItem } }>({});
  const [friends, setFriends] = useState<UserType[]>([]);
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [logs, setLogs] = useState<OperationLog[]>([]);
  
  // New States for Friend Requests & Notifications (Agreement Flow)
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showNotifTray, setShowNotifTray] = useState(false);
  const [showSandboxUsers, setShowSandboxUsers] = useState(true);
  
  // Loading & status helpers
  const [authReady, setAuthReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [errorString, setErrorString] = useState<string | null>(null);
  const [isQuotaExceeded, setIsQuotaExceeded] = useState(false);

  // Listen to custom quota exceeded event
  useEffect(() => {
    const handleQuotaExceeded = () => {
      setIsQuotaExceeded(true);
    };
    window.addEventListener("firestore-quota-exceeded", handleQuotaExceeded);
    return () => {
      window.removeEventListener("firestore-quota-exceeded", handleQuotaExceeded);
    };
  }, []);

  // Authenticate and subscribe to database events in real-time
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setSyncing(true);
        try {
          setFbUser(user);
          // Sync profile in Firestore (creates record if not existing, assigns Superadmin role if eggrollpyparty@gmail.com)
          const profile = await syncUserInFirestore(user);
          setCurrentUser(profile);
          setErrorString(null);
        } catch (err: any) {
          console.error("Auth sync error:", err);
          setErrorString("登入身分初始化同步失敗：" + err.message);
        } finally {
          setSyncing(false);
          setAuthReady(true);
        }
      } else {
        setFbUser(null);
        setCurrentUser(null);
        setAuthReady(true);
      }
    });

    return () => {
      unsubscribeAuth();
    };
  }, []);

  // 1. Listen to cards dictionary and users list globally (avoids locking mock users on login page)
  useEffect(() => {
    const unsubCards = listenToCards((allCards) => {
      setCards(allCards);
    });

    const unsubUsers = listenToUsers((usersList) => {
      setAllUsers(usersList);
    });

    return () => {
      unsubCards();
      unsubUsers();
    };
  }, []);

  // Set up listeners for the authenticated user session
  useEffect(() => {
    // Clear user-specific states to prevent mixing notifications/trades/friendRequests across users
    setExchanges([]);
    setFriendRequests([]);
    setNotifications([]);

    if (!currentUser) return;

    setSyncing(true);

    // 3. Listen to exchanges (trading requests involving current user)
    const unsubTrades = listenToTrades(currentUser.id, (tradesList) => {
      setExchanges(tradesList);
    });

    // 4. Listen to central log audit trail
    const unsubLogs = listenToLogs((allLogs) => {
      setLogs(allLogs);
    });

    // 5. Listen to friend requests (real-time pending approval)
    const unsubReqs = listenToFriendRequests(currentUser.id, (reqsList) => {
      setFriendRequests(reqsList);
    });

    // 6. Listen to incoming/outgoing user notifications
    const unsubNotifs = listenToNotifications(currentUser.id, (notifList) => {
      setNotifications(notifList);
    });

    setSyncing(false);

    return () => {
      unsubTrades();
      unsubLogs();
      unsubReqs();
      unsubNotifs();
    };
  }, [currentUser]);

  // Handle inventory subscriptions for ALL users dynamically to build the inventories mapping
  useEffect(() => {
    if (allUsers.length === 0) return;

    const unsubs: (() => void)[] = [];

    allUsers.forEach((user) => {
      // Subscribe to user inventory
      const unsub = listenToUserInventory(user.id, (userInv) => {
        setInventories((prev) => ({
          ...prev,
          [user.id]: userInv
        }));
      });
      unsubs.push(unsub);
    });

    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [allUsers]);

  // Handle mapping friend details dynamically
  useEffect(() => {
    if (!currentUser) return;

    // Listen to friends list identifiers
    const unsubFriends = listenToFriends(currentUser.id, (friendIds) => {
      const activeFriendsList = allUsers.filter((u) => friendIds.includes(u.id));
      setFriends(activeFriendsList);
    });

    return () => {
      unsubFriends();
    };
  }, [currentUser, allUsers]);

  // Sign In Trigger
  const handleGoogleSignIn = async () => {
    setSyncing(true);
    try {
      const user = await loginWithGoogle();
      if (user) {
        setErrorString(null);
      } else if (isPlaceholderConfig) {
        setErrorString("由於此環境尚未綁定 Live Firebase 專案，Google 登入對話框已被取消。您可以一鍵啟用右側『開發人員沙盒調試面板』的角色扮演，直接開始本機調試！");
      }
    } catch (err: any) {
      setErrorString("Google 登入失敗: " + err.message);
    } finally {
      setSyncing(false);
    }
  };

  // Sign Out Trigger
  const handleSignOut = () => {
    askConfirmation(
      "登出確認",
      "確定要登出天天玩樂園卡牌互助會嗎？登出後將安全返回系統授權首頁。",
      async () => {
        setSyncing(true);
        try {
          await logoutUser();
          setFbUser(null);
          setCurrentUser(null);
          setActiveTab("cards");
          setErrorString(null);
        } catch (err: any) {
          setErrorString(err.message);
        } finally {
          setSyncing(false);
        }
      }
    );
  };

  // Switch to Mock Account for easy local testing sandbox
  const handleSwitchMockUser = async (userId: string) => {
    setSyncing(true);
    try {
      // Find within allUsers
      let matched = allUsers.find((u) => u.id === userId);
      if (!matched) {
        // If not found, perhaps they haven't been seeded yet. Let's auto-initialize!
        await resetFirestoreDemoDatabase();
        // Fallback default definitions so the user logs in instantly and the listener updates afterwards
        const kadeObj = {
          id: "sim-kade",
          username: "sim-kade",
          displayName: "資深卡商（Kade）",
          googleName: "Kade Simulated Account",
          avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80",
          bio: "天天玩樂園首席收集大師！第一季卡冊已全滿，熱烈尋求第二季與第三季流星雨、狂野金剛。",
          email: "sim.kade@example.com",
          role: "vice_admin" as const,
          createdAt: new Date().toISOString()
        };
        const gamerObj = {
          id: "sim-gamer",
          username: "sim-gamer",
          displayName: "精明卡友 123",
          googleName: "模擬好友 Gamer 123",
          avatarUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=120&auto=format&fit=crop&q=80",
          bio: "佛系玩家，多多指教。目前還缺不少第一季卡，多的重卡可以跟我換任何我有多出來的唷。",
          email: "sim.gamer@example.com",
          role: "user" as const,
          createdAt: new Date().toISOString()
        };
        matched = userId === "sim-kade" ? kadeObj : gamerObj;
      }
      
      setCurrentUser(matched);
      setErrorString(null);
    } catch (err: any) {
      alert("載入測試帳號失敗: " + err.message);
    } finally {
      setSyncing(false);
    }
  };

  // Update inventories (FR-201, 202, 203 directly to Firestore)
  const handleUpdateInventory = async (targetUserId: string, cardId: string, quantity: number, wanted: boolean) => {
    setSyncing(true);
    try {
      const card = cards.find(c => c.id === cardId);
      const originalQty = inventories[targetUserId]?.[cardId]?.quantity || 0;
      const originalWanted = inventories[targetUserId]?.[cardId]?.wanted || false;

      await updateInventory(targetUserId, cardId, quantity, wanted);
      
      // Determine what action took place for beautiful audit logging
      let actType: "add" | "reduce" | "wanted_on" | "wanted_off" = "add";
      let change = 0;
      if (quantity > originalQty) {
        actType = "add";
        change = quantity - originalQty;
      } else if (quantity < originalQty) {
        actType = "reduce";
        change = originalQty - quantity;
      } else if (wanted && !originalWanted) {
        actType = "wanted_on";
      } else if (!wanted && originalWanted) {
        actType = "wanted_off";
      }

      await writeAuditLog(
        currentUser!.id,
        currentUser!.displayName,
        targetUserId,
        allUsers.find(u => u.id === targetUserId)?.displayName || targetUserId,
        cardId,
        card?.name || cardId,
        actType,
        change
      );
    } catch (err: any) {
      alert("庫存寫入失敗: " + err.message);
    } finally {
      setSyncing(false);
    }
  };

  // Update profile details (FR-003 directly in Firestore)
  const handleUpdateProfile = async (displayName: string, bio: string, avatarUrl: string) => {
    if (!currentUser) return;
    setSyncing(true);
    try {
      await updateProfileDetails(currentUser.id, displayName, bio, avatarUrl);
      
      // Mutate local state for visual response
      setCurrentUser(prev => prev ? { ...prev, displayName, bio, avatarUrl } : null);
      
      await writeAuditLog(
        currentUser.id,
        displayName,
        currentUser.id,
        displayName,
        null,
        "更新個人名片",
        "exchange",
        0
      );
    } catch (err: any) {
      throw err;
    } finally {
      setSyncing(false);
    }
  };

  // Send Friend Request (Agreement flowchart required)
  const handleAddFriend = async (targetIdOrUsername: string) => {
    if (!currentUser) return;
    const target = allUsers.find(
      (u) => u.id === targetIdOrUsername || u.username === targetIdOrUsername
    );
    if (!target) {
      throw new Error("系統中查無此玩家 ID 密鑰或遊戲暱稱。");
    }
    if (target.id === currentUser.id) {
      throw new Error("無法向自己發送好友申請！");
    }
    
    // Check if they are already friends
    if (friends.some((f) => f.id === target.id)) {
      throw new Error("你們已經是好友囉！不需要再次申請！");
    }

    await sendFriendRequest(
      currentUser.id,
      currentUser.displayName,
      currentUser.avatarUrl,
      target.id,
      target.displayName,
      target.avatarUrl
    );
  };

  // Accept incoming friend request
  const handleAcceptFriendRequest = async (request: FriendRequest) => {
    try {
      setSyncing(true);
      await acceptFriendRequest(request);
      triggerAlert(`🎉 您已接受了「${request.senderName}」的好友邀請！現在可以看她的收藏、送她卡盤或交換囉！`, "加為好友成功");
    } catch (err: any) {
      triggerAlert("接受好友邀請失敗：" + err.message);
    } finally {
      setSyncing(false);
    }
  };

  // Decline incoming friend request
  const handleDeclineFriendRequest = async (requestId: string, senderId: string) => {
    try {
      setSyncing(true);
      const sender = allUsers.find(u => u.id === senderId);
      await declineFriendRequest(requestId, currentUser!.id, currentUser!.displayName, senderId);
      triggerAlert(`已委婉拒絕了「${sender?.displayName || '對方'}」的好友申請。`);
    } catch (err: any) {
      triggerAlert("拒絕好友邀請失敗：" + err.message);
    } finally {
      setSyncing(false);
    }
  };

  // Gift card to a friend (Requirements #3 and #4)
  const handleGiftCard = async (friendId: string, cardId: string) => {
    if (!currentUser) return;
    const friend = allUsers.find(u => u.id === friendId);
    const card = cards.find(c => c.id === cardId);
    if (!friend || !card) return;

    try {
      setSyncing(true);
      await giftCardToFriend(
        currentUser.id,
        currentUser.displayName,
        friend.id,
        friend.displayName,
        card.id,
        card.name,
        card.imageUrl
      );
      triggerAlert(`🎁 成功向您的好友「${friend.displayName}」贈送了一張貴重卡牌「${card.imageUrl} ${card.name}」！`, "贈卡成功");
    } catch (err: any) {
      triggerAlert("贈送卡牌失敗：" + err.message);
    } finally {
      setSyncing(false);
    }
  };

  // Mutually remove friend (directly in Firestore)
  const handleRemoveFriend = async (friendId: string) => {
    if (!currentUser) return;
    const peer = allUsers.find(u => u.id === friendId);
    await removeFriendRelation(currentUser.id, friendId);

    await writeAuditLog(
      currentUser.id,
      currentUser.displayName,
      friendId,
      peer?.displayName || friendId,
      null,
      null,
      "friend_remove",
      0
    );
  };

  // Create Card exchange trade agreement
  const handleCreateTrade = async (receiverId: string, offeredCards: any[], requestedCards: any[]) => {
    if (!currentUser) return;
    const peer = allUsers.find(u => u.id === receiverId);
    if (!peer) throw new Error("交易對象不存在。");

    await createTradeExchange(
      currentUser.id,
      currentUser.displayName,
      receiverId,
      peer.displayName,
      offeredCards,
      requestedCards
    );

    // Save logs
    const itemOfferedStr = offeredCards.map((c) => `${c.name} x${c.quantity}`).join(", ") || "無";
    const itemReqStr = requestedCards.map((c) => `${c.name} x${c.quantity}`).join(", ") || "無";

    await writeAuditLog(
      currentUser.id,
      currentUser.displayName,
      receiverId,
      peer.displayName,
      null,
      `發起卡牌交換：送出 [${itemOfferedStr}] 立求索取 [${itemReqStr}]`,
      "exchange",
      0
    );
  };

  // Execute trade action (accept/cancel)
  const handleTradeAction = async (exchangeId: string, action: "accept" | "cancel") => {
    if (!currentUser) return;
    await processTradeAction(exchangeId, action, currentUser.id);

    const tradeDoc = exchanges.find(e => e.id === exchangeId);
    if (tradeDoc) {
      await writeAuditLog(
        currentUser.id,
        currentUser.displayName,
        tradeDoc.senderId === currentUser.id ? tradeDoc.receiverId : tradeDoc.senderId,
        tradeDoc.senderId === currentUser.id ? tradeDoc.receiverName : tradeDoc.senderName,
        null,
        `交易交換${action === "accept" ? "完成" : "取消"}: (交換單: ${exchangeId})`,
        "exchange",
        0
      );
    }
  };

  // Reset database triggers
  const handleResetDatabase = async () => {
    if (!currentUser) return;
    setSyncing(true);
    try {
      await resetFirestoreDemoDatabase();
    } catch (err: any) {
      throw err;
    } finally {
      setSyncing(false);
    }
  };

  // Check role assigning
  const handleAssignRole = async (targetUserId: string, role: "admin" | "vice_admin" | "user") => {
    if (!currentUser) return;
    setSyncing(true);
    try {
      await assignUserRole(targetUserId, role);
      // Write log
      const peer = allUsers.find(u => u.id === targetUserId);
      await writeAuditLog(
        currentUser.id,
        currentUser.displayName,
        targetUserId,
        peer?.displayName || targetUserId,
        null,
        `更改成員權限身分為: ${role === 'vice_admin' ? '共同管理員' : role === 'admin' ? '管理員' : '一般使用者'}`,
        "exchange",
        0
      );
    } catch (err: any) {
      throw err;
    } finally {
      setSyncing(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F0F7FF] flex flex-col items-center justify-center text-[#023047] font-sans">
        <Loader2 className="w-12 h-12 text-[#219EBC] animate-spin mb-4" />
        <h3 className="font-extrabold text-base">正在驗證 天天玩樂園 Firebase 安全防護...</h3>
        <p className="text-xs text-[#023047]/65 mt-1 font-semibold">請稍等，系統正在讀取雲端安全規則與會話密鑰。</p>
      </div>
    );
  }

  // LOGIN LANDING PAGE (Google Account Authorization center)
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-[#F0F7FF] text-[#023047] font-sans flex items-center justify-center p-3 relative overflow-hidden">
        
        {/* Aesthetic background decorations */}
        <div className="absolute top-[-10%] left-[-10%] w-96 h-96 rounded-full bg-[#8ECAE6]/10 blur-3xl pointer-events-none" />
        <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 rounded-full bg-[#FFE8A3]/10 blur-3xl pointer-events-none" />

        <div className="w-full max-w-xl bg-white border-4 border-[#023047] rounded-[36px] p-6 sm:p-10 shadow-[8px_8px_0_0_#023047] relative z-10 space-y-6">
          
          <div className="text-center space-y-3">
            <div className="w-16 h-16 rounded-3xl bg-[#FFB703] border-4 border-[#023047] flex items-center justify-center font-black mx-auto shadow-[4px_4px_0_0_#023047] transform rotate-3">
              <span className="text-3xl">🎪</span>
            </div>
            
            <div className="space-y-1 pt-1">
              <h1 className="font-black text-[#023047] text-xl sm:text-2xl uppercase tracking-tight">
                天天玩樂園卡牌交換系統
              </h1>
              <p className="text-xs text-[#219EBC] font-black tracking-wider block uppercase">
                Play Together Card Catalog & Real-Time Trading Platform
              </p>
            </div>
          </div>

          <div className="bg-[#F0F7FF] border-2 border-[#023047] rounded-3xl p-4 text-xs font-bold text-[#023047] leading-relaxed space-y-2 shadow-inner">
            <p className="font-black text-[#FB8500] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              歡迎光臨！天天玩樂園玩家數據交換網絡
            </p>
            <p>
              這是一個協助天天玩樂園玩家進行協同交換卡牌的實時圖鑑平台。
              您可以自定義圖鑑並即時查看多位好友之在庫狀況，向其發起卡片 bilateral 對換合意。
            </p>
            <ul className="list-disc pl-5 space-y-1 mt-1 text-[11px] text-[#023047]/80">
              <li>以 <strong>Google 帳號</strong> 直接登入系統建立資料。</li>
              <li>預設管理權限：<strong className="text-[#023047] font-black underline">eggrollpyparty@gmail.com</strong> 為最高總副主管。</li>
              <li>一般登入成員均可向管理者申請『副管理員』權限以實行圖鑑修編。</li>
            </ul>
          </div>

          {errorString && (
            <div className="p-3 bg-orange-100 border-2 border-[#023047] text-[#023047] rounded-2xl text-[11px] font-bold leading-normal">
              ⚠️ {errorString}
            </div>
          )}

          {/* Login Actions Button Column */}
          <div className="space-y-3 pt-2">
            
            {/* Real Google Account Login Button */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              className="w-full py-4 px-6 bg-[#FB8500] hover:bg-[#FFB703] text-white hover:text-[#023047] border-4 border-[#023047] rounded-2xl font-black text-xs cursor-pointer transition-all flex items-center justify-center gap-3 shadow-[4px_4px_0_0_#023047] active:translate-y-0.5 active:shadow-none"
            >
              <span className="text-lg">🍭</span>
              使用 Google 帳號授權登入
            </button>

            {/* Simulated Accounts bypass option for Sandbox testing since Firebase setup is pending */}
            <div className="border-t-2 border-[#023047]/10 pt-4 text-center">
              <span className="text-[10px] text-[#023047]/50 block font-bold mb-2">✦ 無法使用 Google 登入或處於無網路沙盒？一鍵載入測試玩家：</span>
              <div className="grid grid-cols-2 gap-2 font-black">
                <button
                  type="button"
                  onClick={() => handleSwitchMockUser("sim-kade")}
                  className="py-2.5 px-3 bg-white hover:bg-[#FFE8A3] text-[#023047] border-2 border-[#023047] rounded-xl text-[10px] cursor-pointer transition-all shadow-[2px_2px_0_0_#023047]"
                >
                  🎭 扮演資深卡商 (Kade)
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchMockUser("sim-gamer")}
                  className="py-2.5 px-3 bg-white hover:bg-[#FFE8A3] text-[#023047] border-2 border-[#023047] rounded-xl text-[10px] cursor-pointer transition-all shadow-[2px_2px_0_0_#023047]"
                >
                  👾 扮演精明卡友 (Gamer)
                </button>
              </div>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={async () => {
                    setSyncing(true);
                    try {
                      await resetFirestoreDemoDatabase();
                      alert("Firestore 預設卡牌與測試帳戶數據已成功初載！您現在可以任意點擊測試玩家進行遊玩囉。");
                      window.location.reload();
                    } catch (err: any) {
                      alert("啟動 Demo 庫出錯！" + err.message);
                    } finally {
                      setSyncing(false);
                    }
                  }}
                  className="text-[10px] text-[#219EBC] underline hover:text-[#FB8500] font-black cursor-pointer"
                >
                  ⚡️ 首次使用？點此一鍵初始化 Cloud Firestore 預設數據
                </button>
              </div>
            </div>

          </div>

          <p className="text-[10px] text-center text-[#023047]/45 leading-normal font-black uppercase">
            Designed for traditional taiwanese gaming networks • Firebase secure shield v2
          </p>

        </div>
      </div>
    );
  }

  // MAIN SYSTEM BOARD LAYOUT (VIBRANT NEOPALETTE THEME PRESERVED)
  return (
    <div className="min-h-screen bg-[#F0F7FF] text-[#023047] font-sans flex flex-col relative">
      
      {/* ⚠️ HIGH VISIBILITY FIRESTORE OVERLOAD NOTICE BANNER */}
      {isQuotaExceeded && (
        <div className="bg-[#FB8500] text-white border-b-4 border-[#023047] py-3 px-5 text-xs sm:text-sm font-semibold flex items-center justify-between gap-4 animate-fadeIn shadow-md z-50">
          <div className="flex items-center gap-2.5">
            <span className="text-xl shrink-0">⚠️</span>
            <span>
              天天玩樂園互助會公告：目前雲端實時資料庫已達每日免費額度上限，已為您自動切換至<strong>「離線 / 額度超載沙盒高速模擬模式」</strong>。在此模式中您的所有贈卡、好友備註、指派、卡盤修改與交換提案皆能完美模擬並儲存於瀏覽器快取，不影響任何功能操作！🎁
            </span>
          </div>
          <button 
            type="button"
            onClick={() => setIsQuotaExceeded(false)}
            className="shrink-0 bg-white/20 hover:bg-white/30 text-white rounded-lg px-2.5 py-1 border border-white/20 hover:border-white/50 text-[10px] font-black tracking-wider cursor-pointer shadow-sm transition-all uppercase"
          >
            我知道了
          </button>
        </div>
      )}

      <div className="flex-1 flex flex-col lg:flex-row">
        
        {/* 1. LEFT SIDEBAR: LOGO, ACTIVE ACCOUNT METRICS AND LOGOUT ACTIONS */}
        <aside className="w-full lg:w-72 bg-white border-b-4 lg:border-r-4 border-[#023047] flex flex-col justify-between shrink-0 shadow-[4px_0_0_0_#023047]">
        
        <div>
          {/* App Brand Header */}
          <div className="p-6 border-b-4 border-[#023047] bg-[#219EBC] flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FFB703] border-2 border-[#023047] flex items-center justify-center font-black shadow-[2px_2px_0_0_#023047] transform hover:rotate-3 transition-transform">
              <span className="text-2xl">🎪</span>
            </div>
            <div>
              <h1 className="font-black text-white text-base tracking-tight uppercase">
                天天玩樂園
              </h1>
              <span className="text-[10px] text-[#8ECAE6] font-black tracking-wider block mt-0.5">
                卡牌圖鑑整合平台
              </span>
            </div>
          </div>

          {/* Active Accounts selector & Swapper (FR-004 Sandbox simulation tools preserved!) */}
          <div className="p-5 border-b-2 border-[#023047]/10 bg-amber-50/5 hover:bg-amber-50/15 transition-all">
            <div 
              onClick={() => setShowSandboxUsers(!showSandboxUsers)}
              className="flex items-center justify-between cursor-pointer select-none group"
              title={showSandboxUsers ? "點選收起測試選單" : "點選展開測試選單"}
            >
              <span className="text-xs font-black text-[#023047] block flex items-center gap-1.5">
                👥 扮演測試角色
                <span className="text-[9px] text-[#023047]/40 font-bold">
                  {showSandboxUsers ? " (點選收起)" : " (點選展開)"}
                </span>
              </span>
              <span className="text-[9px] px-2.5 py-0.5 rounded-full bg-[#8ECAE6] hover:bg-[#FB8500] hover:text-white text-[#023047] font-black border-2 border-[#023047] transition-all flex items-center gap-1 shadow-sm uppercase cursor-pointer">
                Sandbox {showSandboxUsers ? "▲" : "▼"}
              </span>
            </div>

            {showSandboxUsers && (
              <div className="space-y-2.5 mt-3 animate-fadeIn">
                {allUsers.map((u) => {
                  const isActive = u.id === currentUser?.id;
                  return (
                    <div
                      key={u.id}
                      className={`p-2.5 rounded-2xl border-2 transition-all flex items-center justify-between text-xs cursor-pointer ${
                        isActive 
                          ? "bg-[#FFE8A3] border-[#023047] shadow-[2px_2px_0_0_#023047] font-bold" 
                          : "bg-white border-[#023047]/30 hover:border-[#023047] hover:bg-[#F0F7FF] hover:translate-x-0.5"
                      }`}
                      onClick={() => handleSwitchMockUser(u.id)}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img src={u.avatarUrl} alt={u.displayName} className="w-8 h-8 rounded-full object-cover border-2 border-[#023047] shrink-0" />
                        <div className="min-w-0">
                          <span className={`font-black truncate block ${isActive ? "text-[#023047]" : "text-[#023047]/70"}`}>
                            {u.displayName}
                          </span>
                          <span className="text-[9px] text-[#023047]/50 block truncate">@{u.username}</span>
                        </div>
                      </div>

                      {isActive ? (
                        <span className="text-[8px] px-2 py-0.5 rounded-full font-black bg-[#FB8500] text-white shrink-0 border border-[#023047] shadow-sm">
                          當前登入
                        </span>
                      ) : (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSwitchMockUser(u.id);
                          }}
                          className="text-[9px] bg-[#8ECAE6] hover:bg-[#FFB703] text-[#023047] font-black border-2 border-[#023047] px-2 py-0.5 rounded-md transition-all cursor-pointer block shrink-0 active:translate-y-0.5"
                        >
                          扮演
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          
          {/* Quick status counters */}
          <div className="mx-5 p-4 bg-white rounded-3xl border-4 border-[#023047] shadow-[4px_4px_0_0_#219EBC] space-y-2">
            <h4 className="text-[11px] font-black text-[#023047] flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#219EBC]" />
              Firebase 雲端同步校檢
            </h4>
            <div className="text-[10px] text-[#023047]/80 space-y-1 font-bold">
              <p>📍 資料庫：Firestore（在線）</p>
              <p>👥 我的好友計：{friends.length} 組成員</p>
              <p>🗃️ 賽季總卡：{cards.length} 張圖鑑卡片</p>
              <p>🤝 進行中交換：{exchanges.filter(e => e.status === "pending").length} 組</p>
            </div>
          </div>

        </div>

        {/* Footer info at sidebar bottom */}
        <div className="p-5 border-t-4 border-[#023047] text-[10px] text-[#023047]/65 leading-normal space-y-2.5 bg-[#8ECAE6]/25 font-bold">
          <div className="flex items-center justify-between">
            <p className="font-black text-[#023047]">天天玩樂園卡牌交換系統</p>
            <span className="px-1.5 py-0.5 rounded-md bg-[#FB8500] text-white text-[8px] font-black uppercase">Firebase</span>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full py-1.5 px-3 bg-white hover:bg-orange-100 text-[#023047] border-2 border-[#023047] font-black rounded-lg text-[10px] flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <LogOut className="w-3 h-3 text-[#FB8500]" />
            登出卡牌互助會
          </button>
        </div>

      </aside>

      {/* 2. MAIN WINDOW: TAB NAVIGATION AND CENTRALIZED VIEW MODULE PANELS */}
      <main className="flex-1 p-4 lg:p-7 space-y-5 overflow-x-hidden">
        
        {/* Header toolbar stats bar */}
        <div className="bg-white border-4 border-[#023047] rounded-3xl p-5 shadow-[6px_6px_0_0_#023047] flex flex-col md:flex-row md:items-center justify-between gap-4">
          
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-2xl">🎪</span>
              <h2 className="text-lg font-black text-[#023047]">
                歡迎光臨！{currentUser?.displayName}
              </h2>
            </div>
            <p className="text-xs text-[#023047]/80 max-w-xl leading-normal font-semibold">
              目前登錄權限角色為 
              <strong className="font-black text-[#FB8500] mx-1 bg-[#FFE8A3] px-1.5 py-0.2 rounded-md border border-[#023047]">
                {currentUser?.role === 'admin' ? '👑 管理員 (Admin)' : currentUser?.role === 'vice_admin' ? '🎨 共同管理員 (Co-Admin)' : '👤 一般使用者 (User)'}
              </strong>
              ，綁定 Google 身分名稱為「{currentUser?.googleName}」。您可以在此即時查看實時卡冊、呼叫 Gemini 進行截圖辨識，並即時与好友實行對調同步！
            </p>
          </div>

          <div className="flex items-center gap-2.5 text-xs self-start md:self-center shrink-0">
            {/* Notification Center Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifTray(!showNotifTray)}
                className={`p-2 rounded-xl border-2 border-[#023047] flex items-center gap-1.5 font-black text-xs cursor-pointer transition-all ${
                  notifications.some((n) => !n.read)
                    ? "bg-[#FFE8A3] text-[#FB8500] border-[#FB8500] shadow-[2px_2px_0_0_#023047]"
                    : "bg-white text-[#023047] hover:bg-[#F0F7FF]"
                }`}
                title="通知中心"
              >
                {notifications.some((n) => !n.read) ? (
                  <BellRing className="w-4 h-4 text-[#FB8500] animate-bounce" />
                ) : (
                  <Bell className="w-4 h-4 text-[#023047]" />
                )}
                <span>通知 ({notifications.filter(n => !n.read).length})</span>
              </button>

              {showNotifTray && (
                <div className="absolute right-0 mt-2 w-72 bg-white border-4 border-[#023047] rounded-2xl shadow-[6px_6px_0_0_#023047] z-[999] overflow-hidden text-left animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="p-3 bg-[#FFE8A3]/30 border-b-2 border-[#023047] flex items-center justify-between">
                    <span className="font-black text-xs text-[#023047]">📬 玩家即時通知</span>
                    {currentUser && notifications.some(n => !n.read) && (
                      <button
                        onClick={async () => {
                          try {
                            await markAllNotificationsAsRead(currentUser.id, notifications);
                          } catch (err) {
                            console.error(err);
                          }
                        }}
                        className="text-[9px] font-black bg-white hover:bg-orange-100 px-1.5 py-0.5 border border-[#023047] rounded-md text-[#023047] cursor-pointer"
                      >
                        全部已讀
                      </button>
                    )}
                  </div>

                  <div className="max-h-60 overflow-y-auto max-w-full divide-y-2 divide-[#023047]/10">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-center text-[10px] text-[#023047]/50 font-bold">
                        目前沒有收到任何新通知。
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div 
                          key={n.id} 
                          className={`p-3 text-[10px] space-y-1 font-bold leading-normal transition-colors ${n.read ? 'bg-white opacity-80' : 'bg-[#F0F7FF]'}`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-extrabold text-[#023047] block">
                              {n.type === 'gift' ? '🎁 贈卡通知' : n.type === 'trade' ? '🤝 交易通知' : n.type === 'friend_request' ? '📬 好友申請' : '✨ 系統通知'}
                            </span>
                            <span className="text-[8px] text-[#023047]/50">
                              {new Date(n.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <p className="text-[#023047]/90 text-[10px] font-bold break-words">{n.message}</p>
                          {!n.read && (
                            <button
                              onClick={async () => {
                                try {
                                  await markNotificationAsRead(n.id);
                                } catch (err) {
                                  console.error(err);
                                }
                              }}
                              className="text-[8px] text-[#219EBC] hover:underline font-black cursor-pointer pt-0.5 block"
                            >
                              標示為已讀
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {syncing ? (
              <span className="flex items-center gap-2 text-[#023047] font-black bg-[#FFE8A3] px-3.5 py-2 border-2 border-[#023047] rounded-xl animate-pulse">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#FB8500]" />
                正在寫入 Firestore 中...
              </span>
            ) : (
              <span className="flex items-center gap-2 text-[#023047] font-black bg-emerald-50 px-3.5 py-2 border-2 border-[#023047] rounded-xl">
                <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                雲端實時同步中
              </span>
            )}
          </div>

        </div>

        {errorString && (
          <div className="p-4 bg-orange-100 border-4 border-[#023047] text-[#023047] rounded-2xl text-xs font-bold flex items-center justify-between shadow-[4px_4px_0_0_#FB8500]">
            <span>⚠️ {errorString}</span>
            <button onClick={() => window.location.reload()} className="underline font-black cursor-pointer hover:text-[#FB8500]">刷新頁面</button>
          </div>
        )}

        {/* Dynamic Nav pill buttons */}
        <div className="flex gap-2 p-1.5 border-4 border-[#023047] bg-white rounded-3xl overflow-x-auto pr-3 shadow-[4px_4px_0_0_#219EBC]">
          <button
            onClick={() => setActiveTab("cards")}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black whitespace-nowrap cursor-pointer transition-all flex items-center gap-1.5 border-2 ${
              activeTab === "cards" 
                ? "bg-[#FFB703] text-[#023047] border-[#023047] shadow-[2px_2px_0_0_#023047]" 
                : "border-transparent text-[#023047]/75 hover:bg-[#F0F7FF] hover:text-[#023047]"
            }`}
          >
            <BookOpen className="w-4 h-4 text-[#219EBC]" />
            卡牌圖鑑 (Catalog)
          </button>

          <button
            onClick={() => setActiveTab("exchange")}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black whitespace-nowrap cursor-pointer transition-all flex items-center gap-1.5 border-2 ${
              activeTab === "exchange" 
                ? "bg-[#FFB703] text-[#023047] border-[#023047] shadow-[2px_2px_0_0_#023047]" 
                : "border-transparent text-[#023047]/75 hover:bg-[#F0F7FF] hover:text-[#023047]"
            }`}
          >
            <ArrowLeftRight className="w-4 h-4 text-[#FB8500]" />
            協作與卡牌交換 ({exchanges.filter(e => e.status === "pending").length})
          </button>

          <button
            onClick={() => setActiveTab("ocr")}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black whitespace-nowrap cursor-pointer transition-all flex items-center gap-1.5 border-2 ${
              activeTab === "ocr" 
                ? "bg-[#FFB703] text-[#023047] border-[#023047] shadow-[2px_2px_0_0_#023047]" 
                : "border-transparent text-[#023047]/75 hover:bg-[#F0F7FF] hover:text-[#023047]"
            }`}
          >
            <Sparkles className="w-4 h-4 text-[#FB8500]" />
            智慧辨識 (AI OCR Scanner)
          </button>

          <button
            onClick={() => setActiveTab("friends")}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black whitespace-nowrap cursor-pointer transition-all flex items-center gap-1.5 border-2 ${
              activeTab === "friends" 
                ? "bg-[#FFB703] text-[#023047] border-[#023047] shadow-[2px_2px_0_0_#023047]" 
                : "border-transparent text-[#023047]/75 hover:bg-[#F0F7FF] hover:text-[#023047]"
            }`}
          >
            <UserPlus className="w-4 h-4 text-[#219EBC]" />
            好友聯絡薄 ({friends.length})
          </button>

          <button
            onClick={() => setActiveTab("logs")}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black whitespace-nowrap cursor-pointer transition-all flex items-center gap-1.5 border-2 ${
              activeTab === "logs" 
                ? "bg-[#FFB703] text-[#023047] border-[#023047] shadow-[2px_2px_0_0_#023047]" 
                : "border-transparent text-[#023047]/75 hover:bg-[#F0F7FF] hover:text-[#023047]"
            }`}
          >
            <ClipboardList className="w-4 h-4 text-[#219EBC]" />
            異動操作紀錄 (Audit Logs)
          </button>

          <button
            onClick={() => setActiveTab("settings")}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black whitespace-nowrap cursor-pointer transition-all flex items-center gap-1.5 border-2 ${
              activeTab === "settings" 
                ? "bg-[#FFB703] text-[#023047] border-[#023047] shadow-[2px_2px_0_0_#023047]" 
                : "border-transparent text-[#023047]/75 hover:bg-[#F0F7FF] hover:text-[#023047]"
            }`}
          >
            <Settings className="w-4 h-4 text-[#023047]" />
            個人與重設 (Settings)
          </button>
        </div>

        {/* 3. CONDITIONAL MODULE PLACEMENT */}
        <div className="space-y-4">
          
          {activeTab === "cards" && (
            <CardGrid
              cards={cards}
              inventories={inventories}
              friends={friends}
              currentUser={currentUser}
              onUpdateInventory={handleUpdateInventory}
              askConfirmation={askConfirmation}
            />
          )}

          {activeTab === "exchange" && (
            <ExchangeManager
              cards={cards}
              inventories={inventories}
              friends={friends}
              currentUser={currentUser}
              exchanges={exchanges}
              onRefresh={() => {}}
              onCreateTrade={handleCreateTrade}
              onTradeAction={handleTradeAction}
            />
          )}

          {activeTab === "ocr" && (
            <OcrUploader
              onSuccess={() => {
                setActiveTab("cards");
              }}
              cards={cards}
              currentUserId={currentUser.id}
              inventories={inventories}
              onUpdateInventory={handleUpdateInventory}
            />
          )}

          {activeTab === "friends" && (
            <FriendsList
              friends={friends}
              allUsers={allUsers}
              currentUser={currentUser}
              onRefresh={() => {}}
              onAddFriend={handleAddFriend}
              onRemoveFriend={handleRemoveFriend}
              askConfirmation={askConfirmation}
              friendRequests={friendRequests}
              onAcceptRequest={handleAcceptFriendRequest}
              onDeclineRequest={handleDeclineFriendRequest}
              inventories={inventories}
              cards={cards}
              onGiftCard={handleGiftCard}
            />
          )}

          {activeTab === "logs" && (
            <LogsViewer
              logs={logs}
            />
          )}

          {activeTab === "settings" && (
            <PersonalSettings
              currentUser={currentUser}
              allUsers={allUsers}
              friends={friends}
              onUpdateProfile={handleUpdateProfile}
              onResetDatabase={handleResetDatabase}
              onAssignRole={handleAssignRole}
              askConfirmation={askConfirmation}
            />
          )}

        </div>

      </main>

      {/* 4. CUSTOM CONFIRM DIALOG FOR SUPERIOR IFRAME COMPLIANCE */}
      {confirmModal && confirmModal.show && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[9999] p-4">
          <div className="bg-white border-4 border-[#023047] rounded-[32px] p-6 max-w-sm w-full space-y-4 shadow-[8px_8px_0_0_#023047] animate-in fade-in zoom-in-95 duration-100">
            <h3 className="text-base font-black text-[#023047] flex items-center gap-1.5">
              ⚠️ {confirmModal.title}
            </h3>
            <p className="text-xs font-bold text-[#023047]/85 leading-relaxed bg-[#F0F7FF] p-4 border-2 border-[#023047]/10 rounded-2xl">
              {confirmModal.message}
            </p>
            <div className="flex items-center justify-end gap-2 text-xs font-black pt-1">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="py-1.5 px-3.5 bg-gray-100 hover:bg-gray-200 border-2 border-[#023047] text-[#023047] rounded-xl cursor-pointer font-bold transition-all"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  confirmModal.onConfirm();
                  setConfirmModal(null);
                }}
                className="py-1.5 px-4 bg-[#FB8500] hover:bg-[#FFB703] border-2 border-[#023047] text-white hover:text-[#023047] rounded-xl shadow-[2px_2px_0_0_#023047] active:translate-y-0.5 active:shadow-none cursor-pointer transition-all"
              >
                確認執行
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. CUSTOM ALERT DIALOG FOR SUPERIOR IFRAME COMPLIANCE */}
      {alertModal && alertModal.show && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[9999] p-4">
          <div className="bg-white border-4 border-[#023047] rounded-[32px] p-6 max-w-sm w-full space-y-4 shadow-[8px_8px_0_0_#023047] animate-in fade-in zoom-in-95 duration-100">
            <h3 className="text-base font-black text-[#FB8500] flex items-center gap-1.5">
              ✨ {alertModal.title}
            </h3>
            <p className="text-xs font-bold text-[#023047]/85 leading-relaxed bg-[#F0F7FF] p-4 border-2 border-[#023047]/10 rounded-2xl">
              {alertModal.message}
            </p>
            <div className="flex items-center justify-end pt-1">
              <button
                type="button"
                onClick={() => setAlertModal(null)}
                className="py-1.5 px-5 bg-[#219EBC] hover:bg-[#8ECAE6] text-white hover:text-[#023047] border-2 border-[#023047] rounded-xl text-xs font-black shadow-[2px_2px_0_0_#023047] active:translate-y-0.5 active:shadow-none cursor-pointer transition-all"
              >
                我知道了
              </button>
            </div>
          </div>
        </div>
      )}

      </div>
    </div>
  );
}
