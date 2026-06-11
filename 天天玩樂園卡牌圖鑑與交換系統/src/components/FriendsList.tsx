import React, { useState } from "react";
import { 
  UserPlus, 
  Trash2, 
  Search, 
  Sparkles, 
  Loader2, 
  Info, 
  Gift, 
  UserCheck, 
  UserX, 
  X, 
  BookOpen, 
  Heart,
  Eye,
  CheckCircle,
  HelpCircle,
  Settings
} from "lucide-react";
import { User, FriendRequest, Card, InventoryItem } from "../types";
import { assignUserRole, writeAuditLog } from "../lib/firebaseService";

interface FriendsListProps {
  friends: User[];
  allUsers: User[];
  currentUser: User;
  onRefresh: () => void;
  onAddFriend: (targetIdOrUsername: string) => Promise<void>;
  onRemoveFriend: (friendId: string) => Promise<void>;
  askConfirmation?: (title: string, message: string, onConfirm: () => void) => void;
  
  // New Flow Props
  friendRequests: FriendRequest[];
  onAcceptRequest: (request: FriendRequest) => Promise<void>;
  onDeclineRequest: (requestId: string, senderId: string) => Promise<void>;
  inventories: { [userId: string]: { [cardId: string]: InventoryItem } };
  cards: Card[];
  onGiftCard: (friendId: string, cardId: string) => Promise<void>;
}

