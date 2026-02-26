import axios from "axios";
// 導入單例 Prisma 客戶端，避免熱重載連線池耗盡
import { prisma } from "../../utils/prisma.js";
import { Prisma } from "@/src/generated/prisma/index.js";
// 導入批次查詢函式
import { getBatchRealtimeData } from "./realtimeInfo.js";

const BASIC_INFO_API =
  "https://www.ttcx.dot.gov.taipei/cpt/api/OutsideTheRoadsideBasicMaster?$format=json&$token=iXE5sPCXMfpjgcucMrWcQd6FbJlAJqQsrAAqCHGSCg8";

// 介面定義 (與您提供的結構相符)
// ----------------------------------------------------

export interface FareApiItem {
  dateType: string;
  period: string;
  fare: number; // 注意：根據您的 model，這裡應該是 number
}

export interface BasicApiItem {
  id: string;
  area: string | null; // 根據 model，area 可能為 null
  name: string;
  address: string;
  lat: number;
  lon: number;
  totalCar: number;
  tel: string | null;
  payex: string | null;
  summary: string | null;
  serviceTime: string | null;
  pregnancyFirst: number | null; // 根據 model，可能為 null
  handicapFirst: number | null; // 根據 model，可能為 null
  distance: number;
  fareInfo: FareApiItem[];
}

interface ParkingFilter {
  area?: string;
  pregnancy?: string;
  handicap?: string;
}

// 原始查詢結果類型 (RawQueryResult)
type RawQueryResult = Omit<
  BasicApiItem,
  | "fareInfo"
  | "lat"
  | "lon"
  | "totalCar"
  | "pregnancyFirst"
  | "handicapFirst"
  | "distance"
> & {
  // DB 原始欄位名 (Decimal 類型)
  lat: string;
  lon: string;

  // Int 類型，MySQL 可能回傳 string 或 number
  totalCar: number;
  pregnancyFirst: number | null;
  handicapFirst: number | null;
  distance: number;

  // Fares 相關欄位
  fare_dateType: string | null;
  fare_period: string | null;
  fare_fare: number | null; // 注意：Fare 欄位為 Int，所以這裡預計是 number | null
};

/**
 * 格式化數字為千分位格式 (e.g., 6200 -> 6,200)
 * @param num 待格式化的數字 (字串或數字)
 * @returns 千分位字串
 */
