import React, { useState } from "react";
import { ArrowLeftRight, Check, X, ShieldAlert, Sparkles, Loader2, Info } from "lucide-react";
import { Card, User, Exchange } from "../types";

interface ExchangeManagerProps {
  cards: Card[];
  inventories: { [userId: string]: { [cardId: string]: { quantity: number; wanted: boolean } } };
  friends: User[];
  currentUser: User;
  exchanges: Exchange[];
  onRefresh: () => void;
  onCreateTrade: (receiverId: string, offeredCards: any[], requestedCards: any[]) => Promise<void>;
  onTradeAction: (exchangeId: string, action: "accept" | "cancel") => Promise<void>;
}

export default function ExchangeManager({
  cards,
  inventories,
  friends,
  currentUser,
  exchanges,
  onRefresh,
  onCreateTrade,
  onTradeAction
}: ExchangeManagerProps) {
  const [activeTab, setActiveTab] = useState<"pending" | "history" | "new" >("pending");
  const [loading, setLoading] = useState(false);
  const [errorString, setErrorString] = useState<string | null>(null);
  const [successString, setSuccessString] = useState<string | null>(null);

  // New exchange form state
  const [targetFriendId, setTargetFriendId] = useState<string>("");
  const [offerCardId, setOfferCardId] = useState<string>("");
  const [offerQty, setOfferQty] = useState<number>(1);
  const [requestCardId, setRequestCardId] = useState<string>("");
  const [requestQty, setRequestQty] = useState<number>(1);

  const activeInvs = inventories[currentUser.id] || {};

  // Filters cards available for trade (no gold, must have positive qty for offering)
  const myTradableCards = cards.filter((c) => !c.isGold && (activeInvs[c.id]?.quantity || 0) > 0);
  const friendTradableCards = cards.filter((c) => !c.isGold);

  // Split pending vs history
  const pendingSwaps = exchanges.filter((ex) => ex.status === "pending");
  const historySwaps = exchanges.filter((ex) => ex.status !== "pending");

  const handleAction = async (exchangeId: string, action: "accept" | "cancel") => {
    setLoading(true);
    setErrorString(null);
    setSuccessString(null);
    try {
      await onTradeAction(exchangeId, action);
      setSuccessString(action === "accept" ? "🎉 交換成功！雙方圖鑑已同步更新。" : "交換已被成功取消。");
    } catch (err: any) {
      setErrorString(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorString(null);
    setSuccessString(null);

    if (!targetFriendId) {
      setErrorString("請選擇一個好友進行卡牌交換。");
      return;
    }

    if (!offerCardId && !requestCardId) {
      setErrorString("您必須至少提供一張要送出的卡片或新增一張要向對方索取的卡片。");
      return;
    }

    // Prepare arrays
    const offeredCards: any[] = [];
    if (offerCardId) {
      const card = cards.find((c) => c.id === offerCardId)!;
      if (card.isGold) {
        setErrorString("金卡無法參與交換。");
        return;
      }
      // Check quantity
      const owned = activeInvs[offerCardId]?.quantity || 0;
      if (owned < offerQty) {
        setErrorString(`您持有的 [${card.name}] 不足 (現有：${owned}張，欲送出：${offerQty}張)。`);
        return;
      }
      offeredCards.push({
        cardId: offerCardId,
        name: card.name,
        quantity: offerQty,
        rarity: card.rarity,
        isGold: false
      });
    }

    const requestedCards: any[] = [];
    if (requestCardId) {
      const card = cards.find((c) => c.id === requestCardId)!;
      if (card.isGold) {
        setErrorString("金卡無法參與交換。");
        return;
      }
      const friendInv = inventories[targetFriendId] || {};
      const friendOwned = friendInv[requestCardId]?.quantity || 0;
      if (friendOwned < requestQty) {
        setErrorString(`對方持有的 [${card.name}] 不足 (現有：${friendOwned}張)。`);
        return;
      }
      requestedCards.push({
        cardId: requestCardId,
        name: card.name,
        quantity: requestQty,
        rarity: card.rarity,
        isGold: false
      });
    }

    setLoading(true);
    try {
      await onCreateTrade(targetFriendId, offeredCards, requestedCards);

      setSuccessString("🎉 卡牌交換提案已成功提交給對方好友審核！");
      // Reset
      setOfferCardId("");
      setRequestCardId("");
      setOfferQty(1);
      setRequestQty(1);
      setTargetFriendId("");
      setActiveTab("pending");
    } catch (err: any) {
      setErrorString(err.message || "發起交換失敗");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div id="exchange-manager-container" className="bg-white border-4 border-[#023047] rounded-3xl p-5 shadow-[4px_4px_0_0_#023047] space-y-4">
      
      {/* Header and Pill Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b-2 border-[#023047]/10 gap-3">
        <div>
          <h3 className="font-black text-[#023047] text-base flex items-center gap-2">
            <ArrowLeftRight className="w-5 h-5 text-[#FB8500]" />
            協作卡牌交換平台
          </h3>
          <p className="text-xs text-[#023047]/70 mt-0.5 font-bold">
            發送卡片給好友，或協商多餘卡牌互補，此處所有交易皆為雙方即時庫存扣減/加成，非模擬。
          </p>
        </div>

        <div className="flex gap-1.5 p-1 bg-[#F0F7FF] border-2 border-[#023047] rounded-2xl max-w-sm self-start">
          <button
            type="button"
            onClick={() => setActiveTab("pending")}
            className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-colors ${activeTab === "pending" ? "bg-[#FFB703] text-[#023047] border border-[#023047] shadow-sm" : "text-[#023047]/60 hover:text-[#023047]"}`}
          >
            交易進度 ({pendingSwaps.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("new")}
            className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-colors ${activeTab === "new" ? "bg-[#FFB703] text-[#023047] border border-[#023047] shadow-sm" : "text-[#023047]/60 hover:text-[#023047]"}`}
          >
            ✙ 建立提案
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-colors ${activeTab === "history" ? "bg-[#FFB703] text-[#023047] border border-[#023047] shadow-sm" : "text-[#023047]/60 hover:text-[#023047]"}`}
          >
            歷史檔案
          </button>
        </div>
      </div>

      {errorString && (
        <div className="p-3 text-xs bg-red-50 border-2 border-red-500 text-red-700 rounded-xl flex items-center gap-2 font-bold">
          <span>⚠️ {errorString}</span>
        </div>
      )}

      {successString && (
        <div className="p-3 text-xs bg-emerald-50 border-2 border-emerald-500 text-emerald-800 rounded-xl flex items-center gap-2 font-bold">
          <span>✨ {successString}</span>
        </div>
      )}

      {/* Progressing Tab screen (FR-303) */}
      {activeTab === "pending" && (
        <div className="space-y-4">
          {pendingSwaps.length === 0 ? (
            <div className="py-12 text-center bg-[#F0F7FF] border-4 border-dashed border-[#023047]/20 rounded-3xl">
              <Sparkles className="w-10 h-10 text-[#219EBC] mx-auto mb-2" />
              <h4 className="text-xs font-black text-[#023047]">目前無進行中的卡牌提案</h4>
              <p className="text-[10px] text-[#023047]/70 font-bold mt-1">您可點擊上方「✙ 建立提案」與在線上好友發起交換交流。</p>
            </div>
          ) : (
            <div className="space-y-4">
              {pendingSwaps.map((sw) => {
                const isMyProposal = sw.senderId === currentUser.id;
                const otherPlayerName = isMyProposal ? sw.receiverName : sw.senderName;

                return (
                  <div
                    key={sw.id}
                    className="p-4 border-4 border-[#023047] rounded-3xl bg-white shadow-[3px_3px_0_0_#219EBC] space-y-3 relative overflow-hidden"
                  >
                    {/* Direction label */}
                    <div className="flex items-center justify-between">
                      <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-black border-2 border-[#023047] ${isMyProposal ? "bg-[#F0F7FF] text-[#023047]" : "bg-[#FFE8A3] text-[#023047]"}`}>
                        {isMyProposal ? "我送出的交換提案" : `好友 [${otherPlayerName}] 傳送來的提案`}
                      </span>
                      <span className="text-[10px] text-[#023047]/50 font-bold">
                        {new Date(sw.timestamp).toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>

                    {/* Swap card visuals */}
                    <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-center py-2">
                      
                      {/* Left: What active user or sender is sending */}
                      <div className="md:col-span-5 p-3 rounded-2xl bg-[#F0F7FF] border-2 border-[#023047] text-center space-y-2">
                        <span className="text-[9px] text-[#219EBC] font-black block">
                          {isMyProposal ? "我送出的卡牌" : "好友送出的卡牌"}
                        </span>
                        {sw.offeredCards.length > 0 ? (
                          sw.offeredCards.map((c, idx) => (
                            <div key={idx} className="flex items-center justify-center gap-2 font-bold">
                              <span className="text-xl">
                                {cards.find((cd) => cd.id === c.cardId)?.imageUrl || "🎁"}
                              </span>
                              <div className="text-left">
                                <span className="font-black text-xs block text-[#023047]">{c.name}</span>
                                <span className="text-[9px] text-[#FB8500]">{Array.from({ length: c.rarity }).map(() => "★").join("")}</span>
                              </div>
                              <span className="text-xs bg-[#FFB703] text-[#023047] border border-[#023047] font-black px-1.5 py-0.5 rounded ml-2">
                                x{c.quantity}
                              </span>
                            </div>
                          ))
                        ) : (
                          <span className="text-xs text-[#023047]/40 font-bold block">無需送出卡片 (單向贈送)</span>
                        )}
                      </div>

                      {/* Direction Icon arrow */}
                      <div className="md:col-span-1 text-center font-black text-[#FB8500] text-xl hidden md:block">
                        ⇄
                      </div>

                      {/* Right: What is expected in return */}
                      <div className="md:col-span-5 p-3 rounded-2xl bg-[#F0F7FF] border-2 border-[#023047] text-center space-y-2">
                        <span className="text-[9px] text-[#219EBC] font-black block">
                          {isMyProposal ? "我希望換回的卡牌" : "好友索取的卡牌"}
                        </span>
                        {sw.requestedCards.length > 0 ? (
                          sw.requestedCards.map((c, idx) => (
                            <div key={idx} className="flex items-center justify-center gap-2 font-bold">
                              <span className="text-xl">
                                {cards.find((cd) => cd.id === c.cardId)?.imageUrl || "🎁"}
                              </span>
                              <div className="text-left">
                                <span className="font-black text-xs block text-[#023047]">{c.name}</span>
                                <span className="text-[9px] text-[#FB8500]">{Array.from({ length: c.rarity }).map(() => "★").join("")}</span>
                              </div>
                              <span className="text-xs bg-[#FFB703] text-[#023047] border border-[#023047] font-black px-1.5 py-0.5 rounded ml-2">
                                x{c.quantity}
                              </span>
                            </div>
                          ))
                        ) : (
                          <span className="text-xs text-[#023047]/40 font-bold block">向對方單向索取</span>
                        )}
                      </div>

                    </div>

                    {/* Action controls (Accept swap only receivable by target, FR-302, 303) */}
                    <div className="flex gap-2 justify-end pt-2 border-t-2 border-[#023047]/10">
                      
                      {/* Cancel button: both can use */}
                      <button
                        type="button"
                        onClick={() => handleAction(sw.id, "cancel")}
                        disabled={loading}
                        className="py-1.5 px-3 bg-white border-2 border-[#023047] hover:bg-[#F0F7FF] text-[#023047] rounded-xl text-xs font-black cursor-pointer transition-colors flex items-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" />
                        拒絕與撤銷
                      </button>

                      {/* Accept button: only visible to receiver */}
                      {!isMyProposal && (
                        <button
                          type="button"
                          onClick={() => handleAction(sw.id, "accept")}
                          disabled={loading}
                          className="py-1.5 px-4 bg-[#FB8500] hover:bg-[#FFB703] text-white hover:text-[#023047] border-2 border-[#023047] font-black rounded-xl text-xs cursor-pointer transition-all flex items-center gap-1 shadow-[2px_2px_0_0_#023047]"
                        >
                          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                          同意交換 & 立刻更新
                        </button>
                      )}

                      {isMyProposal && (
                        <span className="text-[10px] text-[#023047]/60 italic font-black pt-1.5">
                          等待對方好友上線確認...
                        </span>
                      )}

                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* New exchange builder (FR-304, FR-305) */}
      {activeTab === "new" && (
        <form onSubmit={handleCreateTrade} className="space-y-4 text-xs font-bold text-[#023047]">
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            
            {/* 1. Pick Friend list */}
            <div>
              <label className="font-black text-[#023047] block mb-1">1. 選擇交易好友聯絡人：</label>
              <select
                value={targetFriendId}
                onChange={(e) => setTargetFriendId(e.target.value)}
                className="w-full p-2.5 border-2 border-[#023047] rounded-xl bg-white font-bold cursor-pointer"
                required
              >
                <option value="">-- 點選好友 --</option>
                {friends.map((f) => (
                  <option key={f.id} value={f.id}>{f.displayName}</option>
                ))}
              </select>
            </div>

            {/* 2. Pick offer item */}
            <div>
              <label className="font-black text-[#023047] block mb-1">2. 我重複多出的卡 (送出)：</label>
              <select
                value={offerCardId}
                onChange={(e) => setOfferCardId(e.target.value)}
                className="w-full p-2.5 border-2 border-[#023047] rounded-xl bg-white font-bold cursor-pointer"
              >
                <option value="">-- 送出卡片 (可選) --</option>
                {myTradableCards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.imageUrl} {c.name} ({activeInvs[c.id]?.quantity || 0}張)
                  </option>
                ))}
              </select>
              {offerCardId && (
                <div className="flex items-center gap-2 mt-1 px-1.5">
                  <span className="text-[10px] text-[#023047]/70 font-bold">送出副本數：</span>
                  <input
                    type="number"
                    min="1"
                    max={activeInvs[offerCardId]?.quantity || 1}
                    value={offerQty}
                    onChange={(e) => setOfferQty(Math.max(1, Number(e.target.value)))}
                    className="w-16 p-1 border-2 border-[#023047] rounded-lg text-center text-[11px] font-black bg-white"
                  />
                </div>
              )}
            </div>

            {/* 3. Pick request item */}
            <div>
              <label className="font-black text-[#023047] block mb-1">3. 好友多出的卡 (換回)：</label>
              <select
                value={requestCardId}
                onChange={(e) => setRequestCardId(e.target.value)}
                className="w-full p-2.5 border-2 border-[#023047] rounded-xl bg-white font-bold cursor-pointer"
              >
                <option value="">-- 索取卡片 (可選) --</option>
                {friendTradableCards.map((c) => {
                  const friendInv = targetFriendId ? (inventories[targetFriendId] || {}) : {};
                  const ownedByFriend = friendInv[c.id]?.quantity || 0;
                  return (
                    <option key={c.id} value={c.id}>
                      {c.imageUrl} {c.name} {targetFriendId ? `(對方持：${ownedByFriend}張)` : ""}
                    </option>
                  );
                })}
              </select>
              {requestCardId && (
                <div className="flex items-center gap-2 mt-1 px-1.5">
                  <span className="text-[10px] text-[#023047]/70 font-bold">索取數量：</span>
                  <input
                    type="number"
                    min="1"
                    value={requestQty}
                    onChange={(e) => setRequestQty(Math.max(1, Number(e.target.value)))}
                    className="w-16 p-1 border-2 border-[#023047] rounded-lg text-center text-[11px] font-black bg-white"
                  />
                </div>
              )}
            </div>

          </div>

          <div className="p-4 bg-[#FFE8A3]/30 rounded-2xl border-2 border-[#023047] flex gap-2.5 text-[10px] text-[#023047] leading-relaxed shadow-[2px_2px_0_0_#023047]">
            <ShieldAlert className="w-4 h-4 text-[#FB8500] shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold">天天玩樂園卡牌安全守則 (FR-304 & FR-305)：</p>
              <p>
                1. 依據遊戲設定，<strong>不可贈送之金卡（附金色框線指標）為特殊珍稀資產，禁止進行任何玩家贈送與交換</strong>。
              </p>
              <p>
                2. 操作時系统將校驗雙方庫存，不允許任何一方交易完後餘額高於或低於實際持有卡牌庫存下限（0）。
              </p>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t-2 border-[#023047]/10 font-black">
            <button
              type="submit"
              disabled={loading}
              className="py-2.5 px-6 bg-[#FB8500] hover:bg-[#FFB703] text-white hover:text-[#023047] border-2 border-[#023047] font-black rounded-xl text-xs cursor-pointer transition-all flex items-center gap-1 shadow-[2px_2px_0_0_#023047]"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              發起交換提案 (發送通知)
            </button>
          </div>

        </form>
      )}

      {/* History panel display */}
      {activeTab === "history" && (
        <div className="space-y-3">
          {historySwaps.length === 0 ? (
            <p className="py-8 text-center text-[#023047]/50 text-xs font-black">無任何過去交易與交換履歷檔存。</p>
          ) : (
            <div className="divide-y-2 divide-[#023047]/10 max-h-80 overflow-y-auto pr-1">
              {historySwaps.map((sw) => {
                const isCompleted = sw.status === "completed";
                return (
                  <div key={sw.id} className="py-2.5 flex items-center justify-between gap-4 text-xs font-black">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2.5 h-2.5 rounded-full border-2 border-[#023047] ${isCompleted ? "bg-emerald-500" : "bg-gray-300"}`} />
                        <span className="font-black text-[#023047]">
                          {sw.senderName} ⇆ {sw.receiverName}
                        </span>
                      </div>
                      <p className="text-[10px] text-[#219EBC] font-black mt-0.5">
                        送出：{sw.offeredCards.map((c) => `${c.name} x${c.quantity}`).join(", ") || "無"} • 
                        索取：{sw.requestedCards.map((c) => `${c.name} x${c.quantity}`).join(", ") || "無"}
                      </p>
                    </div>

                    <div className="text-right">
                      <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-lg border-2 border-[#023047] ${isCompleted ? "bg-[#8ECAE6]/40 text-[#023047]" : "bg-gray-100 text-gray-500"}`}>
                        {isCompleted ? "已完成" : "已撤銷/已取消"}
                      </span>
                      <span className="block text-[9px] text-[#023047]/40 mt-1 font-bold">
                        {new Date(sw.timestamp).toLocaleDateString("zh-TW")}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

    </div>
  );
}
