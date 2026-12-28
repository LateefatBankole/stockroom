import http from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { createApp } from './app';
import { env } from './config/env';
import { verifyAuthToken } from './lib/jwt';
import { prisma } from './lib/prisma';
import { setSocketServer } from './lib/socket';

const app = createApp();
const server = http.createServer(app);

export const io = new SocketIOServer(server, {
  cors: {
    origin: env.corsOrigin.split(',').map((o) => o.trim()),
    credentials: true,
  },
});

setSocketServer(io);

io.use((socket, next) => {
  const token = socket.handshake.auth?.token as string | undefined;
  if (!token) {
    next(new Error('Unauthorized'));
    return;
  }
  try {
    const payload = verifyAuthToken(token);
    socket.data.companyId = payload.companyId;
    socket.data.userId = payload.sub;
    socket.join(`company:${payload.companyId}`);
    next();
  } catch {
    next(new Error('Unauthorized'));
  }
});

io.on('connection', (socket) => {
  socket.on('disconnect', () => {
    // Live update rooms are scoped per company: company:<companyId>
  });
});

async function start() {
  server.listen(env.port, () => {
    console.log(`StockRoom API listening on http://localhost:${env.port}`);
  });
}

process.on('SIGTERM', async () => {
  await prisma.$disconnect();
  server.close(() => process.exit(0));
});

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
