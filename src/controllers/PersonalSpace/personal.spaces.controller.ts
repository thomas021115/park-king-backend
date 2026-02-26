import type { Request, Response } from "express";
import { prisma } from "../../utils/prisma.js";
import { AppError } from "../../utils/https.js";


export async function listSpaces(req: Request, res: Response) {
  const { q, lat, lng, radius, tags, startTime, endTime } = req.query as any;

  const where: any = { status: "AVAILABLE" };

  if (q) {
    where.OR = [
      { description: { contains: String(q) } },
      { address: { contains: String(q) } },
    ];
  }

  const spaces = await prisma.personalParkingSpace.findMany({
    where,
    select: {
      id: true,
      address: true,
      latitude: true,
      longitude: true,
      type: true,
      hourlyRate: true,
      status: true,
      photos: true,
      tags: true,
      description: true,  
      instructions: true, 
      reviews: true,
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  let filtered = spaces;

  // 若有 lat/lng/radius 則做近似距離過濾（Haversine）
  if (lat && lng && radius) {
    const R = 6371000; // meters
    const φA = Number(lat) * Math.PI / 180;
    const λA = Number(lng) * Math.PI / 180;

    filtered = filtered.filter((s) => {
      const φB = Number(s.latitude) * Math.PI / 180;
      const λB = Number(s.longitude) * Math.PI / 180;
      const dφ = φB - φA;
      const dλ = λB - λA;
      const a =
        Math.sin(dφ / 2) ** 2 +
        Math.cos(φA) * Math.cos(φB) * Math.sin(dλ / 2) ** 2;
      const d = 2 * R * Math.asin(Math.sqrt(a));
      return d <= Number(radius);
    });
  }

  // 若有 tags（以逗號分隔），做標籤過濾：只要有任一符合即可
if (tags) {
  const tagList = String(tags)
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  if (tagList.length) {
    filtered = filtered.filter((s) => {
      if (!Array.isArray(s.tags)) return false;

      // s.tags: JsonValue[] → 只留字串
      const tagValues = s.tags.filter(
        (v): v is string => typeof v === 'string'
      );

      return tagValues.some((t) => tagList.includes(t));
    });
  }
}

  // TODO: startTime / endTime 可以進一步搭配 availabilities + bookings 做時段過濾
  // 目前先接參數但不做實際時間判斷，避免邏輯過重。

  res.json(filtered);
}



export async function getSpaceById(req: Request, res: Response) {
  const { id } = req.params;

  // 這是關鍵：先擋 undefined
  if (!id) {
    throw new AppError(400, "Space id is required");
  }

  const space = await prisma.personalParkingSpace.findUnique({
    where: { id }, // 這裡的 id 現在一定是 string 了
    include: { availabilities: true, reviews: true },
  });

  if (!space) throw new AppError(404, "Space not found");
  res.json(space);
}


export async function createSpace(req: Request, res: Response) {
  // DEMO：先寫死一個存在的 User.id
  const ownerId = "user-1"; // 你去資料庫 User 表找一個 id 貼進來

  const {
    title,
    address,
    latitude,
    longitude,
    type,
    hourlyRate,
    description,
    instructions,
    photos,
    tags,
    status,
  } = req.body;

  const created = await prisma.personalParkingSpace.create({
    data: {
      ownerId,
      address,
      latitude,
      longitude,
      type,
      hourlyRate,
      description,
      instructions,
      photos,
      tags,
      status: status || "AVAILABLE",
    },
  });

  res.status(201).json(created);
}



export async function addAvailability(req: Request, res: Response) {
  const userId = req.user!.id;
  const { id } = req.params; // spaceId
  const { startTime, endTime } = req.body;

  // 一樣先擋
  if (!id) {
    throw new AppError(400, "Space id is required");
  }

  if (new Date(startTime) >= new Date(endTime)) {
    throw new AppError(400, "Invalid time range");
  }

  const space = await prisma.personalParkingSpace.findUnique({
    where: { id }, // 這裡也就不會是 string | undefined 了
  });
  if (!space) throw new AppError(404, "Space not found");
  if (space.ownerId !== userId) throw new AppError(403, "Only owner can add availability");

  const created = await prisma.availability.create({
    data: { spaceId: id, startTime, endTime },
  });
  res.status(201).json(created);
}