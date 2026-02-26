import { Router } from "express";
import { z } from "zod";
import { validate } from "../../middleware/validate.js";
import { asyncHandler } from "../../utils/https.js";
import { jwtRequired, requireRole } from "../../middleware/auth.js";
import { createSpace, addAvailability, listSpaces, getSpaceById } from "../../controllers/PersonalSpace/personal.spaces.controller.js";
import { prisma } from "../../utils/prisma.js";


const router: Router = Router();


// 公開：列表
router.get("/", asyncHandler(listSpaces));



// 公開：詳情
router.get(
"/:id",
validate({ params: z.object({ id: z.string().min(1) }) }),
asyncHandler(getSpaceById)
);


// 受保護：新增車位（SPACE_OWNER）
router.post(
"/",

validate({
body: z.object({
title: z.string().min(1),
address: z.string().min(1),
latitude: z.number(),
longitude: z.number(),
type: z.string().min(1),
hourlyRate: z.number().int().min(0),
description: z.string().default(""),
instructions: z.string().default(""),
photos: z.array(z.string()).default([]),
tags: z.array(z.string()).default([]),
status: z.enum(["AVAILABLE", "UNLISTED", "BLOCKED"]).optional(),
}),
}),
asyncHandler(createSpace)
);


// 受保護：新增可用時段（SPACE_OWNER + 自己的車位）
router.post(
"/:id/availability",
validate({
params: z.object({ id: z.string().min(1) }),
body: z.object({ startTime: z.coerce.date(), endTime: z.coerce.date() }),
}),
asyncHandler(addAvailability)
);

router.put(
  "/:id",

  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { instructions, description } = req.body;
    const updated = await prisma.personalParkingSpace.update({
      where: { id },
      data: { instructions, description },
    });
    res.json(updated);
  })
);



export default router;