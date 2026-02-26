import { connectRedis } from "../services/redisService.js";
import { fetchAndSaveBasicInfo } from "../services/parking-lot/basicInfo.js";
import { startAllCronJobs } from "../cron/scheduler.js";
import { updateRealtimeData } from "../services/parking-lot/realtimeInfo.js";

/**
 * 集中管理所有伺服器啟動時必須執行的初始化任務。
 * @returns {Promise<void>}
 */
export async function initializeServer() {
  console.log("--- 服務啟動初始化開始 ---");

  // --- 1. 核心依賴：MySQL 數據同步 (致命性錯誤) ---
  try {
    await fetchAndSaveBasicInfo();
    console.log("✅ 停車場基本資訊初次同步完成 (MySQL)。");
  } catch (error) {
    console.error("❌ 致命錯誤：MySQL或基本數據同步失敗！", error);
    // 拋出錯誤，讓 index.ts 捕獲並執行 process.exit(1)
    throw new Error("Server Core Initialization Failed: MySQL/Data");
  }

  // --- 2. 優化依賴：Redis 緩存及即時數據 (非致命性錯誤/容錯) ---
  try {
    // 嘗試連線 Redis
    await connectRedis();
    console.log("✅ Redis 服務初始化成功。");

    // 成功連線後，執行初次數據寫入和排程啟動
    await updateRealtimeData();
    console.log("✅ 停車場即時數據初次同步至 Redis 完成。");

    startAllCronJobs();
    console.log("✅ 排程系統啟動成功。");
  } catch (redisErr) {
    // 捕獲 Redis 連線或寫入失敗，只警告，讓服務繼續運行
    console.error(
      "⚠️ WARN: Redis 服務連線/初始化失敗。即時查詢將無法提供服務。",
      redisErr
    );
    // 不 throw 錯誤，保證 Express 服務能夠監聽端口。
  }

  console.log("--- 服務啟動初始化完成 ---");
}
