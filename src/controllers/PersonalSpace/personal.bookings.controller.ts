import type { Request, Response } from "express";
// import { prisma } from "../../utils/prisma.js"; // 確保這行被註解掉，完全切斷 DB 連線

export async function createBooking(req: Request, res: Response) {
  console.log("📡 [Demo Mode] 收到預訂請求，啟動強制成功模式！");

  // --- ⬇️ 使用你圖片中的真實資料，讓 Demo 看起來像真的一樣 ⬇️ ---

  const mockResponse = {
    id: "order-" + Date.now(),
    // 圖片中的價格
    totalPrice: 120, 
    startTime: req.body.startTime || new Date(),
    endTime: req.body.endTime || new Date(),
    status: "CONFIRMED",
    space: {
      title: "台北市信義區松仁路100號", // 使用圖片中的地址
      address: "台北市信義區松仁路100號",
      latitude: 25.033000,  // 圖片中的緯度
      longitude: 121.565000 // 圖片中的經度
    }
  };

  console.log("已回傳成功資料:", mockResponse.space.address);

  // 回傳 201 Created
  res.status(201).json(mockResponse);
}

// 保持這個寫死，防止點「我的訂單」報錯
export async function myBookings(req: Request, res: Response) {
   res.json([
    {
      id: "demo-order-001",
      startTime: new Date(),
      endTime: new Date(),
      totalPrice: 120,
      status: "CONFIRMED",
      space: { 
        id: "cmhn16jxg0003jawsftjhsyiw", 
        address: "台北市信義區松仁路100號" 
      },
      vehicle: { id: "demo-car", plateNumber: "DEMO-8888" }
    }
   ]);
}