import { createClient, type RedisClientType } from "redis";

// --- 1. 客戶端初始化與狀態管理 ---
// 統一配置
const config = {
  url: `redis://${process.env.REDIS_HOST || "127.0.0.1"}:${
    process.env.REDIS_PORT || "6379"
  }`,
};

// 立即創建客戶端實例，使用類型斷言確保正確的屬性
const redisClient = createClient(config) as RedisClientType;
let isRedisConnected: boolean = false; // 🆕 狀態追蹤

// 設置運行時錯誤處理：任何錯誤發生時，標記為斷線
redisClient.on("error", (error) => {
  console.error("❌ Redis Client Error (Runtime):", error);
  isRedisConnected = false;
});

redisClient.on("connect", () => {
  // 客戶端連線成功時觸發（包括初始連線和自動重連成功）
  isRedisConnected = true;
});

// --- 2. 連線控制函式 ---
/**
 * ⚡️ 僅用於應用程式啟動時，嘗試建立初始連線。
 * 如果連線失敗，會拋出錯誤供 initializer.ts 捕獲。
 */
export async function connectRedis() {
  if (redisClient.isOpen) return;

  try {
    await redisClient.connect();
    isRedisConnected = true;
  } catch (error) {
    isRedisConnected = false;
    // 注意：這裡拋出的錯誤只代表「初始連線失敗」，但客戶端會繼續在背景重試！
    throw error; // 啟動失敗時，讓錯誤拋出
  }
}

/**
 * 🔄 運行時重連機制：排程任務會呼叫此函式來嘗試恢復連線。
 * @returns {boolean} 連線成功返回 true，失敗返回 false。
 */

/**
 * 🚀 安全地獲取 Redis 客戶端實例。如果未連線，返回 null (同步操作)。
 */
export function getRedisClient(): RedisClientType | null {
  if (!isRedisConnected || !redisClient.isOpen) {
    return null;
  }
  return redisClient;
}

// --- 3. 業務操作函式 ---
/**
 * 【基礎操作】從 Redis 獲取 JSON 格式數據。
 * @param key 完整的 Redis Key
 * @returns 數據 (JSON 格式)
 */
export async function getJsonData(key: string) {
  const client = getRedisClient();
  if (!client) {
    return null; // 連線失敗，返回 null
  }
  const data = await client.get(key);
  return data ? JSON.parse(data) : null;
}
