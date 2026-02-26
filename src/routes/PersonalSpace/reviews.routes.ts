import { Router } from "express";
import { z } from "zod";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/https.js";
import { jwtRequired } from "../../middleware/auth.js";
import { createReview } from "../../controllers/PersonalSpace/reviews.controller.js";


const router: Router = Router();


router.post(
"/",
jwtRequired,
validate({ body: z.object({ spaceId: z.string().min(1), rating: z.number().int().min(1).max(5), comment: z.string().optional() }) }),
asyncHandler(createReview)
);


export default router;