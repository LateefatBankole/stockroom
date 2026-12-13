import dotenv from 'dotenv';

dotenv.config();

const nodeEnv = process.env.NODE_ENV ?? 'development';
const DEV_JWT_SECRET = 'dev-only-stockroom-secret-change-in-production-32chars';
const jwtSecret = process.env.JWT_SECRET ?? DEV_JWT_SECRET;

if (
  nodeEnv === 'production' &&
  (!process.env.JWT_SECRET ||
    process.env.JWT_SECRET.trim().length < 32 ||
    process.env.JWT_SECRET === DEV_JWT_SECRET)
) {
  throw new Error(
    'JWT_SECRET must be set to a strong secret (at least 32 characters) in production.',
  );
}

export const env = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv,
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgresql://stockroom:stockroom@localhost:5432/stockroom?schema=public',
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '12h',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
};
