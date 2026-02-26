import type { Request, Response } from "express";
import { prisma } from "../../utils/prisma.js";
import { AppError } from "../../utils/https.js";


export async function createReview(req: Request, res: Response) {
const reviewerId = req.user!.id;
const { spaceId, rating, comment } = req.body as { spaceId: string; rating: number; comment?: string };


// 同一使用者對同一車位僅能評一次（schema 已設唯一鍵）
const dup = await prisma.review.findFirst({ where: { reviewerId, reviewedSpaceId: spaceId } });
if (dup) throw new AppError(400, "You have already reviewed this space");


const review = await prisma.review.create({ data: { reviewerId, reviewedSpaceId: spaceId, rating, comment: comment ?? null } });
res.status(201).json(review);
}