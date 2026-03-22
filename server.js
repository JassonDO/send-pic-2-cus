require("dotenv").config();
const express = require("express");
const nodemailer = require("nodemailer");
const { google } = require("googleapis");
const cors = require("cors");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ─── OAuth2 Client ───────────────────────────────────────────────────────────
const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI
);

// Bước 1: Redirect người dùng đến Google để xác thực
app.get("/auth/google", (req, res) => {
  const url = oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: ["https://www.googleapis.com/auth/drive.readonly"],
    prompt: "consent",
  });
  res.redirect(url);
});

// Bước 2: Google callback, lấy refresh_token
app.get("/oauth2callback", async (req, res) => {
  const { code } = req.query;
  try {
    const { tokens } = await oauth2Client.getToken(code);
    console.log("✅ Refresh Token:", tokens.refresh_token);
    console.log("👉 Copy token này vào file .env (GOOGLE_REFRESH_TOKEN)");
    res.send(`
      <h2>✅ Xác thực thành công!</h2>
      <p>Refresh Token: <code>${tokens.refresh_token}</code></p>
      <p>Copy token này vào file .env rồi restart server.</p>
    `);
  } catch (err) {
    console.error(err);
    res.status(500).send("Lỗi xác thực Google");
  }
});

// ─── API: Tìm kiếm file trên Google Drive ────────────────────────────────────
app.get("/api/drive/search", async (req, res) => {
  const { q } = req.query;
  if (!q) return res.status(400).json({ error: "Thiếu từ khóa tìm kiếm" });

  try {
    oauth2Client.setCredentials({
      refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
    });

    const drive = google.drive({ version: "v3", auth: oauth2Client });
    const response = await drive.files.list({
      q: `name contains '${q}' and trashed = false`,
      fields: "files(id, name, mimeType, webViewLink, iconLink)",
      pageSize: 10,
    });

    res.json({ files: response.data.files });
  } catch (err) {
    console.error("Drive error:", err.message);
    res.status(500).json({ error: "Không thể tìm kiếm trên Drive" });
  }
});

// ─── API: Gửi Mail ────────────────────────────────────────────────────────────
app.post("/api/send-mail", async (req, res) => {
  const { toEmail, invoiceCode, tableRows, driveLink, driveName } = req.body;

  if (!toEmail || !invoiceCode || !tableRows || tableRows.length === 0) {
    return res.status(400).json({ error: "Vui lòng điền đầy đủ thông tin" });
  }

  // Tạo HTML bảng
  const tableHTML = `
    <table border="1" cellpadding="8" cellspacing="0" style="border-collapse:collapse; width:100%; font-family:Arial,sans-serif;">
      <thead style="background-color:#4A90D9; color:white;">
        <tr>
          <th>STT</th>
          <th>Mã số cuộn film</th>
          <th>Số tấm ảnh</th>
          <th>Ghi chú (lỗi)</th>
        </tr>
      </thead>
      <tbody>
        ${tableRows
          .map(
            (row, idx) => `
          <tr style="background-color:${idx % 2 === 0 ? "#f9f9f9" : "#fff"}">
            <td style="text-align:center">${idx + 1}</td>
            <td>${row.filmCode || ""}</td>
            <td style="text-align:center">${row.photoCount || ""}</td>
            <td>${row.note || ""}</td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>
  `;

  const driveLinkHTML = driveLink
    ? `<p>📁 <strong>Link Drive:</strong> <a href="${driveLink}" target="_blank" style="font-weight:bold; font-size:25px;">${driveName || "Xem file trên Google Drive"}</a></p>`
    : "";

  const mailHTML = `
    <div style="font-family:Arial,sans-serif; max-width:700px; margin:auto;">
      <h2 style="color:#4A90D9;">📋 Thông tin đơn hàng film</h2>
      <h2><strong>Mã hóa đơn:</strong> ${invoiceCode}</h2>
      ${driveLinkHTML}
      <h3 style="margin-top:20px;">📝 Chi tiết hóa đơn:</h3>
      ${tableHTML}
      <br/>
      <p style="color:#999; font-size:12px;">Email này được gửi tự động từ hệ thống Cinephile FilmLab.</p>
    </div>
  `;

  try {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.MAIL_USER,
        pass: process.env.MAIL_PASS,
      },
    });

    await transporter.sendMail({
      from: `"Cinephile FilmLab " <${process.env.MAIL_USER}>`,
      to: toEmail,
      subject: `[Cinephile FilmLab] Hóa đơn #${invoiceCode}`,
      html: mailHTML,
    });

    res.json({ success: true, message: "Gửi mail thành công! ✅" });
  } catch (err) {
    console.error("Mail error:", err.message);
    res.status(500).json({ error: "Gửi mail thất bại: " + err.message });
  }
});

// ─── Start Server ─────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Server đang chạy tại http://localhost:${PORT}`);
  console.log(`🔑 Để lấy Google Token, truy cập: http://localhost:${PORT}/auth/google`);
});