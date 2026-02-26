import "dotenv/config";
import express, {
	type NextFunction,
	type Request,
	type Response,
} from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import api from "./routes/api.js";
import { AppError } from "./utils/https.js";
// ✅ 導入結構化的初始化函式
import { initializeServer } from "./config/initializer.js";

if (!process.env.JWT_SECRET) {
	console.error("FATAL: JWT_SECRET is not set");
	process.exit(1);
}

const app = express();

const corsOptions = {
	origin: function (
		origin: string | undefined,
		callback: (err: Error | null, allow?: boolean) => void
	) {
		// 允許沒有 origin 的請求（例如移動應用或 Postman）
		if (!origin) return callback(null, true);
		callback(null, allowedOrigins.includes(origin));
	},
	credentials: true, // 允許攜帶 cookies 和認證資訊
	optionsSuccessStatus: 200, // 一些舊版瀏覽器 (IE11, 各種 SmartTV) 在 204 狀態碼上有問題
};

const origins = (process.env.CORS_ORIGIN || "")
	.split(",")
	.map((s) => s.trim())
	.filter(Boolean);
app.use(cors(corsOptions));
app.use(express.json({ limit: '50mb' })); 
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(cookieParser());

app.use("/public", express.static("public"));
app.get("/api/__health", (_req, res) => res.json({ ok: true }));
app.use("/api", api);

// 允許的cors來源
const allowedOrigins = [
	"http://localhost:3000", // React 開發伺服器
	"http://localhost:3001", // 另一個前端開發埠
	"http://localhost:5173", // Vite 開發伺服器
	"http://127.0.0.1:3000",
	"http://127.0.0.1:5173",
	// 生產環境域名
	process.env.FRONTEND_URL || "https://your-production-domain.com",
];

app.use((_req, _res, next) => next(new AppError(404, "API route not found")));

app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
	const status =
		err instanceof AppError && err.statusCode ? err.statusCode : 500;
	const message = err?.message || "Internal Server Error";
	if (process.env.NODE_ENV !== "production")
		console.error("[ERROR]", status, message, err?.stack);
	res.status(status).json({ error: message });
});

const port = Number(process.env.PORT || 4000);

// 啟動伺服器邏輯
async function startServer() {
	try {
		// 1. 執行所有結構化初始化工作
		await initializeServer();

		// 2. 啟動 Express 監聽端口
		app.listen(port, () => {
			console.log(`Park-King API listening on http://localhost:${port}`);
		});
	} catch (err) {
		// 如果初始化失敗 (如資料庫連線錯誤)，我們在這裡退出應用程式
		console.error("致命錯誤：無法啟動 Express 伺服器", err);
		process.exit(1);
	}
}

// 執行啟動函式
startServer();
