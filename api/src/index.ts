import "dotenv/config";
import express from "express";
import cors from "cors";
import { Pool } from "pg";
import Redis from "ioredis";

const app = express();
app.use(cors());

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379");

redis.on("error", (err) => {
  console.error("Redis error:", err.message);
});

app.get("/api/v1/health", async (_req, res) => {
  const result = { status: "ok", db: "up", redis: "up" };

  try {
    await pool.query("SELECT 1");
  } catch (err) {
    console.error("Database health check failed:", err);
    result.db = "down";
  }

  try {
    await redis.ping();
  } catch (err) {
    console.error("Redis health check failed:", err);
    result.redis = "down";
  }

  if (result.db === "down" || result.redis === "down") {
    result.status = "error";
    res.status(503).json(result);
    return;
  }

  res.json(result);
});

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`API running on port ${port}`));