export default function FriendsList({
  friends,
  allUsers,
  currentUser,
  onRefresh,
  onAddFriend,
  onRemoveFriend,
  askConfirmation,
  friendRequests,
  onAcceptRequest,
  onDeclineRequest,
  inventories,
  cards,
  onGiftCard
}: FriendsListProps) {
  const [searchFriendTerm, setSearchFriendTerm] = useState("");
  const [addIdInput, setAddIdInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [reqLoadingMap, setReqLoadingMap] = useState<{ [reqId: string]: boolean }>({});
  const [errorString, setErrorString] = useState<string | null>(null);
  const [successString, setSuccessString] = useState<string | null>(null);

  // Friend collection viewing state
  const [selectedFriend, setSelectedFriend] = useState<User | null>(null);
  const [collectionSeasonFilter, setCollectionSeasonFilter] = useState<string>("All");
  const [collectionCategoryFilter, setCollectionCategoryFilter] = useState<string>("All");
  const [collectionSearchTerm, setCollectionSearchTerm] = useState<string>("");

  // Friend setting/config modal state
  const [selectedSettingsFriend, setSelectedSettingsFriend] = useState<User | null>(null);
  const [friendAlias, setFriendAlias] = useState("");
  const [friendIsPinned, setFriendIsPinned] = useState(false);
  const [friendRole, setFriendRole] = useState<"admin" | "vice_admin" | "user">("user");
  const [settingsSaving, setSettingsSaving] = useState(false);

  const openSettingsModal = (friend: User) => {
    setSelectedSettingsFriend(friend);
    const aliasKey = `friend_alias_${currentUser.id}_${friend.id}`;
    const pinKey = `friend_pin_${currentUser.id}_${friend.id}`;
    setFriendAlias(localStorage.getItem(aliasKey) || "");
    setFriendIsPinned(localStorage.getItem(pinKey) === "true");
    setFriendRole(friend.role || "user");
  };

  const handleSaveFriendSettings = async () => {
    if (!selectedSettingsFriend) return;
    setSettingsSaving(true);
    try {
      const friendId = selectedSettingsFriend.id;
      
      // 1. Save alias in LocalStorage
      const aliasKey = `friend_alias_${currentUser.id}_${friendId}`;
      if (friendAlias.trim()) {
        localStorage.setItem(aliasKey, friendAlias.trim());
      } else {
        localStorage.removeItem(aliasKey);
      }

      // 2. Save pin status in LocalStorage
      const pinKey = `friend_pin_${currentUser.id}_${friendId}`;
      if (friendIsPinned) {
        localStorage.setItem(pinKey, "true");
      } else {
        localStorage.removeItem(pinKey);
      }

      // 3. Save role if currentUser is Admin
      const isSAdmin = currentUser.role === "admin" || currentUser.id === "admin" || currentUser.email === "eggrollpyparty@gmail.com";
      if (isSAdmin && friendRole !== selectedSettingsFriend.role) {
        await assignUserRole(friendId, friendRole);
        // Write audit log
        await writeAuditLog(
          currentUser.id,
          currentUser.displayName,
          friendId,
          selectedSettingsFriend.displayName,
          null,
          `從好友名單快速更改成員權限身分：${
            friendRole === "vice_admin" ? "共同管理員" : friendRole === "admin" ? "管理員" : "一般使用者"
          }`,
          "exchange",
          0
        );
      }

      setSuccessString(`✨ 好友「${selectedSettingsFriend.displayName}」特殊設定更新成功！`);
      setSelectedSettingsFriend(null);
      onRefresh(); // Trigger refresh to load updated profile from App.tsx
    } catch (err: any) {
      setErrorString(err.message || "更新好友設定失敗。");
    } finally {
      setSettingsSaving(false);
    }
  };

  // Filter and sort current friends list
  const filteredFriends = friends.filter((f) =>
    f.displayName.toLowerCase().includes(searchFriendTerm.toLowerCase()) ||
    f.id.toLowerCase().includes(searchFriendTerm.toLowerCase())
  ).sort((a, b) => {
    const pinKeyA = `friend_pin_${currentUser.id}_${a.id}`;
    const pinKeyB = `friend_pin_${currentUser.id}_${b.id}`;
    const isPinnedA = localStorage.getItem(pinKeyA) === "true";
    const isPinnedB = localStorage.getItem(pinKeyB) === "true";
    
    if (isPinnedA && !isPinnedB) return -1;
    if (!isPinnedA && isPinnedB) return 1;
    return a.displayName.localeCompare(b.displayName);
  });

  // Identify pending friend requests where receiver is currentUser
  const incomingPendingRequests = friendRequests.filter(
    (req) => req.receiverId === currentUser.id && req.status === "pending"
  );

  // Identify friend invitations sent by me that are still pending
  const outgoingPendingRequests = friendRequests.filter(
    (req) => req.senderId === currentUser.id && req.status === "pending"
  );

  // Identify eligible users that could be added/requested (not current user, not already friends)
  const friendIds = friends.map((f) => f.id);
  const potentialNeighbors = allUsers.filter(
    (u) => u.id !== currentUser.id && !friendIds.includes(u.id)
  );

  const handleAddFriend = async (targetIdOrUsername: string) => {
    if (!targetIdOrUsername.trim()) return;
    setLoading(true);
    setErrorString(null);
    setSuccessString(null);

    try {
      await onAddFriend(targetIdOrUsername);
      const targetUser = allUsers.find(
        (u) => u.id === targetIdOrUsername || u.username === targetIdOrUsername
      );
      setSuccessString(`✨ 已向 [${targetUser?.displayName || targetIdOrUsername}] 送出好友申請！請等待對方確認同意。`);
      setAddIdInput("");
    } catch (err: any) {
      setErrorString(err.message || "發送好友申請失敗。");
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptInvite = async (req: FriendRequest) => {
    setReqLoadingMap(prev => ({ ...prev, [req.id]: true }));
    try {
      await onAcceptRequest(req);
      setSuccessString(`🎉 成功接受了「${req.senderName}」的好友申請！`);
    } catch (err: any) {
      setErrorString(err.message || "接受邀請異常。");
    } finally {
      setReqLoadingMap(prev => ({ ...prev, [req.id]: false }));
    }
  };

  const handleDeclineInvite = async (req: FriendRequest) => {
    setReqLoadingMap(prev => ({ ...prev, [req.id]: true }));
    try {
      await onDeclineRequest(req.id, req.senderId);
      setSuccessString(`已婉拒了「${req.senderName}」的好友邀請。`);
    } catch (err: any) {
      setErrorString(err.message || "拒絕邀請異常。");
    } finally {
      setReqLoadingMap(prev => ({ ...prev, [req.id]: false }));
    }
  };

  const handleRemoveFriend = async (friendId: string) => {
    const runRemove = async () => {
      setLoading(true);
      setErrorString(null);
      setSuccessString(null);

      try {
        await onRemoveFriend(friendId);
        setSuccessString("已成功移除該好友關係。");
        if (selectedFriend?.id === friendId) {
          setSelectedFriend(null);
        }
      } catch (err: any) {
        setErrorString(err.message);
      } finally {
        setLoading(false);
      }
    };

    const confirmMsg = "確定要將此玩家從好友名單中移除嗎？這將解除雙方的協同庫存更正與相卡對調授權。";

    if (askConfirmation) {
      askConfirmation("移除好友確認", confirmMsg, runRemove);
    } else {
      if (confirm(confirmMsg)) {
        await runRemove();
      }
    }
  };

  // Gift Card flow wrapper with security check
  const handleGiftCardClick = (card: Card) => {
    if (!selectedFriend) return;
    
    const myInv = inventories[currentUser.id] || {};
    const myQty = myInv[card.id]?.quantity || 0;

    if (myQty < 1) {
      setErrorString(`贈卡失敗：您的卡冊中沒有多餘的「${card.name}» 庫存！`);
      return;
    }

    const confirmMsg = `確定要將 1 張您的貴重卡牌「${card.imageUrl} ${card.name}」直接贈送給好友「${selectedFriend.displayName}」嗎？贈送後您的庫存將扣減 1 張。`;

    const giftAction = async () => {
      setErrorString(null);
      setSuccessString(null);
      try {
        await onGiftCard(selectedFriend.id, card.id);
        setSuccessString(`🎁 成功向「${selectedFriend.displayName}」贈送卡牌「${card.name}」！`);
      } catch (err: any) {
        setErrorString(err.message || "贈卡失敗");
      }
    };

    if (askConfirmation) {
      askConfirmation("餽贈卡牌確認", confirmMsg, giftAction);
    } else {
      if (confirm(confirmMsg)) {
        giftAction();
      }
    }
  };

  // Extract unique season and category choices for filtering friends inventory in viewer mode
  const uniqueSeasons = Array.from(new Set(cards.map((c) => c.season)));
  const uniqueCategories = Array.from(new Set(cards.map((c) => c.category)));

  // Friend inventory calculation
  const friendInventory = selectedFriend ? (inventories[selectedFriend.id] || {}) : {};
  const myInventory = inventories[currentUser.id] || {};

  const filteredCollectionCards = cards.filter((c) => {
    const matchesSeason = collectionSeasonFilter === "All" || c.season === collectionSeasonFilter;
    const matchesCategory = collectionCategoryFilter === "All" || c.category === collectionCategoryFilter;
    const matchesSearch = c.name.toLowerCase().includes(collectionSearchTerm.toLowerCase());
    return matchesSeason && matchesCategory && matchesSearch;
  });

  return (
    <div id="friends-list-wrapper" className="bg-white border-4 border-[#023047] rounded-3xl p-5 shadow-[4px_4px_0_0_#023047] space-y-4 relative">
      
      {/* Header sections */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b-2 border-[#023047]/10 gap-3">
        <div>
          <h3 className="font-black text-[#023047] text-base flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-[#FB8500]" />
            天天好友聯絡簿 ({friends.length} / 50)
          </h3>
          <p className="text-xs text-[#023047]/70 mt-0.5 font-bold">
            管理您的可信玩伴關係。您必須送出好友申請，在對方同意或您批閱對方的申請通過後，雙方才得以在天天好友聯絡簿互查實時收藏並贈卡！
          </p>
        </div>
      </div>

      {errorString && (
        <div className="p-3 text-xs bg-red-50 border-2 border-red-500 text-red-700 rounded-xl font-bold flex justify-between items-center">
          <span>⚠️ {errorString}</span>
          <button onClick={() => setErrorString(null)} className="text-red-500 font-extrabold text-xs ml-2 hover:underline">關閉</button>
        </div>
      )}

      {successString && (
        <div className="p-3 text-xs bg-emerald-50 border-2 border-emerald-500 text-emerald-800 rounded-xl font-bold flex justify-between items-center">
          <span>✨ {successString}</span>
          <button onClick={() => setSuccessString(null)} className="text-emerald-500 font-extrabold text-xs ml-2 hover:underline">關閉</button>
        </div>
      )}

      {/* 📬 RECEIVED PENDING INVITATIONS LIST (Requirement #2) */}
      {incomingPendingRequests.length > 0 && (
        <div className="p-4 bg-[#FFE8A3]/30 border-4 border-[#FFB703] rounded-2xl space-y-3 shadow-md animate-pulse-subtle">
          <h4 className="text-xs font-black text-[#023047] flex items-center gap-1.5">
            <span className="text-sm">📬</span>
            待處理的好友申請 ({incomingPendingRequests.length}) 是新朋友！
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {incomingPendingRequests.map((req) => (
              <div 
                key={req.id} 
                className="p-3 bg-white border-2 border-[#023047] rounded-xl flex items-center justify-between gap-2.5 shadow-sm font-bold text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <img 
                    src={req.senderAvatar} 
                    alt={req.senderName} 
                    className="w-8 h-8 rounded-full border-2 border-[#023047] object-cover shrink-0" 
                  />
                  <div className="min-w-0">
                    <span className="font-extrabold text-[#023047] block truncate">{req.senderName}</span>
                    <span className="text-[9px] text-[#023047]/50 block">申請時間：{new Date(req.timestamp).toLocaleDateString()}</span>
                  </div>
                </div>

                <div className="flex gap-1.5 shrink-0">
                  <button
                    onClick={() => handleAcceptInvite(req)}
                    disabled={reqLoadingMap[req.id]}
                    className="p-1 px-2.5 bg-emerald-500 hover:bg-emerald-600 border border-[#023047] text-white flex items-center gap-1 text-[10px] rounded-lg cursor-pointer font-black transition-colors"
                  >
                    <UserCheck className="w-3 h-3" />
                    同意
                  </button>
                  <button
                    onClick={() => handleDeclineInvite(req)}
                    disabled={reqLoadingMap[req.id]}
                    className="p-1 px-2.5 bg-red-100 hover:bg-red-200 border border-[#023047] text-red-600 flex items-center gap-1 text-[10px] rounded-lg cursor-pointer font-black transition-colors"
                  >
                    <UserX className="w-3 h-3" />
                    謝絕
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add new friend input bar (FR-004) */}
      <div className="bg-[#F0F7FF] border-2 border-[#023047] rounded-2xl p-4 space-y-3 shadow-[2px_2px_0_0_#023047]">
        <label className="text-xs font-black text-[#023047] block">✙ 輸入好友 ID / 遊戲暱稱，發起聯絡新增：</label>
        <div className="flex gap-2 font-bold">
          <input
            type="text"
            value={addIdInput}
            onChange={(e) => setAddIdInput(e.target.value)}
            placeholder="例如: eggroll or gamer123..."
            className="flex-1 p-2 border-2 border-[#023047] rounded-xl text-xs text-[#023047] bg-white font-bold"
          />
          <button
            type="button"
            onClick={() => handleAddFriend(addIdInput)}
            disabled={loading}
            className="py-1.5 px-4 bg-[#FB8500] hover:bg-[#FFB703] text-white hover:text-[#023047] border-2 border-[#023047] font-black rounded-xl text-xs cursor-pointer transition-all flex items-center gap-1 shrink-0 shadow-[2px_2px_0_0_#023047]"
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            送出好友申請
          </button>
        </div>
        {outgoingPendingRequests.length > 0 && (
          <p className="text-[10px] text-[#219EBC] font-bold">
            提示：您目前有 <b>{outgoingPendingRequests.length}</b> 個送出的好友申請正在等待對方點擊同意中。
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
        
        {/* Active friends list (FR-006) - CLICK TO VIEW COLLECTION INTEGRATION */}
        <div className="lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black text-[#023047]">我的好友名單成員 (點擊可查看其圖鑑收藏並贈送缺牌)</h4>
            <div className="relative max-w-xs font-bold">
              <Search className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-[#023047]/60" />
              <input
                type="text"
                value={searchFriendTerm}
                onChange={(e) => setSearchFriendTerm(e.target.value)}
                placeholder="過濾好友名稱..."
                className="pl-8 pr-3 py-1.5 border-2 border-[#023047] rounded-xl text-[10px] w-40 text-[#023047] bg-white font-black placeholder-[#023047]/40"
              />
            </div>
          </div>

          {filteredFriends.length === 0 ? (
            <div className="py-12 p-6 text-center border-4 border-dashed border-[#023047]/20 rounded-3xl text-[#023047]/50 text-xs font-bold">
              目前名單中沒有找到任何符合的朋友。可以從右側推薦列表中直接送出申請。
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filteredFriends.map((f) => (
                <div 
                  key={f.id} 
                  onClick={() => setSelectedFriend(f)}
                  className="p-3 border-2 border-[#023047] bg-white hover:bg-emerald-50/50 hover:border-[#FB8500] rounded-2xl flex items-start gap-3 transition-all justify-between text-xs font-bold shadow-[2px_2px_0_0_#023047] cursor-pointer hover:shadow-[4px_4px_0_0_#FB8500] group"
                >
                  <div className="flex gap-2.5 min-w-0">
                    <img src={f.avatarUrl} alt={f.displayName} className="w-10 h-10 rounded-full object-cover border-2 border-[#023047] shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 pb-0.5 flex-wrap">
                        {localStorage.getItem(`friend_pin_${currentUser.id}_${f.id}`) === "true" && (
                          <span className="text-amber-500 text-[13px]" title="最愛與置頂好友">★</span>
                        )}
                        <span className="font-black text-[#023047] truncate block group-hover:text-[#FB8500] transition-colors">
                          {localStorage.getItem(`friend_alias_${currentUser.id}_${f.id}`) 
                            ? `${localStorage.getItem(`friend_alias_${currentUser.id}_${f.id}`)} (${f.displayName})`
                            : f.displayName
                          }
                        </span>
                        {f.role === "vice_admin" && (
                          <span className="text-[8px] bg-[#FFE8A3] text-[#023047] px-1 rounded font-extrabold border border-[#023047]/15 shrink-0">
                            🎨 共同管理員
                          </span>
                        )}
                        {f.role === "admin" && (
                          <span className="text-[8px] bg-red-100 text-red-700 px-1 rounded font-extrabold border border-red-200 shrink-0">
                            👑 主要管理員
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-[#219EBC] font-black block">ID: @{f.username}</span>
                      <p className="text-[10px] text-[#023047]/70 truncate mt-1">{f.bio || "這玩伴很神秘，還沒填寫自傳喔..."}</p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 items-end pt-1 shrink-0">
                    <span className="text-[9px] bg-white group-hover:bg-[#FFB703] text-[#023047] border border-[#023047] font-black rounded-md px-1.5 py-0.5 flex items-center gap-1 transition-all">
                      <Eye className="w-3 h-3 text-[#219EBC]" />
                      看收藏 / 贈卡
                    </span>
                    <div className="flex gap-1.5 items-center mt-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openSettingsModal(f);
                        }}
                        className="p-1 text-[#219EBC] hover:text-white bg-white hover:bg-[#219EBC] border border-[#023047] rounded-lg transition-colors cursor-pointer"
                        title="好友額外設定與備註權限"
                      >
                        <Settings className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveFriend(f.id);
                        }}
                        className="p-1 text-red-500 hover:text-white bg-white hover:bg-red-500 border border-[#023047] rounded-lg transition-colors cursor-pointer"
                        title="移除好友關係"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right side: Recommendation & Simulating users */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-[#FFE8A3]/10 rounded-3xl p-4 border-2 border-[#023047] space-y-3 shadow-[2px_2px_0_0_#023047]">
            <h4 className="text-xs font-black text-[#023047] flex items-center gap-1">
              <Sparkles className="w-4 h-4 text-[#FB8500]" />
              推薦可能認識的卡主
            </h4>
            
            {potentialNeighbors.length === 0 ? (
              <p className="text-[10px] text-[#023047]/50 py-3 text-center font-bold">
                太棒了！您已經和所有的玩家建立了聯絡關係或正在等待審核。
              </p>
            ) : (
              <div className="space-y-2.5">
                {potentialNeighbors.map((pn) => {
                  const hasSent = friendRequests.some(r => r.senderId === currentUser.id && r.receiverId === pn.id && r.status === "pending");
                  return (
                    <div key={pn.id} className="p-2 border-2 border-[#023047] bg-white hover:bg-[#F0F7FF] rounded-2xl flex items-center justify-between text-xs transition-all font-black shadow-[2px_2px_0_0_#023047]">
                      <div className="flex items-center gap-2 min-w-0">
                        <img src={pn.avatarUrl} alt={pn.displayName} className="w-7 h-7 rounded-full object-cover shrink-0 border border-[#023047]" />
                        <div className="min-w-0">
                          <span className="font-black text-[#023047] truncate block text-[11px]">{pn.displayName}</span>
                          <span className="text-[9px] text-[#219EBC] block font-bold">ID: @{pn.username}</span>
                        </div>
                      </div>
                      
                      {hasSent ? (
                        <span className="text-[8px] bg-[#FFE8A3] text-[#FB8500] border border-[#023047] px-2 py-1 rounded-xl">
                          審查中
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleAddFriend(pn.id)}
                          className="text-[10px] bg-[#FFB703] hover:bg-[#FB8500] text-[#023047] hover:text-white px-2 py-1 rounded-xl transition-all font-black border-2 border-[#023047] cursor-pointer shadow-sm"
                        >
                          申請
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="p-3 bg-[#FFE8A3]/20 rounded-2xl border-2 border-[#023047] flex gap-2 items-start text-[10px] text-[#023047] leading-relaxed shadow-sm">
            <Info className="w-3.5 h-3.5 text-[#FB8500] shrink-0 mt-0.5" />
            <p className="font-bold">
              提示：經對等玩家點擊『同意』後即締結好友，此時可點選它的卡片卡盤進行<b>收藏狀況參閱</b>，若他有缺損卡而您有多出的卡庫時，可以<b>直接贈與他</b>！
            </p>
          </div>
        </div>

      </div>

      {/* 🎪 HIGH-END sticker album detail MODAL (For friend's collection viewing + Direct Gifting) */}
      {selectedFriend && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-[9999] p-4 text-xs font-bold leading-normal">
          <div className="bg-white border-8 border-[#023047] w-full max-w-4xl rounded-[36px] p-6 shadow-[10px_10px_0_0_#023047] flex flex-col max-h-[85vh] overflow-hidden relative">
            
            <button 
              onClick={() => setSelectedFriend(null)}
              className="absolute right-4 top-4 w-9 h-9 border-2 border-[#023047] rounded-full bg-white flex items-center justify-center hover:bg-orange-100 text-[#023047] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="space-y-1 pb-4 border-b-4 border-[#023047] pr-10">
              <div className="flex items-center gap-3">
                <img 
                  src={selectedFriend.avatarUrl} 
                  alt={selectedFriend.displayName} 
                  className="w-12 h-12 rounded-full border-4 border-[#023047] object-cover" 
                />
                <div>
                  <h3 className="text-base font-black text-[#023047] flex items-center gap-1.5">
                    📖 參閱的好友：{selectedFriend.displayName} 的卡冊狀況
                  </h3>
                  <p className="text-[10px] text-[#219EBC] font-black">
                    @{selectedFriend.username} • 天天卡盤共有 {Object.values(friendInventory).filter(item => item.quantity > 0).length} 種卡牌已集齊
                  </p>
                </div>
              </div>
            </div>

            {/* Filter toolbar inside modal */}
            <div className="py-3.5 overflow-x-auto flex gap-3 items-center border-b-2 border-[#023047]/10 shrink-0 select-none pb-4">
              <div className="flex gap-2 items-center flex-nowrap font-bold text-[10px] shrink-0">
                <span className="text-[#023047] font-black">🎞️ 賽季選析:</span>
                <select
                  value={collectionSeasonFilter}
                  onChange={(e) => setCollectionSeasonFilter(e.target.value)}
                  className="p-1 bg-white border-2 border-[#023047] rounded-lg text-[10px] text-[#023047] font-semibold"
                >
                  <option value="All">全部賽季</option>
                  {uniqueSeasons.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div className="flex gap-2 items-center flex-nowrap font-bold text-[10px] shrink-0">
                <span className="text-[#023047] font-black">🧩 朝代主題:</span>
                <select
                  value={collectionCategoryFilter}
                  onChange={(e) => setCollectionCategoryFilter(e.target.value)}
                  className="p-1 bg-white border-2 border-[#023047] rounded-lg text-[10px] text-[#023047] font-semibold"
                >
                  <option value="All">全部主題</option>
                  {uniqueCategories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div className="relative font-bold mt-1 max-w-xs flex-1 shrink-0">
                <Search className="absolute left-2.5 top-2 w-3 h-3 text-[#023047]/60" />
                <input
                  type="text"
                  value={collectionSearchTerm}
                  onChange={(e) => setCollectionSearchTerm(e.target.value)}
                  placeholder="搜尋卡牌關鍵字..."
                  className="pl-7 pr-3 py-1 border-2 border-[#023047] rounded-xl text-[10px] w-full text-[#023047] bg-white font-black"
                />
              </div>
            </div>

            {/* Content scrolling cards region */}
            <div className="flex-1 overflow-y-auto py-4 pr-1 min-h-0">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {filteredCollectionCards.map((c) => {
                  const friendItem = friendInventory[c.id];
                  const friendQty = friendItem?.quantity || 0;
                  const friendWants = friendItem?.wanted || false;

                  const myItem = myInventory[c.id];
                  const myQty = myItem?.quantity || 0;

                  const isMissing = friendQty === 0; // "缺少的卡牌" definition (Requirement #3)
                  const canGift = myQty >= 1; // Can gift only if we possess extra copies!

                  return (
                    <div 
                      key={c.id} 
                      className={`p-3.5 border-2 border-[#023047] rounded-2xl flex flex-col justify-between gap-2 shadow-[2px_2px_0_0_#023047] ${
                        isMissing ? "bg-red-50/20 border-red-500/60" : "bg-white"
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex justify-between items-start gap-1">
                          <span className="text-2xl shrink-0">{c.imageUrl}</span>
                          <div className="text-[8px] bg-[#FFE8A3] border border-[#023047] px-1.5 rounded-md text-slate-800 font-extrabold truncate">
                            {c.category}
                          </div>
                        </div>

                        <div>
                          <h4 className="font-black text-[#023047] text-[11px] truncate">{c.name}</h4>
                          <div className="flex text-amber-500 mt-0.5">
                            {Array.from({ length: c.rarity }).map((_, i) => (
                              <span key={i}>★</span>
                            ))}
                          </div>
                        </div>

                        {/* Inventory states display */}
                        <div className="space-y-1 text-[9px] pt-1">
                          <div className="flex items-center justify-between">
                            <span className="text-[#023047]/60 font-bold">好友數量:</span>
                            {isMissing ? (
                              <span className="px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 font-extrabold border border-rose-300">
                                {friendWants ? "🔴 缺少 & 想要" : "❌ 缺少"} (0)
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 font-extrabold border border-emerald-300">
                                擁 {friendQty} 張
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-between bg-zinc-50 border border-dashed border-[#023047]/10 p-1 rounded-md text-[8px]">
                            <span className="text-zinc-500">我的庫存:</span>
                            <span className={myQty >= 1 ? "text-emerald-700 font-black" : "text-zinc-500 font-black"}>
                              {myQty} 張
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Gifting direct action element */}
                      <div className="pt-2">
                        {isMissing ? (
                          canGift ? (
                            <button
                              type="button"
                              onClick={() => handleGiftCardClick(c)}
                              className="w-full py-1.5 bg-[#FB8500] hover:bg-[#FFB703] border-2 border-[#023047] text-white hover:text-[#023047] text-[10px] font-black rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 animate-pulse-subtle shadow-sm"
                            >
                              <Gift className="w-3.5 h-3.5" />
                              立刻贈予此卡
                            </button>
                          ) : (
                            <div className="w-full py-1 bg-zinc-100 border text-zinc-400 text-[8px] font-bold rounded-lg text-center" title="您沒有多餘的庫存來進行贈予。">
                              補足庫存後方可贈與
                            </div>
                          )
                        ) : (
                          // friend has it
                          canGift ? (
                            <button
                              type="button"
                              onClick={() => handleGiftCardClick(c)}
                              className="w-full py-1 bg-white hover:bg-emerald-50 border border-[#023047] text-[#023047] text-[10px] font-medium rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1"
                            >
                              <Gift className="w-3 h-3 text-[#219EBC]" />
                              加送一張給他
                            </button>
                          ) : (
                            <div className="w-full py-1 bg-zinc-50 border text-zinc-400 text-[8px] rounded-lg text-center font-semibold">
                              他已擁有且您無餘量
                            </div>
                          )
                        )}
                      </div>

                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t-2 border-[#023047]/10 flex items-center justify-between shrink-0 text-[10px] text-[#023047]/65">
              <span>點擊空白外或點擊右上角關閉對話。</span>
              <button 
                onClick={() => setSelectedFriend(null)}
                className="py-1 px-4 bg-[#023047] text-white rounded-lg hover:bg-slate-800 font-black"
              >
                結束參閱
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ⚙️ Friend customized settings & permissions MODAL */}
      {selectedSettingsFriend && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-[9999] p-4 text-xs font-bold leading-normal">
          <div className="bg-white border-8 border-[#023047] w-full max-w-sm rounded-[32px] p-6 shadow-[10px_10px_0_0_#023047] flex flex-col relative space-y-4">
            
            <button 
              onClick={() => setSelectedSettingsFriend(null)}
              className="absolute right-4 top-4 w-9 h-9 border-2 border-[#023047] rounded-full bg-white flex items-center justify-center hover:bg-orange-100 text-[#023047] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="pb-3 border-b-4 border-[#023047] pr-10">
              <div className="flex items-center gap-3">
                <img 
                  src={selectedSettingsFriend.avatarUrl} 
                  alt={selectedSettingsFriend.displayName} 
                  className="w-12 h-12 rounded-full border-4 border-[#023047] object-cover shrink-0" 
                />
                <div>
                  <h3 className="text-sm font-black text-[#023047] flex items-center gap-1">
                    ⚙️ 好友行為與特權設定
                  </h3>
                  <p className="text-[10px] text-[#219EBC] font-black">
                    @{selectedSettingsFriend.username} • 專屬輔助設定
                  </p>
                </div>
              </div>
            </div>

            {/* Input alias */}
            <div className="space-y-1">
              <label className="text-[11px] font-black text-[#023047]">✏️ 好友專屬備註 (別名 / 暱稱)：</label>
              <input
                type="text"
                value={friendAlias}
                onChange={(e) => setFriendAlias(e.target.value)}
                placeholder="例如：貼心交換搭檔、小號、班長等..."
                className="w-full px-3 py-2 border-2 border-[#023047] rounded-xl text-xs font-black text-[#023047] placeholder-slate-300 outline-none"
              />
              <span className="text-[9px] text-[#023047]/50 block">設定後將在好友名單中顯示為此備註，方便快速識別好友身分。</span>
            </div>

            {/* Favorite check */}
            <div className="flex items-center justify-between p-3 bg-[#F0F7FF] border-2 border-[#023047] rounded-xl">
              <div className="space-y-0.5 pr-2">
                <span className="text-[11px] font-black text-[#023047] block">⭐️ 將此好友標記最愛並置頂？</span>
                <span className="text-[9px] text-[#023047]/60 block">勾選後，該好友會永遠自動置頂於好友名單最上方。</span>
              </div>
              <input
                type="checkbox"
                checked={friendIsPinned}
                onChange={(e) => setFriendIsPinned(e.target.checked)}
                className="w-4 h-4 text-[#FB8500] border-2 border-[#023047] rounded focus:ring-[#FB8500] cursor-pointer accent-[#FB8500]"
              />
            </div>

            {/* Role setup (Admin only) */}
            {(currentUser.role === "admin" || currentUser.id === "admin" || currentUser.email === "eggrollpyparty@gmail.com") ? (
              <div className="space-y-1.5 p-3 bg-[#FFE8A3]/10 border-2 border-dashed border-[#023047] rounded-xl">
                <label className="text-[11px] font-black text-[#023047] block">🛡️ 身分角色指派 (管理員特權)：</label>
                <select
                  value={friendRole}
                  onChange={(e) => setFriendRole(e.target.value as any)}
                  className="w-full p-1.5 bg-white border-2 border-[#023047] rounded-lg text-[10px] text-[#023047] font-black cursor-pointer outline-none"
                >
                  <option value="user font-bold">👤 一般好友 / 一般使用者 (User)</option>
                  <option value="vice_admin font-bold">🎨 共同管理員 (Co-Admin / 僅能新增卡片)</option>
                </select>
                <span className="text-[9px] text-[#219EBC] font-black block">
                  共同管理員可以在圖鑑中進行卡片新增，但無修改/刪除的權限。
                </span>
              </div>
            ) : (
              <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-[9px] text-[#023047]/60">
                🔒 您不是系統「主要管理員」，無法從此指派好友為系統共同管理員。
              </div>
            )}

            {/* Action buttons */}
            <div className="pt-2 flex gap-2">
              <button
                type="button"
                onClick={() => setSelectedSettingsFriend(null)}
                className="flex-1 py-1.5 bg-white hover:bg-slate-50 border-2 border-[#023047] text-[#023047] font-black rounded-xl text-xs cursor-pointer text-center"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleSaveFriendSettings}
                disabled={settingsSaving}
                className="flex-1 py-1.5 bg-[#FB8500] hover:bg-[#FFB703] text-white hover:text-[#023047] border-2 border-[#023047] font-black rounded-xl text-xs cursor-pointer flex items-center justify-center gap-1.5 shadow-[2px_2px_0_0_#023047] disabled:opacity-50"
              >
                {settingsSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                儲存設定
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
