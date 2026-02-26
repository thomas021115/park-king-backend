import nodemailer from "nodemailer";
import dotenv from "dotenv";
dotenv.config();

async function testSMTP() {
  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
      user: process.env.GMAIL_USER, // Gmail 帳號
      pass: process.env.GMAIL_PASS, // Gmail App Password
    },
  });

  try {
    await transporter.verify();
    console.log("✅ SMTP 連線成功！");
  } catch (err) {
    console.error("❌ SMTP 連線失敗：", err);
  }
}

testSMTP();

// npx tsx test-smtp.ts