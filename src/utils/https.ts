import type { NextFunction, Response, Request } from "express";

//統一的 AppError 方便回傳自訂狀態碼與訊息

                      //繼承
export class AppError extends Error{
    statusCode: number;

    // 'constructor' (建構子) (建構函式) 是一個特殊的方法
    // 當我們使用 'new AppError(...)' 建立這個類別的新實體 (instance) 時，它會自動被呼叫
    constructor(statusCode:number,message:string){
        super(message); //super 是用來呼叫父類別 error 的建構子
        
        // 'this' 關鍵字代表目前正在建立的這個 AppError 實體
        // 這一行將傳入的 statusCode 參數，賦值給這個實體的 statusCode 屬性
        this.statusCode = statusCode;

    }
}

//包裝 async controller 集中 catch 錯誤交給 error middleware                                              //  高階函數，接收一個 async 函數 (fn: T) => {
export const asyncHandler = <T extends (req: Request, res: Response, next: NextFunction) => Promise<any>>(fn: T) => {
    //  返回一個新的、"同步" 的 Express 處理器
    return (req: Request, res: Response, next: NextFunction) => {
        //  執行原始函數，並鏈式捕捉錯誤
        fn(req, res,next).catch(next);   //核心邏輯  .catch(next)
    };
};