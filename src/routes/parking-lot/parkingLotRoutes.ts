import { Router } from "express";
// 導入 Controller 函式
import {
  getBasicInfo,
  getRealtimeInfo,
  getParkingLotsInBounds,
} from "../../controllers/parking-lot/parkingLotController.js";

const router: Router = Router();

// --- 1. 基本資訊路由 ---
// GET /api/parking_lots
router.get("/", getBasicInfo);

// --- 2. 即時資訊路由 ---
// GET /api/parking_lots/:parkId/realtime
router.get("/:parkId/realtime", getRealtimeInfo);

// --- 3. 地圖邊界查詢路由 ---
// GET /api/parking_lots/in_bounds?north={...}&south={...}&east={...}&west={...}
router.get("/in_bounds", getParkingLotsInBounds);

export default router;
