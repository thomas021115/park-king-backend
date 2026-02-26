import type { Request, Response } from "express";
import { prisma } from "../../utils/prisma.js";


export async function listMyVehicles(req: Request, res: Response) {
const userId = req.user!.id;
const list = await prisma.vehicle.findMany({ where: { ownerId: userId }, orderBy: { createdAt: "desc" } });
res.json(list);
}


export async function createVehicle(req: Request, res: Response) {
const userId = req.user!.id;
const { plateNumber, photo } = req.body;
const created = await prisma.vehicle.create({ data: { ownerId: userId, plateNumber, photo } });
res.status(201).json(created);
}