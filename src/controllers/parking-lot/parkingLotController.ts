import type { Request, Response } from "express";
// 導入服務層
import prisma, {
  getParkingLotsDataInBounds,
} from "../../services/parking-lot/basicInfo.js";
import { getRealtimeData } from "../../services/parking-lot/realtimeInfo.js";
import { connectRedis } from "../../services/redisService.js";

// --- 1. 獲取所有停車場基本資訊 (Controller) ---
export async function getBasicInfo(req: Request, res: Response) {
  try {
    const parkingLots = await prisma.taipeiParkingLot.findMany({
      orderBy: { id: "asc" },
      include: {
        fares: true,
      },
    });
    // Controller 負責發送最終回應
    res.json(parkingLots);
  } catch (error) {
    console.error("❌ Error fetching basic info:", error);
    res.status(500).json({ message: "Error fetching basic info from MySQL." });
  }
}

// --- 2. 獲取單一停車場即時資訊 (Controller) ---
export async function getRealtimeInfo(req: Request, res: Response) {
  const { parkId } = req.params;

  // Controller 處理 HTTP 協議細節 (如 400 Bad Request)
  if (!parkId) {
    return res.status(400).json({ message: "Missing parkId parameter." });
  }

  try {
    // Controller 協調基礎設施連線
    await connectRedis();

    // 呼叫服務層獲取數據
    const realtimeData = await getRealtimeData(parkId);

    if (realtimeData) {
      res.json(realtimeData);
    } else {
      // 處理快取 Miss 情況，返回 408
      res.status(408).json({
        message: "即時數據不在快取中或已過期。請等待下次排程更新。",
        parkId: parkId,
        suggestion: "數據通常會在 10 分鐘內更新。",
      });
    }
  } catch (error) {
    console.error(`❌ Error fetching realtime data for ${parkId}:`, error);
    res
      .status(500)
      .json({ message: "Error fetching realtime data from Redis." });
  }
}

// --- 3. 獲取地圖邊界內停車場 (Controller) ---
export async function getParkingLotsInBounds(req: Request, res: Response) {
  try {
    // 1. 從 Query 參數中擷取邊界框資訊
    const { north, south, east, west, filter } = req.query;
    let parkingFilter: any = {};

    // --- A. 處理 filter 參數的解析和驗證 ---
    if (filter) {
      // 檢查 filter 是否存在 (非 undefined 或 null)
      if (typeof filter !== "string") {
        // 處理 filter 是一個陣列 (重複參數) 等非預期情況
        return res
          .status(400)
          .json({ error: "Invalid 'filter' parameter type." });
      }

      try {
        parkingFilter = JSON.parse(filter);
      } catch (parseError) {
        // 如果 JSON 格式錯誤，返回 400 Bad Request
        console.error(
          "🚨 Filter 參數解析失敗 (無效 JSON):",
          filter,
          parseError
        );
        return res.status(400).json({
          error: "Invalid parameters.",
          message: "The 'filter' parameter must be a valid JSON string.",
        });
      }
    }

    // 2. 參數驗證與轉換
    const bounds = {
      north: parseFloat(north as string),
      south: parseFloat(south as string),
      east: parseFloat(east as string),
      west: parseFloat(west as string),
    };

    if (
      Object.values(bounds).some(isNaN) || // 檢查是否都是數字
      bounds.north <= bounds.south // 確保北緯 (最大) > 南緯 (最小)
    ) {
      return res.status(400).json({
        error: "Invalid parameters.",
        message:
          "Please provide valid 'north', 'south', 'east', and 'west' coordinates.",
      });
    }

    // 3. 調用服務層核心邏輯
    const data = await getParkingLotsDataInBounds(
      bounds.north,
      bounds.south,
      bounds.east,
      bounds.west,
      parkingFilter
    );

    // 4. 返回數據
    return res.json({
      count: data.length,
      data: data,
    });
  } catch (error) {
    console.error("❌ 獲取邊界內停車場失敗:", error);
    return res.status(500).json({ error: "Server error during bounds query." });
  }
}
