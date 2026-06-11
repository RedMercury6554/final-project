import React, { useState } from "react";
import { ShieldAlert, Loader2, RefreshCw } from "lucide-react";
import { User as UserType } from "../types";

interface PersonalSettingsProps {
  currentUser: UserType;
  allUsers: UserType[];
  friends: UserType[];
  onUpdateProfile: (displayName: string, bio: string, avatarUrl: string) => Promise<void>;
  onResetDatabase: () => Promise<void>;
  onAssignRole: (targetUserId: string, role: "admin" | "vice_admin" | "user") => Promise<void>;
  askConfirmation?: (title: string, message: string, onConfirm: () => void) => void;
}

// Preset nice avatars for easy switching
const PRESET_AVATARS = [
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=120&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=120&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120&auto=format&fit=crop&q=80"
];

export default function PersonalSettings({
  currentUser,
  allUsers,
  friends,
  onUpdateProfile,
  onResetDatabase,
  onAssignRole,
  askConfirmation
}: PersonalSettingsProps) {
  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [bio, setBio] = useState(currentUser.bio);
  const [avatarUrl, setAvatarUrl] = useState(currentUser.avatarUrl);
  
  const [loading, setLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [successString, setSuccessString] = useState<string | null>(null);
  const [errorString, setErrorString] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setSuccessString(null);
    setErrorString(null);

    try {
      if (!displayName.trim()) {
        throw new Error("顯示名稱不可空白！");
      }
      await onUpdateProfile(displayName, bio, avatarUrl);
      setSuccessString("✨ 個人資料已順利保存並同步更新！");
    } catch (err: any) {
      setErrorString(err.message || "更新失敗");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    const runReset = async () => {
      setResetLoading(true);
      setSuccessString(null);
      setErrorString(null);
      try {
        await onResetDatabase();
        setSuccessString("✨ 系統資料庫已成功重置！");
        // Pick up new profile detail too
        window.location.reload();
      } catch (err: any) {
        setErrorString("重置失敗：" + err.message);
      } finally {
        setResetLoading(false);
      }
    };

    const confirmMsg = "⚠️ 注意！此操作將重設系統資料庫回到最初的預設狀態（清除您自訂的新增卡片、好友以及交換提案），確定要重設嗎？";

    if (askConfirmation) {
      askConfirmation("重置資料庫警告", confirmMsg, runReset);
    } else {
      if (confirm(confirmMsg)) {
        await runReset();
      }
    }
  };

  return (
    <div id="settings-pannel-wrapper" className="grid grid-cols-1 md:grid-cols-12 gap-6">
      
      {/* Account Setup form (FR-002, FR-003) */}
      <div className="md:col-span-8 bg-white border-4 border-[#023047] rounded-3xl p-5 shadow-[4px_4px_0_0_#023047] space-y-4">
        
        <div>
          <h3 className="font-black text-[#023047] text-base flex items-center gap-1.5">
            個人背景設定與 Google 帳號授權
          </h3>
          <p className="text-xs text-[#023047]/70 mt-0.5 font-bold">
            登錄與設置您在天天玩樂園卡牌交換系統中的暱稱與背景簡介，以便其他玩家好辨認與向您提供交易（FR-001到FR-003）。
          </p>
        </div>

        {successString && (
          <p className="p-3 text-xs bg-emerald-50 border-2 border-emerald-500 text-emerald-800 rounded-xl font-bold">
            {successString}
          </p>
        )}

        {errorString && (
          <p className="p-3 text-xs bg-red-50 border-2 border-red-500 text-red-700 rounded-xl font-bold">
            {errorString}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 font-bold text-xs text-[#023047]">
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            
            {/* Display Name Input */}
            <div className="space-y-1">
              <label className="text-xs font-black block">交換暱稱 (FR-002 & FR-003)：</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="我的顯示暱稱..."
                className="w-full p-2.5 border-2 border-[#023047] rounded-xl text-xs text-[#023047] bg-white font-bold"
                required
              />
            </div>

            {/* Read-only User metrics status (FR-001 Google login ID) */}
            <div className="space-y-1">
              <label className="text-xs font-black block">綁定 Google 身分 (FR-001)：</label>
              <div className="p-2.5 bg-[#F0F7FF] border-2 border-[#023047] rounded-xl text-[11px] text-[#023047] font-black space-y-1 shadow-sm">
                <p>Google 名稱： {currentUser.googleName}</p>
                <div className="flex items-center gap-1.5 text-[10px] text-emerald-600">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  已安全連接（登入 ID: @{currentUser.id}）
                </div>
              </div>
            </div>

          </div>

          {/* Quick choose Avatar URL (FR-003) */}
          <div className="space-y-2">
            <label className="text-xs font-black block">更換個人大頭照選項 (FR-003)：</label>
            <div className="flex flex-col sm:flex-row gap-3 items-center">
              <img src={avatarUrl} alt="Preview avatar" className="w-14 h-14 rounded-full object-cover border-2 border-[#023047] shrink-0" />
              
              <div className="flex-1 space-y-1.5 w-full">
                <div className="flex gap-2">
                  {PRESET_AVATARS.map((av, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setAvatarUrl(av)}
                      className={`w-8 h-8 rounded-full overflow-hidden border-2 cursor-pointer transition-transform hover:scale-110 ${avatarUrl === av ? "border-[#FB8500]" : "border-[#023047]"}`}
                    >
                      <img src={av} alt={`av-${idx}`} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
                <input
                  type="url"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="或輸入自訂頭像網址 (HTTP URL)..."
                  className="w-full p-2 border-2 border-[#023047] rounded-xl text-[10px] text-[#023047] bg-white font-bold"
                />
              </div>
            </div>
          </div>

          {/* Biography Text Info About me (FR-003) */}
          <div className="space-y-1">
            <label className="text-xs font-black block">關於我 (交易簡介)：</label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="給其他加您好友的卡友看的一段話，可以寫上您的交換守則或時間段..."
              rows={3}
              className="w-full p-2.5 border-2 border-[#023047] rounded-xl text-xs text-[#023047] bg-white font-bold"
            />
          </div>

          <div className="flex justify-end pt-2 border-t-2 border-[#023047]/10">
            <button
              type="submit"
              disabled={loading}
              className="py-2.5 px-5 bg-[#FB8500] hover:bg-[#FFB703] text-white hover:text-[#023047] border-2 border-[#023047] font-black rounded-xl text-xs cursor-pointer transition-all flex items-center gap-1.5 shadow-[2px_2px_0_0_#023047]"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              更新保存個人檔案
            </button>
          </div>

        </form>

        {/* Administrator Role Manager (Only visible if admin or super-email) */}
        {(currentUser.role === "admin" || currentUser.id === "admin" || currentUser.email === "eggrollpyparty@gmail.com") && (
          <div className="bg-[#FFE8A3]/10 rounded-3xl p-5 border-4 border-[#023047] space-y-3 shadow-[4px_4px_0_0_#023047] mt-5">
            <h4 className="text-xs font-black text-[#023047] flex items-center gap-1.5 pt-1">
              <span>👥 好友共同管理特權審查與權限分派</span>
            </h4>
            <p className="text-[10px] text-[#023047]/80 leading-relaxed font-bold">
              身為天天玩樂園主管理員，您可以指派您的 <span className="text-[#FB8500] font-black underline mx-0.5">好友</span> 是否成為「共同管理員」，
              <span className="text-[#219EBC] font-black mx-1">共同管理員僅能在系統中新增卡片</span>，無權限進行卡片修改、徹底刪除或是重新命名與銷毀分類。
            </p>
            <div className="space-y-2 mt-3 p-1">
              {allUsers.filter(u => u.id !== currentUser.id && friends.some(f => f.id === u.id)).length === 0 ? (
                <div className="text-[10px] text-[#023047]/60 italic p-3 bg-white rounded-2xl border-2 border-[#023047]/10 space-y-1">
                  <p>👥 您目前在天天玩樂園與其他成員尚未建立互助好友關係。</p>
                  <p className="text-[9px] text-[#219EBC] font-bold">請先前往「好友聯絡簿」與其他玩家互相同意加入好友，之後即可在這裡看見您的好朋友並指派其為共同管理員哦！</p>
                </div>
              ) : (
                allUsers.filter(u => u.id !== currentUser.id && friends.some(f => f.id === u.id)).map(u => (
                  <div key={u.id} className="p-3 bg-white rounded-2xl border-2 border-[#023047] flex items-center justify-between text-xs font-bold shadow-[2px_2px_0_0_#023047]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img src={u.avatarUrl} className="w-8 h-8 rounded-full border-2 border-[#023047] object-cover shrink-0" alt="" />
                      <div className="min-w-0">
                        <span className="truncate block font-black text-[#023047]">{u.displayName}</span>
                        <div className="flex gap-1.5 items-center mt-0.5">
                          <span className="text-[9px] text-[#023047]/50">@{u.username}</span>
                          <span className="text-[8px] bg-[#FFE8A3] text-[#023047] px-1 rounded border border-[#023047]/15">
                            🤝 好友
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0">
                      <select
                        value={u.role || "user"}
                        onChange={async (e) => {
                          const newRole = e.target.value as "admin" | "vice_admin" | "user";
                          try {
                            await onAssignRole(u.id, newRole);
                          } catch (err: any) {
                            alert("指派失敗: " + err.message);
                          }
                        }}
                        className="p-1 px-2.5 bg-white border-2 border-[#023047] rounded-xl text-[10px] text-[#023047] font-black outline-none cursor-pointer"
                      >
                        <option value="user">👤 一般好友 (User)</option>
                        <option value="vice_admin">🎨 共同管理員 (Vice-Admin / 只能新增卡片)</option>
                        <option value="admin">👑 主管理員 (Admin / 最高完整特權)</option>
                      </select>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

      </div>

      {/* Danger Reset database actions */}
      <div className="md:col-span-4 space-y-4 font-bold">
        
        <div className="bg-[#FFE8A3]/10 rounded-3xl p-5 border-4 border-[#023047] space-y-3 shadow-[4px_4px_0_0_#023047]">
          <h4 className="text-xs font-black text-[#023047] flex items-center gap-1">
            <ShieldAlert className="w-4 h-4 text-[#FB8500]" />
            演示除錯與數據保護
          </h4>
          <p className="text-[10px] text-[#023047]/80 leading-relaxed">
            本系統已完美鏈結至雲端原生的 Firebase Firestore 數據資源，若是您在測試模擬或想要重置整個公用卡牌池，您可以點擊下方按鈕，一鍵抹除重寫 Firestore 來恢復乾淨的初始三季卡牌與範例好友數據狀態。
          </p>

          <button
            type="button"
            onClick={handleReset}
            disabled={resetLoading}
            className="w-full py-2 bg-white border-2 border-[#023047] hover:bg-[#FFE8A3] text-[#023047] rounded-xl text-xs font-black cursor-pointer transition-colors flex items-center justify-center gap-1.5 shadow-[2px_2px_0_0_#023047]"
          >
            {resetLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            重新初始化 Firestore 數據
          </button>
        </div>

        <div className="p-4 bg-white border-4 border-[#023047] rounded-3xl shadow-[4px_4px_0_0_#219EBC] text-[10px] text-[#023047]/80 space-y-1">
          <h5 className="font-black text-[#023047]">💡 系統提示：</h5>
          <p>當前玩家可以直接使用正上方 Google 登入本機系統。如果需要多帳號聯動，請於其他瀏覽器視窗登入其他 Google 帳戶，好友卡冊即可在雲端進行即時數據同步與交易。</p>
        </div>

      </div>

    </div>
  );
}
