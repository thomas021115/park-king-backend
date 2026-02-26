// middleware/validate.ts
import type { NextFunction, Request, Response } from "express";
import type { ZodTypeAny } from "zod";
import { AppError } from "../utils/https.js"; 

export const validateBody = (schema: ZodTypeAny) =>
  (req: Request, _res: Response, next: NextFunction) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (e: any) {
      next(new AppError(400, e?.errors?.[0]?.message || "Body validation failed"));
    }
  };

export const validateQuery = (schema: ZodTypeAny) =>
  (req: Request, _res: Response, next: NextFunction) => {
    try {
      (req as any).query = schema.parse(req.query);
      next();
    } catch (e: any) {
      next(new AppError(400, e?.errors?.[0]?.message || "Query validation failed"));
    }
  };

export const validateParams = (schema: ZodTypeAny) =>
  (req: Request, _res: Response, next: NextFunction) => {
    try {
      (req as any).params = schema.parse(req.params);
      next();
    } catch (e: any) {
      next(new AppError(400, e?.errors?.[0]?.message || "Params validation failed"));
    }
  };

/**
 *  聚合版（提供給 routes 目前的用法）
 * 讓你能繼續在路由上寫：validate({ body, params, query })
 */
export function validate(opts: {
  body?: ZodTypeAny;
  params?: ZodTypeAny;
  query?: ZodTypeAny;
}) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (opts.body)   req.body   = opts.body.parse(req.body);
      if (opts.params) (req as any).params = opts.params.parse(req.params);
      if (opts.query)  (req as any).query  = opts.query.parse(req.query);
      next();
    } catch (e: any) {
      console.log("❌ [Zod驗證失敗詳情]:", JSON.stringify(e, null, 2));
      next(new AppError(400, e?.errors?.[0]?.message || "Validation failed"));
    }
  };
}
