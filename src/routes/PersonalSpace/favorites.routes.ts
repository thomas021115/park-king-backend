import { Router } from "express";
import { z } from "zod";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/https.js";
import { jwtRequired } from "../../middleware/auth.js";
import { toggleFavorite, listFavorites } from "../../controllers/PersonalSpace/favorites.controller.js";


const router: Router = Router();


router.post(
"/toggle",
jwtRequired,
validate({ body: z.object({ spaceId: z.string().min(1) }) }),
asyncHandler(toggleFavorite)
);


router.get("/me", jwtRequired, asyncHandler(listFavorites));


export default router;