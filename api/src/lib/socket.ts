import type { Server as SocketIOServer } from 'socket.io';

export interface StockUpdatedEvent {
  companyId: string;
  siteId: string;
  productVariantId: string;
  batchId: string;
  type: string;
  quantity: number;
}

let socketServer: SocketIOServer | null = null;

export function setSocketServer(io: SocketIOServer | null) {
  socketServer = io;
}

export function emitStockUpdated(companyId: string, payload: Omit<StockUpdatedEvent, 'companyId'>) {
  if (!socketServer) return;
  // Defer slightly so any enclosing DB transaction commits before clients re-fetch stock.
  setTimeout(() => {
    socketServer?.to(`company:${companyId}`).emit('stock:updated', {
      companyId,
      ...payload,
    });
  }, 50);
}
