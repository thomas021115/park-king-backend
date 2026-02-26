import cron from "node-cron";
import { fetchAndSaveBasicInfo } from "../services/parking-lot/basicInfo.js";
import { updateRealtimeData } from "../services/parking-lot/realtimeInfo.js";

// --- 【排程時間定義】 ---

// 1. 基本資訊排程 (低頻率：每天凌晨 12:30 和 12:30)
// 由於基本資訊（費率、地址）變動頻率極低，每天更新一、兩次即可。
// Cron 格式: minute hour day-of-month month day-of-week
const BASIC_INFO_SCHEDULE = "30 0,12 * * *";

// 2. 即時資訊排程 (高頻率：每隔 x 分鐘)
const REFRESH_RATE = 5;
const REALTIME_INFO_SCHEDULE = `*/${REFRESH_RATE} * * * *`;

/**
 * 啟動應用程式內所有定義好的定時排程任務。
 */
export function startAllCronJobs() {
  console.log("--- 排程系統啟動中 ---");

  // 排程一：基本資訊同步 (MySQL)
  cron.schedule(
    BASIC_INFO_SCHEDULE,
    async () => {
      console.log("--- [CRON] 觸發：基本資訊每日同步 ---");
      await fetchAndSaveBasicInfo();
    },
    {
      timezone: "Asia/Taipei", // 設定時區，確保在正確的當地時間執行
    }
  );

  // 排程二：即時剩餘車位同步 (Redis)
  cron.schedule(
    REALTIME_INFO_SCHEDULE,
    async () => {
      console.log(`--- [CRON] 觸發：即時資訊 ${REFRESH_RATE} 分鐘同步 ---`);
      const success = await updateRealtimeData();
      if (!success) {
        // 如果返回 false (因 Redis 斷線重連失敗或 API 錯誤)
        console.warn(
          `⚠️ [CRON] 任務失敗：即時資訊同步。請檢查日誌和 Redis 狀態。`
        );
      }
    },
    {
      timezone: "Asia/Taipei",
    }
  );

  console.log(`✅ 排程設定：基本資訊 (MySQL) Cron: ${BASIC_INFO_SCHEDULE}`);
  console.log(
    `✅ 排程設定：即時資訊 (Redis) 每 ${REFRESH_RATE} 分鐘更新 (Cron: ${REALTIME_INFO_SCHEDULE})`
  );
}
