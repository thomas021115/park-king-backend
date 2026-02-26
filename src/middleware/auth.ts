import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { AppError } from "../utils/https.js";
import type { JwtPayload } from "../interfaces/jwt.js";

// 允許在 req.user 取得 { id, roles }
// declare module "express" {
//   interface Request { user?: { id: string; roles: string[] } }
// }

const JWT_SECRET = process.env.JWT_SECRET as string;
const VERIFY_OPTS: jwt.VerifyOptions = {
  algorithms: ["HS256"],
  issuer: process.env.JWT_ISSUER || undefined,
  audience: process.env.JWT_AUDIENCE || undefined,
  clockTolerance: 5,
};

// 守門員 1：驗證「身份」 (Authentication)
// 嚴格：只要帶了 Authorization，就必須驗證通過；失敗直接 401
export function jwtRequired(req: Request, _res: Response, next: NextFunction) {
  if (!JWT_SECRET) return next(new AppError(500, "Server missing JWT_SECRET"));
  const h = req.header("authorization");
  if (!h) return next(new AppError(401, "Missing Authorization header"));

  const [type, token] = h.split(/\s+/);
  if (!type || type.toLowerCase() !== "bearer" || !token) {
    return next(new AppError(401, "Invalid Authorization format"));
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET, VERIFY_OPTS) as JwtPayload;
    // 關鍵：把解密出的 user 和「角色陣列」掛到 req 上
    req.user = decoded;
    next();
  } catch {
    next(new AppError(401, "Invalid or expired token"));
  }
}

// 守門員 2：驗證「權限」 (Authorization)
// 支援多角色（只要命中其一即可）
export function requireRole(...allowed: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    // 讀取上一個守門員 (jwtRequired) 掛上的 roles
    const roles = req.user?.roles || [];

    // 檢查使用者的 roles 陣列中，是否有「任何一個」角色
    // .some() 存在於 allowed 允許清單中
    const ok = roles.some((r) => allowed.includes(r));

    if (!ok)
      return next(new AppError(403, `需要角色：${allowed.join(" 或 ")}`));

    // 有權限，放行
    next();
  };
}
