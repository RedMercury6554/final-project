import React, { useState } from "react";
import { Upload, AlertCircle, Check, Loader2, Sparkles, Plus, Minus, Info } from "lucide-react";
import { motion } from "motion/react";
import { Card } from "../types";
import { createCard, writeAuditLog } from "../lib/firebaseService";

interface OcrUploaderProps {
  onSuccess: () => void;
  cards: Card[];
  currentUserId: string;
  inventories: { [userId: string]: { [cardId: string]: { quantity: number; wanted: boolean } } };
  onUpdateInventory: (targetUserId: string, cardId: string, quantity: number, wanted: boolean) => Promise<void>;
}

// Preset samples for easy simulation
const MOCK_PRESETS = [
  {
    name: "第一季：粉紅海豚(5⭐)",
    img: "🐬",
    base64: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    matchedName: "粉紅海豚",
    isMulti: false
  },
  {
    name: "第一季：大王烏賊(5⭐金卡)",
    img: "🦑",
    base64: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    matchedName: "巨型大王烏賊",
    isMulti: false
  },
  {
    name: "第二季：太空奇幻狗(3⭐)",
    img: "🐕‍🚀",
    base64: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    matchedName: "太空奇幻狗",
    isMulti: false
  },
  {
    name: "「捕捉昆蟲 1」相簿辨識範例 📸",
    img: "🦋",
    base64: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    matchedName: "MULTI_INSECT_ALBUM",
    isMulti: true,
    detectedList: [
      { cardName: "準備完畢", rarity: 1, isGold: false, quantity: 7, action: "add" },
      { cardName: "諮詢專家", rarity: 1, isGold: false, quantity: 2, action: "add" },
      { cardName: "燈蛾", rarity: 1, isGold: false, quantity: 4, action: "add" },
      { cardName: "日本棘腳蠡", rarity: 2, isGold: false, quantity: 3, action: "add" },
      { cardName: "橙端粉蝶", rarity: 2, isGold: false, quantity: 0, action: "set_zero" },
      { cardName: "殭屍跳蛛", rarity: 2, isGold: false, quantity: 0, action: "none" },
      { cardName: "捕鳥去!", rarity: 2, isGold: false, quantity: 1, action: "add" },
      { cardName: "王冠麻雀", rarity: 2, isGold: false, quantity: 0, action: "set_zero" }
    ]
  }
];

interface DetectedCardState {
  cardName: string;
  rarity: number;
  isGold: boolean;
  cardId: string | null;
  quantityToAdd: number;
  isWantedSetting: boolean;
  importAction: "add" | "set_zero" | "none";
  selected: boolean;
}

