// 檔案：src/routes/api.ts

import { Router } from "express";
// 導入我們即將建立的其他路由檔案
import personalSpacesRouter from "./PersonalSpace/personal.spaces.routes.js";
import personalBookingsRouter from "./PersonalSpace/personal.bookings.routes.js";
import vehiclesRouter from "./PersonalSpace/vehicles.routes.js";
import favoritesRouter from "./PersonalSpace/favorites.routes.js";
import reviewsRouter from "./PersonalSpace/reviews.routes.js";
import user from "./oldliu/login.js";
import parkingLotRoutes from "./parking-lot/parkingLotRoutes.js";

const api: Router = Router();
// 建立一個新的 Router 實例

// 將 specific 路由掛載到 api router 上
//
// 例如：
// /api/personal/spaces/* 會由 personalSpacesRouter 處理
api.use("/personal/spaces", personalSpacesRouter);
// /api/personal/bookings/* 會由 personalBookingsRouter 處理
api.use("/personal/bookings", personalBookingsRouter);
// /api/vehicles/* 會由 vehiclesRouter 處理
api.use("/vehicles", vehiclesRouter);
// /api/favorites/* 會由 favoritesRouter 處理
api.use("/favorites", favoritesRouter);
// /api/reviews/* 會由 reviewsRouter 處理
api.use("/reviews", reviewsRouter);
//  會員登入
api.use("/user", user);
// /api/parking_lots 停車場資訊路由
api.use("/parking_lots", parkingLotRoutes);

// 導出這個 "總機"
export default api;
