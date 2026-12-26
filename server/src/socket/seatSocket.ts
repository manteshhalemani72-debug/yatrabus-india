import { Server as SocketIOServer } from 'socket.io';

let ioInstance: SocketIOServer | null = null;

export function setSocketServer(io: SocketIOServer): void {
  ioInstance = io;
}

export function getSocketServer(): SocketIOServer | null {
  return ioInstance;
}

export interface SeatUpdateEvent {
  scheduleId: string;
  seatIds: string[];
  action: 'HELD' | 'RELEASED' | 'BOOKED';
  userId?: string;
  holdExpiresAt?: string | null;
}

export function emitSeatUpdate(event: SeatUpdateEvent): void {
  if (!ioInstance) return;
  ioInstance.to(`schedule:${event.scheduleId}`).emit('seats:updated', event);
}

export function emitBookingUpdate(userId: string, payload: unknown): void {
  if (!ioInstance) return;
  ioInstance.to(`user:${userId}`).emit('booking:updated', payload);
}