export default function OcrUploader({
  onSuccess,
  cards,
  currentUserId,
  inventories,
  onUpdateInventory
}: OcrUploaderProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorString, setErrorString] = useState<string | null>(null);
  const [scanningStatus, setScanningStatus] = useState<string>("");

  // Extracted cards list data (supports both single and multi-card)
  const [detectedCards, setDetectedCards] = useState<DetectedCardState[]>([]);

  // Read actual file logic
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processFile(file);
  };

  const processFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      setErrorString("請選擇正確的圖片檔案格式（PNG/JPG/JPEG）");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setImageBase64(reader.result as string);
      setErrorString(null);
      triggerOcr(reader.result as string, file.type);
    };
    reader.onerror = () => {
      setErrorString("讀取檔案時發生錯誤。");
    };
    reader.readAsDataURL(file);
  };

  // Trigger actual API Scanner
  const triggerOcr = async (base64Str: string, mimeType: string) => {
    setLoading(true);
    setStep(2);
    setScanningStatus("AI 影像載入中...");
    
    // Simulate smart statuses sequentially for nicer UI pacing
    const interval = setInterval(() => {
      const statuses = [
        "正在辨識天天玩樂園卡片外框...",
        "正在擷取圖片文字細針與特徵...",
        "正在對比系統卡牌圖鑑資料庫中...",
        "比對完成，正在生成分析報告..."
      ];
      setScanningStatus(statuses[Math.floor(Math.random() * statuses.length)]);
    }, 1200);

    try {
      const resp = await fetch("/api/ocr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: base64Str,
          mimeType: mimeType
        })
      });

      clearInterval(interval);
      const data = await resp.json();

      if (!resp.ok) {
        throw new Error(data.error || "未知辨識失敗");
      }

      if (data.detectedList && Array.isArray(data.detectedList)) {
        // Multi-card recognition outcome format
        const items: DetectedCardState[] = data.detectedList.map((item: any) => {
          const matchedCard = cards.find(
            (c) => c.name.toLowerCase() === item.cardName.toLowerCase() ||
                   item.cardName.toLowerCase().includes(c.name.toLowerCase()) ||
                   c.name.toLowerCase().includes(item.cardName.toLowerCase())
          );
          return {
            cardName: matchedCard ? matchedCard.name : item.cardName,
            rarity: matchedCard ? matchedCard.rarity : (item.rarity || 2),
            isGold: matchedCard ? matchedCard.isGold : !!item.isGold,
            cardId: matchedCard ? matchedCard.id : null,
            quantityToAdd: item.quantity || 0,
            isWantedSetting: false,
            importAction: (item.action || "add") as "add" | "set_zero" | "none",
            selected: true
          };
        });
        setDetectedCards(items);
      } else if (data.detected) {
        // Single card recognition outcome format
        const matchedCard = cards.find(
          (c) => c.name.toLowerCase() === data.detected.cardName.toLowerCase() ||
                 data.detected.cardName.toLowerCase().includes(c.name.toLowerCase()) ||
                 c.name.toLowerCase().includes(data.detected.cardName.toLowerCase())
        );
        const item: DetectedCardState = {
          cardName: matchedCard ? matchedCard.name : data.detected.cardName,
          rarity: matchedCard ? matchedCard.rarity : (data.detected.rarity || 3),
          isGold: matchedCard ? matchedCard.isGold : !!data.detected.isGold,
          cardId: matchedCard ? matchedCard.id : data.detected.cardId,
          quantityToAdd: 1,
          isWantedSetting: false,
          importAction: "add",
          selected: true
        };
        setDetectedCards([item]);
      } else {
        throw new Error("伺服器返回空辨識封包。");
      }

      setStep(3);
    } catch (err: any) {
      clearInterval(interval);
      setErrorString(err.message || "系統辨識發生錯誤，請重試或提供清晰無切割截圖。");
      setStep(1);
    } finally {
      setLoading(false);
    }
  };

  // Trigger simulation presets
  const selectPreset = (preset: any) => {
    setImageBase64(preset.base64);
    
    if (preset.isMulti && preset.detectedList) {
      const items: DetectedCardState[] = preset.detectedList.map((item: any) => {
        const actualCard = cards.find((c) => c.name === item.cardName);
        return {
          cardName: item.cardName,
          rarity: item.rarity,
          isGold: item.isGold,
          cardId: actualCard ? actualCard.id : null,
          quantityToAdd: item.quantity,
          isWantedSetting: false,
          importAction: item.action as "add" | "set_zero" | "none",
          selected: true
        };
      });
      setDetectedCards(items);
      setLoading(true);
      setStep(2);
      setScanningStatus("正在載入昆蟲相簿多卡辨識截圖，模擬極速分析中...");
      setTimeout(() => {
        setLoading(false);
        setStep(3);
      }, 1000);
    } else {
      const actualCard = cards.find((c) => c.name === preset.matchedName);
      if (actualCard) {
        setDetectedCards([{
          cardName: actualCard.name,
          rarity: actualCard.rarity,
          isGold: actualCard.isGold,
          cardId: actualCard.id,
          quantityToAdd: 1,
          isWantedSetting: false,
          importAction: "add",
          selected: true
        }]);
        setLoading(true);
        setStep(2);
        setScanningStatus("正在載入範例預設快照並模擬比對...");
        setTimeout(() => {
          setLoading(false);
          setStep(3);
        }, 1000);
      } else {
        setErrorString("系統無法在卡牌資料庫中找到該預設卡片。");
      }
    }
  };

  // Confirm changes to inventory (FR-403)
  const handleConfirmAdd = async () => {
    if (detectedCards.length === 0) return;

    try {
      setLoading(true);

      const selectedItems = detectedCards.filter((c) => c.selected);
      if (selectedItems.length === 0) {
        setErrorString("請至少選擇一張卡片進行匯入。");
        setLoading(false);
        return;
      }

      for (const item of selectedItems) {
        let targetCardId = item.cardId;

        // When using camera/lens recognition, if card is not in current system catalog, create it automatically!
        if (!targetCardId) {
          const existingCard = cards.find(
            (c) => c.name.toLowerCase() === item.cardName.toLowerCase()
          );
          
          if (existingCard) {
            targetCardId = existingCard.id;
          } else {
            // Dynamic insert into "未分類" as requested
            const newCardCreated = await createCard(
              item.cardName,
              item.rarity,
              item.isGold,
              "🎁", // Preset placeholder icon
              "未分類賽季",
              "未分類"
            );
            targetCardId = newCardCreated.id;
            
            try {
              await writeAuditLog(
                currentUserId,
                "AI 鏡頭辨識",
                currentUserId,
                "自動建立卡牌",
                newCardCreated.id,
                `自動建立新卡牌:「${newCardCreated.name}」`,
                "add",
                0
              );
            } catch (logErr) {
              console.error("Failed to write audit log for OCR card creation:", logErr);
            }
          }
        }

        // Apply inventory updates depending on selected action
        if (item.importAction === "add") {
          const currentQty = inventories[currentUserId]?.[targetCardId]?.quantity || 0;
          await onUpdateInventory(currentUserId, targetCardId, currentQty + item.quantityToAdd, item.isWantedSetting);
        } else if (item.importAction === "set_zero") {
          // Force inventory to exactly zero
          await onUpdateInventory(currentUserId, targetCardId, 0, item.isWantedSetting);
        }
        // Action is "none" -> do nothing! Unchanged.
      }

      // Succeeded! Reset and trigger callback
      resetState();
      onSuccess();
    } catch (err: any) {
      setErrorString(err.message || "處理批量庫存或建立新卡片時發生錯誤，請重試。");
    } finally {
      setLoading(false);
    }
  };

  const resetState = () => {
    setStep(1);
    setImageBase64(null);
    setDetectedCards([]);
    setErrorString(null);
  };

  return (
    <div id="ocr-uploader-wrapper" className="bg-white border-4 border-[#023047] rounded-3xl p-6 shadow-[4px_4px_0_0_#023047]">
      <div className="flex items-center justify-between mb-4 pb-3 border-b-2 border-[#023047]/10">
        <h3 className="font-black text-[#023047] flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[#FB8500]" />
          智慧 AI 卡牌辨識 
        </h3>
        <span className="text-xs px-2.5 py-1 rounded-full bg-[#FFB703] border-2 border-[#023047] text-[#023047] font-black shadow-sm">
          Gemini 3.5 核心
        </span>
      </div>

      {errorString && (
        <div className="p-3 mb-4 rounded-xl bg-red-50 text-red-705 text-xs flex items-start gap-2 border-2 border-red-500 font-bold">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-black">錯誤提示</p>
            <p>{errorString}</p>
          </div>
        </div>
      )}

      {/* Step 1: Upload or Choose presets */}
      {step === 1 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
          <p className="text-xs text-[#023047]/80 leading-relaxed font-bold">
            上傳您的「天天玩樂園」遊戲卡牌背包或抽取截圖，AI 模型將對文字和插畫框架進行深度匹配，自動幫您增加卡牌持有數量或加入缺卡設定。
          </p>

          <label className="border-4 border-dashed border-[#219EBC]/40 hover:border-[#FB8500] transition-colors rounded-3xl p-8 flex flex-col items-center justify-center text-center cursor-pointer bg-[#F0F7FF] hover:bg-white group">
            <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
            <Upload className="w-10 h-10 text-[#219EBC] group-hover:text-[#FB8500] transition-colors mb-2" />
            <span className="text-sm font-black text-[#023047]">點擊此處或拖曳圖片上傳</span>
            <span className="text-xs text-[#023047]/50 mt-1 font-bold">支援 PNG, JPG (單次最高 10MB)</span>
          </label>

          <div className="border-t-2 border-[#023047]/10 pt-4">
            <span className="text-xs font-black text-[#023047] block mb-2">快速體驗 AI 辨識？點此載入遊戲預設樣板：</span>
            <div className="grid grid-cols-2 gap-2">
              {MOCK_PRESETS.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => selectPreset(p)}
                  className="p-2.5 border-2 border-[#023047] bg-white hover:bg-[#FFE8A3] rounded-2xl flex items-center gap-2 text-left text-xs transition-all text-[#023047] cursor-pointer font-black shadow-[2px_2px_0_0_#023047]"
                >
                  <span className="text-xl" role="img" aria-label="Preset item">{p.img}</span>
                  <span className="truncate">{p.name}</span>
                </button>
              ))}
            </div>
          </div>
        </motion.div>
      )}

      {/* Step 2: Analysis loading state */}
      {step === 2 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="py-8 flex flex-col items-center justify-center text-center">
          <Loader2 className="w-12 h-12 text-[#219EBC] animate-spin mb-3" />
          <h4 className="font-black text-[#023047] text-sm mb-1">正在透過 Google Vision 辨識中...</h4>
          <p className="text-xs text-[#023047]/60 mb-3 max-w-sm px-6 font-bold">{scanningStatus}</p>
          <div className="w-48 h-2 bg-[#F0F7FF] border-2 border-[#023047] rounded-full overflow-hidden">
            <div className="h-full bg-[#FB8500] rounded-full animate-pulse" style={{ width: "70%" }}></div>
          </div>
        </motion.div>
      )}

      {/* Step 3: Confirmation Result (FR-404) */}
      {step === 3 && detectedCards.length > 0 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
          <div className="p-3 bg-[#F0F7FF] border-2 border-[#023047] rounded-2xl space-y-2 shadow-[2px_2px_0_0_#023047]">
            <div className="flex items-center justify-between border-b-2 border-[#023047]/10 pb-2 font-black">
              <span className="text-xs text-[#219EBC]">✨ AI 批量辨識與圖鑑配對結果</span>
              <span className="text-[10px] px-2.5 py-1 rounded-full border-2 border-[#023047] bg-[#FFE8A3] text-[#023047]">
                共偵測到 {detectedCards.length} 張卡片
              </span>
            </div>

            {/* Scrollable multi-card checklist */}
            <div className="max-h-[360px] overflow-y-auto space-y-2 pr-1 custom-scrollbar">
              {detectedCards.map((card, idx) => {
                const dbCard = cards.find((c) => c.id === card.cardId);
                return (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-xl border-2 transition-all flex items-center gap-2.5 ${
                      card.selected
                        ? "bg-white border-[#023047] shadow-[2px_2px_0_0_#023047]"
                        : "bg-gray-50 border-gray-200 opacity-60"
                    }`}
                  >
                    {/* Select Checkbox */}
                    <input
                      type="checkbox"
                      checked={card.selected}
                      onChange={(e) => {
                        const updated = [...detectedCards];
                        updated[idx].selected = e.target.checked;
                        setDetectedCards(updated);
                      }}
                      className="w-4.5 h-4.5 text-[#FB8500] border-2 border-[#023047] rounded focus:ring-[#FB8500] cursor-pointer accent-[#FB8500]"
                    />

                    {/* Card Avatar / Emoji */}
                    <div className="w-10 h-10 bg-[#F0F7FF] border border-[#023047] rounded-lg flex items-center justify-center text-xl shrink-0">
                      {dbCard?.imageUrl || "🎁"}
                    </div>

                    {/* Card Detail Infogrid */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-black text-[#023047] text-xs truncate max-w-[120px]">
                          {card.cardName}
                        </span>
                        {!card.cardId ? (
                          <span className="text-[9px] bg-orange-100 text-[#D946EF] font-extrabold px-1 py-0.2 rounded border border-orange-200">
                            🆕 未分類新卡
                          </span>
                        ) : (
                          <span className="text-[8px] bg-emerald-100 text-emerald-800 font-extrabold px-1 rounded border border-emerald-200">
                            已配對
                          </span>
                        )}
                      </div>

                      {/* Stars */}
                      <div className="flex gap-0.5 text-[#FB8500] font-black text-[9px] mt-0.5">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <span
                            key={i}
                            className={i < card.rarity ? "text-[#FB8500]" : "text-gray-200"}
                          >
                            ★
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Individual Import action configuration block */}
                    <div className="flex flex-col gap-1 items-end font-bold text-xs">
                      <select
                        value={card.importAction}
                        onChange={(e) => {
                          const updated = [...detectedCards];
                          updated[idx].importAction = e.target.value as any;
                          // If action changed to none or set_zero, reset input counter to 0 for display
                          if (e.target.value === "add" && updated[idx].quantityToAdd === 0) {
                            updated[idx].quantityToAdd = 1;
                          }
                          setDetectedCards(updated);
                        }}
                        className="py-1 px-1.5 text-[10px] font-black rounded-md border-2 border-[#023047] bg-white text-[#023047] outline-none cursor-pointer"
                      >
                        <option value="add">加數 (+X)</option>
                        <option value="set_zero">設為 0 張</option>
                        <option value="none">數量不變 (none)</option>
                      </select>

                      {/* Plus counter triggers when add action is selected */}
                      {card.importAction === "add" && (
                        <div className="flex items-center bg-[#F0F7FF] border border-[#023047] rounded overflow-hidden h-5 text-[10px]">
                          <button
                            type="button"
                            onClick={() => {
                              const updated = [...detectedCards];
                              updated[idx].quantityToAdd = Math.max(1, updated[idx].quantityToAdd - 1);
                              setDetectedCards(updated);
                            }}
                            className="px-1 hover:bg-[#FFE8A3] text-[#023047] font-black"
                          >
                            -
                          </button>
                          <span className="px-1.5 font-black text-[#023047] bg-white text-center min-w-[12px]">
                            {card.quantityToAdd}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const updated = [...detectedCards];
                              updated[idx].quantityToAdd = updated[idx].quantityToAdd + 1;
                              setDetectedCards(updated);
                            }}
                            className="px-1 hover:bg-[#FFE8A3] text-[#023047] font-black"
                          >
                            +
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Config add values - Wanted status */}
          <div className="space-y-2 font-bold text-[#023555] bg-[#F0F7FF]/40 p-2.5 rounded-xl border border-[#023047]/10">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <label className="text-xs font-black block">將匯入之卡片設為「我的缺少 (Wanted)」？</label>
                <span className="text-[10px] text-[#023047]/50 block">勾選後好友即可在互助大廳看見您的索卡請求</span>
              </div>
              <input
                type="checkbox"
                checked={detectedCards.every(c => c.isWantedSetting)}
                onChange={(e) => {
                  const updated = detectedCards.map(c => ({ ...c, isWantedSetting: e.target.checked }));
                  setDetectedCards(updated);
                }}
                className="w-4 h-4 text-[#FB8500] border-2 border-[#023047] rounded focus:ring-[#FB8500] cursor-pointer accent-[#FB8500]"
              />
            </div>
          </div>

          <div className="flex gap-2 border-t-2 border-[#023047]/10 pt-3 font-black">
            <button
              type="button"
              onClick={resetState}
              className="flex-1 py-2 px-3 bg-white border-2 border-[#023047] hover:bg-[#F0F7FF] text-[#023047] rounded-xl text-xs font-black cursor-pointer transition-colors"
            >
              重新辨識
            </button>
            <button
              type="button"
              onClick={handleConfirmAdd}
              disabled={loading}
              className="flex-1 py-2 px-3 bg-[#FB8500] hover:bg-[#FFB703] text-white hover:text-[#023047] border-2 border-[#023047] font-black rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all shadow-[2px_2px_0_0_#023047]"
            >
              {loading && <Loader2 className="w-3 h-3 animate-spin" />}
              確認批量匯入庫存
            </button>
          </div>
        </motion.div>
      )}

      {/* Safety explanation info footer */}
      <div className="mt-4 p-3 bg-[#FFE8A3]/20 rounded-2xl border-2 border-[#023047] flex gap-2 items-start text-[10px] text-[#023047] leading-relaxed shadow-sm">
        <Info className="w-3.5 h-3.5 text-[#FB8500] shrink-0 mt-0.5" />
        <p className="font-bold">
          天天玩樂園卡包截圖之最優辨識角度：包含「卡片正中央圖案、星星完整星級與無任何遮蓋遮擋狀態」。若辨識失敗可以選擇內置預設範例進行體驗。
        </p>
      </div>
    </div>
  );
}
