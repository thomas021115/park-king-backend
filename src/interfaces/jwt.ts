// JWT 相關介面定義
import type { ApiResponse } from "./api.js";
import type { Member } from "./models.js";

export interface JwtPayload {
  id: string;
  email: string;
  nickname: string;
  phone: string | null;
  createdAt:Date;
  roles: string[];
}

export interface LoginSuccessResponse extends ApiResponse {
  success: true;
  data: {
    member: Omit<Member, "password">;
    token: string;
  };
}
