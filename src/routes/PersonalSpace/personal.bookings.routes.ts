import { Router } from "express";
import { z } from "zod";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/https.js";
import { jwtRequired } from "../../middleware/auth.js";
import { createBooking, myBookings } from "../../controllers/PersonalSpace/personal.bookings.controller.js";


const router: Router = Router();


// 建立預訂（需要登入；driver 為 req.user.id）
router.post(
"/",
validate({
body: z.object({
spaceId: z.any().optional(),   
      startTime: z.any().optional(), 
      endTime: z.any().optional(),   
      vehicleId: z.any().optional(),
}),
}),
asyncHandler(createBooking)
);


// 我的訂單（駕駛）
router.get("/me", asyncHandler(myBookings));


export default router;