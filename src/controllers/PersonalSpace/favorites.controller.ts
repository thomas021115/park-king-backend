import type { Request, Response } from "express";
import { prisma } from "../../utils/prisma.js";


export async function toggleFavorite(req: Request, res: Response) {
const userId = req.user!.id;
const { spaceId } = req.body as { spaceId: string };


const found = await prisma.favoriteSpace.findUnique({ where: { userId_spaceId: { userId, spaceId } } });
if (found) {
await prisma.favoriteSpace.delete({ where: { userId_spaceId: { userId, spaceId } } });
return res.json({ ok: true, action: "removed" });
}
await prisma.favoriteSpace.create({ data: { userId, spaceId } });
res.json({ ok: true, action: "added" });
}


export async function listFavorites(req: Request, res: Response) {
const userId = req.user!.id;
const list = await prisma.favoriteSpace.findMany({
where: { userId },
include: { space: true },
});
res.json(list.map(x => x.space));
}