// Функция Vercel: /api/ip. Возвращает адрес, с которого открыт сайт (его передаёт сам Vercel).
module.exports = function handler(req, res) {
  const ip = String(req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  res.setHeader("Cache-Control", "no-store");
  res.status(ip ? 200 : 500).json({ ip });
}
