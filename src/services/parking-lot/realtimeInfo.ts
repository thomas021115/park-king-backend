import axios from "axios";
import { getJsonData, getRedisClient } from "../redisService.js";
import { getAllValidParkIds } from "./basicInfo.js";

// 【業務常數定義】
const REDIS_KEY_PREFIX = "parking:realtime:";
const REALTIME_TTL_SECONDS = 600; // 10 分鐘 TTL

const REMAINING_DATA_API =
  "https://www.ttcx.dot.gov.taipei/cpt/api/ParkingRemainingData?$format=json&$token=iXE5sPCXMfpjgcucMrWcQd6FbJlAJqQsrAAqCHGSCg8";

interface RealtimeApiItem {
  id: string; // <-- 將 ParkID 改為 id
  availableCar: number; // <-- 將 AvailableCar 改為 availableCar
  availableMotor: number;
  availableBus: number;
  spotInfos: any[];
  srcUpdateTime: string;
  updateTime: string; // <-- 將 UpdateTime 改為 updateTime
  infoTime: string;
  infoDate: string;
}

/**
 * 獲取全部即時數據，並僅將存在於 MySQL 基本資料的數據寫入 Redis。
 */
export async function updateRealtimeData(): Promise<boolean> {
  console.log("--- 開始同步即時剩餘車位資訊 (Redis) ---");
  const redisClient = getRedisClient(); // 獲取當前客戶端實例

  // 🚨 僅檢查：如果客戶端不可用，則安全退出，等待內建重連成功
  if (!redisClient) {
    console.warn("⚠️ Redis 客戶端未連線或連線中，跳過本次即時數據同步。");
    return false;
  }

  try {
    // 確保過濾邏輯能使用，假設 basicInfo.ts 會處理其自身的錯誤
    const validParkIds = await getAllValidParkIds();
    if (validParkIds.size === 0) {
      console.warn("⚠️ MySQL 基本資料庫中無停車場數據，請先執行基本資料同步。");
      return false;
    }

    const response = await axios.get<RealtimeApiItem[]>(REMAINING_DATA_API);
    const allRealtimeData = response.data;

    const multi = redisClient.multi();
    let updatedCount = 0;

    for (const item of allRealtimeData) {
      const parkId = item.id;
      if (validParkIds.has(parkId)) {
        const key = `${REDIS_KEY_PREFIX}${parkId}`;

        multi.set(
          key,
          JSON.stringify({
            remainingSpaces: item.availableCar,
            updateTime: item.updateTime,
          }),
          {
            EX: REALTIME_TTL_SECONDS,
          }
        );

        updatedCount++;
      }
    }

    await multi.exec();
    console.log(
      `✅ 即時剩餘車位資料更新完成。寫入 Redis 筆數: ${updatedCount} / 總筆數: ${allRealtimeData.length}`
    );
    return true;
  } catch (error) {
    console.error(
      "❌ 獲取或儲存即時資訊失敗:",
      error instanceof Error ? error.message : error
    );
    return false;
  }
}

/**
 * 從 Redis 獲取單一停車場即時資訊。
 */
export async function getRealtimeData(parkId: string) {
  const key = `${REDIS_KEY_PREFIX}${parkId}`;
  return getJsonData(key); // 使用基礎服務 (redisService.ts)
}

/**
 * 🆕【批次操作】從 Redis 獲取多個停車場的即時資訊 (MGET)。
 * @param parkIds 要查詢的停車場 ID 列表。
 * @returns 包含即時數據的陣列。
 */
export async function getBatchRealtimeData(parkIds: string[]): Promise<any[]> {
  const redisClient = getRedisClient();

  // 容錯檢查
  if (!redisClient) {
    console.warn("⚠️ Redis 離線，批次查詢跳過，返回空數據。");
    return parkIds.map(() => null);
  }

  try {
    // 1. 構建 Redis Key 列表
    const keys = parkIds.map((id) => `${REDIS_KEY_PREFIX}${id}`);

    // 2. 執行 MGET 命令
    const results = await redisClient.mGet(keys);

    // 3. 解析 JSON 數據
    return results.map((data) => {
      if (data) {
        try {
          return JSON.parse(data);
        } catch (e) {
          console.error("Redis 批次查詢：解析 JSON 失敗", data);
          return null;
        }
      }
      return null;
    });
  } catch (error) {
    console.error("❌ Redis 批次查詢失敗:", error);
    return parkIds.map(() => null);
  }
}

/**
 * 供前端手動更新 API 使用：強制觸發全局更新並獲取特定 ID 數據。
 */
export async function forceUpdateAndGetRealtimeData(parkId: string) {
  const validParkIds = await getAllValidParkIds();
  if (!validParkIds.has(parkId)) {
    throw new Error("Parking lot basic information not found.");
  }

  const success = await updateRealtimeData();

  if (!success) {
    return null;
  }

  return getRealtimeData(parkId);
}
