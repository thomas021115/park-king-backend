// 資料模型介面定義

export interface Contact {
  ab_id: number;
  name: string;
  email: string;
  mobile: string;
  birthday: Date | string | null;
  address: string;
  created_at: Date;
}

export interface Member {
  id: string;
  email: string;
  password: string;
  phone: string | null;
  nickname: string;
  // authProvider: string;
  // providerId: string;
  createdAt: Date;
  // updatedAt: Date;
  // isDelete: Boolean;
}
