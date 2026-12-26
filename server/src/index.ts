import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { createApp } from './app';
import { prisma } from './config/db';
import { env } from './config/env';
import { startHoldSweeper, stopHoldSweeper } from './jobs/holdSweeper';
import { setSocketServer } from './socket/seatSocket';

const app = createApp();
const server = http.createServer(app);

export const io = new SocketIOServer(server, {
  cors: {
    origin: env.CORS_ORIGIN.split(',').map((s) => s.trim()),
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

setSocketServer(io);

io.on('connection', (socket) => {
  socket.on('schedule:join', (scheduleId: string) => {
    if (typeof scheduleId === 'string' && scheduleId.length > 0) {
      socket.join(`schedule:${scheduleId}`);
    }
  });

  socket.on('schedule:leave', (scheduleId: string) => {
    if (typeof scheduleId === 'string' && scheduleId.length > 0) {
      socket.leave(`schedule:${scheduleId}`);
    }
  });

  socket.on('user:join', (userId: string) => {
    if (typeof userId === 'string' && userId.length > 0) {
      socket.join(`user:${userId}`);
    }
  });
});

startHoldSweeper(20000);

server.listen(env.PORT, () => {
  console.log(`🚌 YatraBus India API listening on http://localhost:${env.PORT}`);
  console.log(`   CORS allowed origin: ${env.CORS_ORIGIN}`);
});

async function shutdown(signal: string) {
  console.log(`\n${signal} received — shutting down gracefully...`);
  stopHoldSweeper();
  io.close();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
