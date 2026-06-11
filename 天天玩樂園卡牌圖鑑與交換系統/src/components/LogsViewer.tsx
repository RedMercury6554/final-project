import React, { useState } from "react";
import { ClipboardList, Calendar, Search } from "lucide-react";
import { OperationLog } from "../types";

interface LogsViewerProps {
  logs: OperationLog[];
}

export default function LogsViewer({ logs }: LogsViewerProps) {
  const [filterType, setFilterType] = useState<string>("all");
  const [searchTerm, setSearchTerm] = useState("");

  const filteredLogs = logs.filter((l) => {
    const matchesType = 
       filterType === "all" ||
       (filterType === "quantity" && (l.actionType === "add" || l.actionType === "reduce")) ||
       (filterType === "wanted" && (l.actionType === "wanted_on" || l.actionType === "wanted_off")) ||
       (filterType === "exchange" && l.actionType === "exchange") ||
       (filterType === "friends" && (l.actionType === "friend_add" || l.actionType === "friend_remove"));

    const matchesSearch = 
       !searchTerm ||
       (l.operatorName && l.operatorName.toLowerCase().includes(searchTerm.toLowerCase())) ||
       (l.targetUserName && l.targetUserName.toLowerCase().includes(searchTerm.toLowerCase())) ||
       (l.cardName && l.cardName.toLowerCase().includes(searchTerm.toLowerCase()));

    return matchesType && matchesSearch;
  });

  return (
    <div id="logs-viewer-container" className="bg-white border-4 border-[#023047] rounded-3xl p-5 shadow-[4px_4px_0_0_#023047] space-y-4">
      
      {/* Header section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b-2 border-[#023047]/10 gap-3">
        <div>
          <h3 className="font-black text-[#023047] text-base flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-[#FB8500]" />
            協作操作異動日誌 (FR-501 * FR-504)
          </h3>
          <p className="text-xs text-[#023047]/70 mt-0.5 font-bold">
            日誌自動追蹤儲存所有好友的同步校正、新增、減少、標缺少和交換提案實況數據。
          </p>
        </div>

        {/* Action picker dropdown */}
        <div className="flex gap-2 text-xs font-black">
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="p-2 border-2 border-[#023047] rounded-xl text-[#023047] bg-white cursor-pointer font-black"
          >
            <option value="all">🔍 顯示所有日誌</option>
            <option value="quantity">📦 庫存數量修改 (增/減)</option>
            <option value="wanted">🔴 缺少標記 (Wanted)</option>
            <option value="exchange">🤝 卡牌交換互贈</option>
            <option value="friends">👥 好友關係增刪</option>
          </select>
        </div>
      </div>

      {/* Filter search bar input */}
      <div className="relative font-black">
        <Search className="absolute left-3.5 top-3 w-4 h-4 text-[#023047]" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="依據修改者暱稱、對象、或是卡片特徵過濾軌跡紀錄..."
          className="w-full pl-10 pr-4 py-2 border-2 border-[#023047] rounded-xl text-xs text-[#023047] bg-white font-black placeholder-[#023047]/45 focus:outline-none"
        />
      </div>

      {/* Logs Table / Row Visual items (FR-503, FR-504) */}
      <div className="overflow-hidden border-2 border-[#023047] rounded-2xl bg-[#F0F7FF] divide-y-2 divide-[#023047]">
        {filteredLogs.length === 0 ? (
          <p className="py-12 text-center text-xs text-[#023047]/50 font-bold">尚無符合此過濾條件的系統日誌軌跡檔。</p>
        ) : (
          <div className="max-h-96 overflow-y-auto divide-y divide-[#023047]/10 font-bold text-[#023047]">
            {filteredLogs.map((log) => {
              
              // Map elegant action descriptor pills
              let actionBadge = "";
              let actionClass = "";
              let detailText = "";

              switch (log.actionType) {
                case "add":
                  actionBadge = "數量增加";
                  actionClass = "bg-[#F0F7FF] text-[#023047] border border-[#023047]";
                  detailText = `將 [${log.targetUserName}] 的「${log.cardName}」庫存增加了 ${log.quantityChange} 張`;
                  break;
                case "reduce":
                  actionBadge = "數量減少";
                  actionClass = "bg-[#FFE8A3] text-[#023047] border border-[#023047]";
                  detailText = `將 [${log.targetUserName}] 的「${log.cardName}」庫存減少了 ${Math.abs(log.quantityChange)} 張`;
                  break;
                case "wanted_on":
                  actionBadge = "標記缺卡";
                  actionClass = "bg-[#8ECAE6]/40 text-[#023047] border border-[#023047]";
                  detailText = `將 [${log.targetUserName}] 的「${log.cardName}」標記為缺少卡牌 (Wanted)`;
                  break;
                case "wanted_off":
                  actionBadge = "取消缺卡";
                  actionClass = "bg-white text-[#023047] border border-[#023047]";
                  detailText = `取消了 [${log.targetUserName}] 「${log.cardName}」的缺少標記`;
                  break;
                case "exchange":
                  actionBadge = "卡牌交易";
                  actionClass = "bg-[#FFB703] text-[#023047] border border-[#023047]";
                  detailText = `與好友執行了卡片贈送或交換：${log.cardName || "交易校準已生效"}`;
                  break;
                case "friend_add":
                  actionBadge = "新聯好友";
                  actionClass = "bg-[#8ECAE6] text-[#023047] border border-[#023047]";
                  detailText = `發起好友成功將 [${log.targetUserName}] 加入聯絡簿中`;
                  break;
                case "friend_remove":
                  actionBadge = "移除好友";
                  actionClass = "bg-gray-100 text-gray-700 border border-gray-400";
                  detailText = `解除了與好友 [${log.targetUserName}] 的聯絡簿名單關係`;
                  break;
              }

              return (
                <div key={log.id} className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs hover:bg-white transition-colors">
                  <div className="flex items-start md:items-center gap-2.5 min-w-0">
                    <span className={`text-[9px] px-2 py-0.5 rounded-full font-black uppercase tracking-wider shrink-0 ${actionClass}`}>
                      {actionBadge}
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold text-[#023047]">
                        <span className="text-[#FB8500] font-black">{log.operatorName}</span> (ID: @{log.operatorId}) {detailText}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 text-[#023047]/55 text-[10px] self-end md:self-center font-bold">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>
                      {new Date(log.createdAt).toLocaleString("zh-TW", {
                        year: "numeric",
                        month: "2-digit",
                        day: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit"
                      })}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
}
