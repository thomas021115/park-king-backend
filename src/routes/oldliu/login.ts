import express from "express";
import type { Request, Response, Router } from "express";
import { prisma } from "../../utils/prisma-pagination.js";
import { z } from "zod";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import type {
  Member,
  ApiResponse,
  ApiErrorResponse,
  JwtPayload,
  LoginSuccessResponse,
} from "../../interfaces/index.js";
import { loginSchema } from "../../schemas/oldliu/index.js";
import { createContactSchema } from "../../schemas/oldliu/index.js";
import nodemailer from "nodemailer";
import { OAuth2Client } from "google-auth-library";
import multer from "multer";
import path from "path";
import fs from "fs";

// =====================
// Multer 設定
// =====================
const vehicleStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(process.cwd(), "public/imgs/vehicles");
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.random().toString(36).substr(2, 6)}${ext}`);
  },
});

const uploadVehicle = multer({ storage: vehicleStorage });

// =====================
// 驗證 schema
// =====================
const createVehicleSchema = z.object({
  plateNumber: z.string().min(1, "車牌不能為空"),
  ownerId: z.string().min(1, "必須提供車主 ID"),
});
// Google 第三方使用
const client = new OAuth2Client(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_SECRET_KEY,
  `${process.env.BACKEND_URL}/callback` // 你的 callback URL
);

const router: Router = express.Router();

// Router 路由定義

function createTransporter() {
  return nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
      user: process.env.GMAIL_USER, // Gmail 帳號
      pass: process.env.GMAIL_PASS, // Gmail App Password
    },
  });
}

// 註冊
router.post("/create", async (req: Request, res: Response) => {
  try {
    // 確保角色表有資料
    await prisma.role.createMany({
      data: [{ name: "DRIVER" }, { name: "SPACE_OWNER" }, { name: "ADMIN" }],
      skipDuplicates: true,
    });

    // 驗證前端資料
    const validatedData = createContactSchema.parse(req.body);

    // 檢查 email 是否已存在
    const existingUser = await prisma.user.findUnique({
      where: { email: validatedData.email },
    });
    if (existingUser) {
      return res
        .status(400)
        .json({ success: false, message: "Email 已被註冊" });
    }

    // 密碼 hash
    const hashedPassword = await bcrypt.hash(validatedData.password, 10);

    // 預設角色
    const defaultRole = await prisma.role.findUnique({
      where: { name: "DRIVER" },
    });

    // 建立使用者 (isVerified = false)
    const newUser = await prisma.user.create({
      data: {
        nickname: validatedData.name,
        email: validatedData.email,
        password: hashedPassword,
        roles: { connect: [{ id: defaultRole!.id }] },
        isVerified: false,
      },
    });

    // 生成 JWT 驗證信 token (1 小時有效)
    const verifyToken = jwt.sign(
      { userId: newUser.id, email: newUser.email },
      process.env.JWT_SECRET!,
      { expiresIn: "1h" }
    );

    const verifyUrl = `${process.env.BACKEND_URL}/verify-email?token=${verifyToken}`;

    // 動態選擇 SMTP
    const transporter = createTransporter();

    // 寄信
    await transporter.sendMail({
      from: `"Park King" <${process.env.GMAIL_USER}>`, // 建議改成固定官方信箱
      to: newUser.email,
      subject: "請驗證您的電子郵件",
      html: `
        <h2>歡迎 ${validatedData.name}！</h2>
        <p>請點擊以下連結驗證信箱（1 小時內有效）：</p>
        <a href="${verifyUrl}">${verifyUrl}</a>
      `,
    });

    return res.json({
      success: true,
      message: "註冊成功，請至信箱收取驗證信。",
    });
  } catch (error: any) {
    console.error(error);
    return res
      .status(500)
      .json({ success: false, message: error?.message || "伺服器錯誤" });
  }
});

// Google 第三方
// 授權路由
router.get("/google", (req, res) => {
  // 產生 Google 授權 URL，如果要取得額外資訊，須在 scope 參數中加入對應欄位
  // 參考：https://openid.net/specs/openid-connect-discovery-1_0.html#ProviderMetadata
  const authorizeUrl = client.generateAuthUrl({
    access_type: "offline",
    scope: [
      "https://www.googleapis.com/auth/userinfo.profile",
      "https://www.googleapis.com/auth/userinfo.email",
    ],
  });
  res.redirect(authorizeUrl); // 重定向至 Google 授權頁面
});

// Google 回傳 callback
router.get("/callback", async (req: Request, res: Response) => {
  const { code } = req.query;

  if (!code || typeof code !== "string") {
    return res.status(400).send("缺少授權碼");
  }

  try {
    // 1️⃣ 用 code 換取 Google token
    const { tokens } = await client.getToken(code);
    client.setCredentials(tokens);

    // 2️⃣ 取得使用者資訊
    const userInfoResponse = await client.request({
      url: "https://www.googleapis.com/oauth2/v3/userinfo",
    });
    const googleUser = userInfoResponse.data as {
      sub: string;
      email: string;
      name: string;
      picture: string;
      email_verified: boolean;
    };

    if (!googleUser.email) {
      return res.status(400).send("無法取得 Google Email");
    }

    // 3️⃣ 檢查資料庫是否已存在
    let user = await prisma.user.findUnique({
      where: { email: googleUser.email },
    });

    // 4️⃣ 如果不存在，建立新使用者
    if (!user) {
      const defaultRole = await prisma.role.findUnique({
        where: { name: "DRIVER" },
      });

      user = await prisma.user.create({
        data: {
          nickname: googleUser.name,
          email: googleUser.email,
          password: null, // OAuth 用戶密碼為 null
          isVerified: googleUser.email_verified,
          authProvider: "google",
          providerId: googleUser.sub,
          roles: { connect: [{ id: defaultRole!.id }] },
        },
      });
    }

    // 5️⃣ 生成 JWT
    const payload = {
      id: user.id,
      email: user.email,
      nickname: user.nickname,
      phone: user.phone,
      roles: user.roles,
    };
    
    const token = jwt.sign(payload, process.env.JWT_SECRET! , {
      expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    });

    // 6️⃣ 回傳或重定向前端
    res.redirect(`${process.env.FRONTEND_URL}/google?token=${token}`);
  } catch (error) {
    console.error(error);
    res.status(500).send("Google 登入失敗");
  }
});

// 驗證信
router.get("/verify-email", async (req: Request, res: Response) => {
  const { token } = req.query;
  if (!token || typeof token !== "string") {
    return res.status(400).json({ success: false, message: "缺少驗證 token" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as {
      userId: string;
      email: string;
    };

    await prisma.user.update({
      where: { id: decoded.userId },
      data: { isVerified: true },
    });

    return res.redirect("http://localhost:3000");
  } catch (err) {
    return res.status(400).send("驗證連結已過期");
  }
});

// // 登入
router.post("/login", async (req: Request, res: Response) => {
  try {
    // 驗證輸入資料
    const validatedData = loginSchema.parse(req.body);
    const { email, password } = validatedData;

    // 查詢會員資料
    const member = await prisma.user.findUnique({
      where: { email },
      include: { roles: true }, 
    });

    if (!member) {
      const errorResponse: ApiErrorResponse = {
        success: false,
        error: "帳號或密碼錯誤",
      };
      return res.status(401).json(errorResponse);
    }

    // 驗證密碼
    const isPasswordValid = await bcrypt.compare(
      password,
      member.password as string
    );

    if (!isPasswordValid) {
      const errorResponse: ApiErrorResponse = {
        success: false,
        error: "帳號或密碼錯誤",
      };
      return res.status(401).json(errorResponse);
    }

    // 成功登入，生成 JWT token
    const payload: JwtPayload = {
      id: member.id,
      email: member.email,
      nickname: member.nickname,
      phone: member.phone,
      createdAt: member.createdAt,
      roles: member.roles.map((r) => r.name),
    };

    const token = jwt.sign(payload, process.env.JWT_SECRET!, {
      expiresIn: process.env.JWT_EXPIRES_IN,
    } as jwt.SignOptions);

    const response: LoginSuccessResponse = {
      success: true,
      data: {
        member: {
          id: member.id,
          email: member.email,
          nickname: member.nickname,
          phone: member.phone,
          createdAt: member.createdAt,
        },
        token,
      },
      message: "登入成功",
    };

    res.status(200).json(response);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const errorResponse: ApiErrorResponse = {
        success: false,
        error: "資料驗證失敗",
        details: error.issues.map((err) => ({
          field: err.path.join("."),
          message: err.message,
        })),
      };
      return res.status(400).json(errorResponse);
    }

    console.error("登入失敗:", error);
    const errorResponse: ApiErrorResponse = {
      success: false,
      error: "伺服器內部錯誤，請稍後再試",
    };
    res.status(500).json(errorResponse);
  }
});

// 忘記密碼
router.post("/forgot-password", async (req: Request, res: Response) => {
  const { email } = req.body;

  if (!email)
    return res.status(400).json({ success: false, message: "請提供 Email" });

  try {
    // 查詢使用者
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      // 為了安全，可以回覆成功訊息，但實際上不寄信
      return res.json({ success: true, message: "已寄送重設密碼信件" });
    }

    // 生成重設密碼 token（例如 1 小時有效）
    const resetToken = jwt.sign(
      { userId: user.id },
      process.env.JWT_SECRET!,
      { expiresIn: "10m" } // 10分後過期
    );

    const resetUrl = `${process.env.FRONTEND_URL?.replace(
      /\/$/,
      ""
    )}/reset-password?token=${resetToken}`;

    // 寄信
    const transporter = createTransporter();
    await transporter.sendMail({
      from: `"Park King" <${process.env.GMAIL_USER}>`,
      to: user.email,
      subject: "重設密碼信件",
      html: `
        <h3>您好 ${user.nickname}</h3>
        <p>請點擊以下連結重設密碼（10 分鐘內有效）:</p>
        <a href="${resetUrl}">${resetUrl}</a>
      `,
    });

    return res.json({ success: true, message: "已寄送重設密碼信件" });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "伺服器錯誤" });
  }
});

// 驗證重設密碼 token
router.post("/verify-reset-token", async (req: Request, res: Response) => {
  const { token } = req.query;

  if (!token || typeof token !== "string") {
    return res.status(400).json({ success: false, message: "缺少 token" });
  }

  try {
    jwt.verify(token, process.env.JWT_SECRET!); // 只驗證，不更新密碼
    return res.json({ success: true, message: "Token 有效" });
  } catch (err: any) {
    if (err.name === "TokenExpiredError") {
      return res.status(400).json({ success: false, message: "Token 已過期" });
    }
    return res.status(400).json({ success: false, message: "Token 無效" });
  }
});

// 重設密碼
router.post("/reset-password", async (req: Request, res: Response) => {
  const { token, password } = req.body;

  if (!token || !password || password.length < 6) {
    return res.status(400).json({ success: false, message: "缺少 token 或新密碼/密碼長度不足" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as { userId: string };
    const hashedPassword = await bcrypt.hash(password, 10);

    await prisma.user.update({
      where: { id: decoded.userId },
      data: { password: hashedPassword },
    });

    return res.json({ success: true, message: "密碼已成功重設" });
  } catch (err) {
    console.error(err);
    return res.status(400).json({ success: false, message: "Token 無效或已過期" });
  }
});

// 修改會員資料
router.put("/revise", async (req: Request, res: Response) => {
  try {
    const { userId, name, phone } = req.body;

    // 基本驗證
    if (!userId) {
      return res.status(400).json({ success: false, message: "缺少 userId" });
    }
    if (!name) {
      return res.status(400).json({ success: false, message: "姓名不可為空" });
    }

    // 更新資料時
    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        nickname: name,
        phone: phone || null, // 若沒有輸入就設 null
      },
      select: {
        id: true,
        nickname: true,
        email: true,
        phone: true,
      },
    });

    return res.json({
      success: true,
      message: "會員資料已更新",
      data: updatedUser,
    });
  } catch (err: any) {
    console.error(err);
    return res
      .status(500)
      .json({ success: false, message: err?.message || "伺服器錯誤" });
  }
});

// 註冊車輛
router.post(
  "/vehicle/register",
  uploadVehicle.single("photo"),
  async (req: Request, res: Response) => {
    try {
      // 驗證資料
      const validatedData = createVehicleSchema.parse(req.body);

      // 檢查車牌是否已存在
      const existingVehicle = await prisma.vehicle.findUnique({
        where: { plateNumber: validatedData.plateNumber },
      });
      if (existingVehicle) {
        return res
          .status(400)
          .json({ success: false, message: "車牌已被登記" });
      }

      // 處理圖片檔案
      const photoFileName = req.file
        ? `/imgs/vehicles/${req.file.filename}`
        : null;

      // 建立車輛
      const newVehicle = await prisma.vehicle.create({
        data: {
          plateNumber: validatedData.plateNumber,
          ownerId: validatedData.ownerId,
          photo: photoFileName,
        },
      });

      return res.json({ success: true, vehicle: newVehicle });
    } catch (error: any) {
      console.error(error);
      return res
        .status(500)
        .json({ success: false, message: error?.message || "伺服器錯誤" });
    }
  }
);

// 讀取車輛
router.get("/vehicle/list", async (req: Request, res: Response) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ success: false, message: "缺少 token" });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as { id: string };
    const ownerId = decoded.id;

    const vehicles = await prisma.vehicle.findMany({
      where: { ownerId },
      select: { id: true, plateNumber: true, photo: true },
    });

    // 統一返回 photoUrl
    const formatted = vehicles.map(v => ({
      id: v.id,
      plateNumber: v.plateNumber,
      photoUrl: `${process.env.BACKEND_URL!.replace(/\/api\/user$/, '')}/public${v.photo}`,
    }));

    res.json({ success: true, vehicles: formatted });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "取得已登記車輛失敗" });
  }
});

// 編輯車輛
router.put(
  "/vehicle/edit/:id",
  uploadVehicle.single("photo"),
  async (req: Request, res: Response) => {
    const { id } = req.params;

    try {
      const vehicle = await prisma.vehicle.findUnique({ where: { id } });
      if (!vehicle) return res.status(404).json({ success: false, message: "車輛不存在" });

      const { plateNumber } = req.body;

      // 處理圖片檔案
      const photoFileName = req.file ? `/imgs/vehicles/${req.file.filename}` : vehicle.photo;

      const updatedVehicle = await prisma.vehicle.update({
        where: { id },
        data: { plateNumber, photo: photoFileName },
      });

      res.json({ success: true, vehicle: updatedVehicle });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ success: false, message: err?.message || "伺服器錯誤" });
    }
  }
);

// 刪除車輛
router.delete("/vehicle/delete/:id", async (req: Request, res: Response) => {
  const { id } = req.params;

  try {
    const vehicle = await prisma.vehicle.findUnique({ where: { id } });
    if (!vehicle) return res.status(404).json({ success: false, message: "車輛不存在" });

    // 刪除圖片檔案
    if (vehicle.photo) {
      const filePath = path.join(process.cwd(), "public", vehicle.photo);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }

    await prisma.vehicle.delete({ where: { id } });
    res.json({ success: true, message: "車輛已刪除" });
  } catch (err: any) {
    console.error(err);
    res.status(500).json({ success: false, message: err?.message || "伺服器錯誤" });
  }
});

export default router;
