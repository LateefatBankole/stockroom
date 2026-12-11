import "dotenv/config";
import express from "express";
import cors from "cors";
import { Pool } from "pg";
import Redis from "ioredis";

const app = express();
app.use(cors());

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379");

app.get("/api/v1/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    await redis.ping();
    res.json({ status: "ok", db: "up", redis: "up" });
  } catch (err) {
    res.status(503).json({ status: "error", message: String(err) });
  }
});

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`API running on port ${port}`));
