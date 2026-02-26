import { Router } from "express";
import { z } from "zod";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/https.js";
import { jwtRequired } from "../../middleware/auth.js";
import { listMyVehicles, createVehicle } from "../../controllers/PersonalSpace/vehicles.controller.js";


const router: Router = Router();


router.get("/me", jwtRequired, asyncHandler(listMyVehicles));


router.post(
"/",
jwtRequired,
validate({ body: z.object({ plateNumber: z.string().min(1), photo: z.string().url().optional() }) }),
asyncHandler(createVehicle)
);


export default router;