function formatNumberWithCommas(num: string | number): string {
  // 將輸入轉為字串並移除所有非數字字符，然後轉換為數字
  const numStr = String(num).replace(/[^\d]/g, "");
  if (!numStr) return "";

  // 使用正規表達式在千位數後插入逗號
  return numStr.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * 格式化 payex 欄位中的數字，將數字部分轉為千分位格式。
 * @param payexText 原始 payex 文本 (e.g., "月租 全日6200元")
 * @returns 格式化後的文本 (e.g., "月租 全日6,200元")
 */
function formatPayexText(payexText: string | null): string | null {
  if (!payexText) return null;

  // 匹配文本中連續的數字 (假設是價格)
  // 📢 Regex: /(\d+[\d,，\s]*) 確保匹配到 9，000 這種結構
  return payexText.replace(/(\d+[\d,，\s]*)/g, (match) => {
    // 1. 清理：移除匹配到的數值串中的所有分隔符，只保留數字。
    //    (e.g., "9，000" -> "9000")
    const cleanedNumber = match.replace(/[^\d]/g, "");

    // 2. 判斷：只有當數字總長度 >= 4 位數時才格式化 (排除 50, 60 等小數字)
    if (cleanedNumber.length >= 4) {
      // 3. 格式化：對乾淨的數字進行標準的 ASCII 千分位格式化
      return formatNumberWithCommas(cleanedNumber);
    }

    // 4. 保持原狀：如果少於四位數，返回原始匹配的字串 (e.g., "50")
    return match;
  });
}

/**
 * 獲取停車場基本資訊並存入/更新 MySQL (使用 Transaction 邏輯)。
 */
export async function fetchAndSaveBasicInfo() {
  console.log("--- 開始同步停車場基本資訊 (MySQL) ---");
  try {
    const response = await axios.get<BasicApiItem[]>(BASIC_INFO_API);
    const data = response.data;

    const transactionOperations: any[] = [];

    data.forEach((item) => {
      const parkingId = item.id;
      const formattedPayex = formatPayexText(item.payex);
      // --- 1. Upsert 基本資訊 (TaipeiParkingLot) ---
      const upsertLot = prisma.taipeiParkingLot.upsert({
        where: { id: parkingId },
        update: {
          name: item.name,
          area: item.area,
          totalCar: item.totalCar,
          address: item.address,
          // 注意：Prisma 對 Decimal 型別，建議傳入 string
          lat: item.lat.toString(),
          lon: item.lon.toString(),
          tel: item.tel,
          payEx: formattedPayex,
          summary: item.summary,
          serviceTime: item.serviceTime,
          pregnancyFirst: item.pregnancyFirst,
          handicapFirst: item.handicapFirst,
        },
        create: {
          id: parkingId,
          name: item.name,
          area: item.area,
          totalCar: item.totalCar,
          address: item.address,
          lat: item.lat.toString(),
          lon: item.lon.toString(),
          tel: item.tel,
          payEx: formattedPayex,
          summary: item.summary,
          serviceTime: item.serviceTime,
          pregnancyFirst: item.pregnancyFirst,
          handicapFirst: item.handicapFirst,
        },
      });
      transactionOperations.push(upsertLot);

      // --- 2. 處理結構化費率 (ParkingFare) ---
      if (item.fareInfo && item.fareInfo.length > 0) {
        // a) 刪除舊的費率紀錄
        const deleteFares = prisma.parkingFare.deleteMany({
          where: { parkingLotId: parkingId },
        });
        transactionOperations.push(deleteFares);

        // b) 創建新的費率紀錄
        const createFares = prisma.parkingFare.createMany({
          data: item.fareInfo.map((fare) => ({
            parkingLotId: parkingId,
            dateType: fare.dateType,
            period: fare.period,
            fare: fare.fare,
          })),
          skipDuplicates: true,
        });
        transactionOperations.push(createFares);
      }
    });

    // 執行 Transaction，確保原子性
    await prisma.$transaction(transactionOperations);

    console.log(`✅ 停車場基本資訊及費率更新完成，共 ${data.length} 筆。`);
  } catch (error) {
    console.error(
      "❌ 獲取或儲存基本資訊失敗:",
      error instanceof Error ? error.message : error
    );
  }
}

/**
 * 獲取所有有效的 ParkID 列表 (供 realtimeInfo 使用)。
 */
export async function getAllValidParkIds(): Promise<Set<string>> {
  const basicParks = await prisma.taipeiParkingLot.findMany({
    select: { id: true },
  });
  return new Set(basicParks.map((p) => p.id));
}

/**
 * 🆕【DB 查詢層】使用 Bounding Box (邊界框) 從 MySQL 查詢範圍內的停車場。
 * @param north 北邊緯度 (最大緯度)。
 * @param south 南邊緯度 (最小緯度)。
 * @param east 東邊經度 (最大經度)。
 * @param west 西邊經度 (最小經度)。
 */
export async function getParkingLotsInBounds(
  north: number,
  south: number,
  east: number,
  west: number
) {
  // 使用 Prisma 的 findMany 搭配 where 條件進行邊界框查詢
  return prisma.taipeiParkingLot.findMany({
    where: {
      // 緯度 (lat) 必須在 South (最小) 和 North (最大) 之間
      lat: {
        // lat 字段在 DB 中為 string/Decimal，Prisma 會處理比較
        gte: south.toString(),
        lte: north.toString(),
      },
      // 經度 (lon) 必須在 West (最小) 和 East (最大) 之間
      lon: {
        gte: west.toString(),
        lte: east.toString(),
      },
    },
    select: {
      id: true,
      name: true,
      area: true,
      address: true,
      lat: true,
      lon: true,
      totalCar: true,
      serviceTime: true,
      payEx: true,
      summary: true,
      tel: true,
      fares: {
        select: {
          dateType: true,
          period: true,
          fare: true,
        },
      },
    },
    // 由於不再有距離計算，不需要 order by
  });
}

export async function getParkingLotsInBounds2(
  north: number,
  south: number,
  east: number,
  west: number,
  filter?: ParkingFilter
): Promise<BasicApiItem[]> {
  const centerLat = (north + south) / 2;
  const centerLon = (east + west) / 2;

  // 使用一個陣列來收集所有 WHERE 條件的 Prisma.sql 片段
  const whereSqlClauses: any[] = []; // 使用 any[] 容納 Prisma.sql 類型

  // 1. 邊界框條件 (使用 Prisma.sql 處理參數)
  whereSqlClauses.push(
    Prisma.sql`CAST(t.\`latitude\` AS DECIMAL(10, 6)) >= ${south}`
  );
  whereSqlClauses.push(
    Prisma.sql`CAST(t.\`latitude\` AS DECIMAL(10, 6)) <= ${north}`
  );
  whereSqlClauses.push(
    Prisma.sql`CAST(t.\`longitude\` AS DECIMAL(10, 6)) >= ${west}`
  );
  whereSqlClauses.push(
    Prisma.sql`CAST(t.\`longitude\` AS DECIMAL(10, 6)) <= ${east}`
  );

  // 2. 篩選條件
  if (filter?.area) {
    whereSqlClauses.push(Prisma.sql`t.\`area\` = ${filter.area}`);
  }
  // 由於 handicap 和 pregnancy 似乎是布林值或簡單存在性檢查，
  // 假設它們在 DB 中是布林欄位，並且篩選是基於 '有' 這些車位。
  if (filter?.pregnancy) {
    // 假設您想篩選 't."pregnancyFirst" 為 true/1' 的記錄
    whereSqlClauses.push(Prisma.sql`t.\`pregnancyFirst\` = 1`);
  }
  if (filter?.handicap) {
    // 假設您想篩選 't."handicapFirst" 為 true/1' 的記錄
    whereSqlClauses.push(Prisma.sql`t.\`handicapFirst\` = 1`);
  }

  // 組合 WHERE 子句
  let whereSql;
  if (whereSqlClauses.length > 0) {
    // 使用 Prisma.join 來安全地用 ' AND ' 連接 SQL 片段
    whereSql = Prisma.sql`WHERE ${Prisma.join(whereSqlClauses, " AND ")}`;
  } else {
    whereSql = Prisma.sql``; // 空的 Prisma.sql 片段
  }
  // 3. 距離計算的 SQL 片段 (直接將參數放在模板中)
  const distanceFormulaSql = Prisma.sql`
    (
      ST_Distance_Sphere(
        POINT(CAST(t.\`longitude\` AS DECIMAL(10, 6)), CAST(t.\`latitude\` AS DECIMAL(10, 6))),
        POINT(${centerLon}, ${centerLat})
      ) / 1000
    ) AS distance
`;
  // 4. 執行包含 JOIN 的原生查詢
  // 注意：現在 distanceFormulaSql 和 whereSql 已經是 Prisma.sql 片段，
  // 並且它們內部的參數已經被 Prisma 正確處理。
  const query = Prisma.sql`
    SELECT
      t.\`id\`, t.\`name\`, t.\`area\`, t.\`address\`, 
      t.\`latitude\` AS lat, t.\`longitude\` AS lon,
      t.\`totalCar\`, 
      t.\`tel\`, t.\`summary\`, t.\`serviceTime\`,
      t.\`pregnancyFirst\`, t.\`handicapFirst\`,
      t.\`payExDescription\` AS payex, 
      f.\`dateType\` AS fare_dateType,
      f.\`period\` AS fare_period,
      f.\`fare\` AS fare_fare,
      ${distanceFormulaSql}
    FROM 
      \`parking_lot_basic\` AS t  
    LEFT JOIN
      \`parking_lot_fares\` AS f ON t.\`id\` = f.\`parkingLotId\`
    ${whereSql}
    ORDER BY 
      distance ASC, t.\`id\`, f.\`dateType\`; 
`;
  let rawLots: RawQueryResult[];

  try {
    // 由於所有的參數都已在 `Prisma.sql` 模板中處理，`$queryRaw` 只需傳遞 `query`
    rawLots = await prisma.$queryRaw<RawQueryResult[]>(query);
  } catch (error) {
    console.error("❌ Error executing raw query:", error);
    throw new Error("Failed to fetch parking lots from database.");
  }
  // 5. 後處理：將 JOIN 得到的重複數據合併
  const mergedResults: Record<string, BasicApiItem> = {};

  for (const row of rawLots) {
    const lotId = row.id;
    if (!lotId) continue;

    if (!mergedResults[lotId]) {
      // 第一次遇到這個停車場：初始化 BasicApiItem
      const { fare_dateType, fare_period, fare_fare, lat, lon, ...lotData } =
        row;

      // 處理 lat/lon 轉換為 number
      const numberLat = parseFloat(lat);
      const numberLon = parseFloat(lon);

      mergedResults[lotId] = {
        ...lotData,
        lat: numberLat,
        lon: numberLon,
        fareInfo: [], // 初始化 fareInfo 陣列
      } as BasicApiItem;
    }

    // 檢查是否有費率：使用 fare_dateType 判斷
    if (row.fare_dateType !== null && row.fare_fare !== null) {
      mergedResults[lotId].fareInfo.push({
        dateType: row.fare_dateType!,
        period: row.fare_period!,
        fare: row.fare_fare!, // fare 應為 number
      });
    }
  }

  return Object.values(mergedResults);
}

/**
 * 🆕【業務邏輯層】查詢地圖邊界內停車場的 '基本資訊' 與 '即時車位資訊' (合併 MySQL 和 Redis)。
 * @param north 北邊緯度。
 * @param south 南邊緯度。
 * @param east 東邊經度。
 * @param west 西邊經度。
 */
export async function getParkingLotsDataInBounds(
  north: number,
  south: number,
  east: number,
  west: number,
  filter: ParkingFilter
) {
  // 1. 執行邊界框查詢，獲取範圍內的停車場列表
  const lotsInBounds: any[] = await getParkingLotsInBounds2(
    north,
    south,
    east,
    west,
    filter
  );

  if (lotsInBounds.length === 0) {
    return [];
  }

  // 2. 提取所有停車場 ID
  const parkIds = lotsInBounds.map((lot: any) => lot.id);

  // 3. 批次查詢 Redis 中的即時數據 (高效 MGET)
  const realtimeResults = await getBatchRealtimeData(parkIds);

  const realtimeMap = new Map<string, any>();
  parkIds.forEach((id, index) => {
    realtimeMap.set(id, realtimeResults[index]);
  });

  // 4. 合併數據 (Basic Info + Realtime Info)
  const combinedData = lotsInBounds.map((lot: any) => {
    const realtime = realtimeMap.get(lot.id);
    return {
      ...lot,
      // 將經緯度轉型為 float 供前端使用
      lat: parseFloat(lot.lat),
      lon: parseFloat(lot.lon),

      // 合併即時車位資訊，如果快取 Miss，則提供空數據
      realtime: realtime
        ? realtime
        : { remainingSpaces: null, updateTime: null },
    };
  });

  return combinedData;
}

// 導出 prisma 實例 (方便在路由層直接使用)
export default prisma;
