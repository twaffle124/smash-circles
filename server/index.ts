import { WebSocketServer, type WebSocket } from 'ws';
import type { ClientMessage, ServerMessage } from './protocol';
import { SmashRoom } from './room';

const PORT = Number(process.env.PORT || 8787);
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 5;

const rooms = new Map<string, SmashRoom>();
let clientCounter = 0;

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < CODE_LENGTH; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `${Date.now().toString(36).slice(-5).toUpperCase()}`;
}

function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function send(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

const wss = new WebSocketServer({ port: PORT });

wss.on('connection', (ws) => {
  clientCounter += 1;
  const clientId = `c-${clientCounter}`;
  let currentRoom: SmashRoom | null = null;

  const leaveCurrentRoom = () => {
    if (currentRoom) {
      currentRoom.leave(clientId);
      currentRoom = null;
    }
  };

  ws.on('message', (raw) => {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw.toString()) as ClientMessage;
    } catch {
      send(ws, {
        type: 'room_error',
        code: 'BAD_REQUEST',
        message: '잘못된 메시지 형식입니다.',
      });
      return;
    }

    if (msg.type === 'ping') {
      send(ws, { type: 'pong', sentAt: msg.sentAt });
      return;
    }

    if (msg.type === 'create_room') {
      leaveCurrentRoom();
      const code = generateRoomCode();
      const room = new SmashRoom(code, (emptyCode) => {
        rooms.delete(emptyCode);
      });
      rooms.set(code, room);
      currentRoom = room;
      room.join(clientId, ws);
      return;
    }

    if (msg.type === 'join_room') {
      const code = normalizeCode(msg.code || '');
      if (code.length < 4 || code.length > 6) {
        send(ws, {
          type: 'room_error',
          code: 'INVALID_CODE',
          message: '방 코드는 4~6자리 영문/숫자여야 합니다.',
        });
        return;
      }

      const room = rooms.get(code);
      if (!room) {
        send(ws, {
          type: 'room_error',
          code: 'NOT_FOUND',
          message: `방 코드(${code})를 찾을 수 없습니다.`,
        });
        return;
      }
      if (room.isFull()) {
        send(ws, {
          type: 'room_error',
          code: 'ROOM_FULL',
          message: '정원(2명)이 가득 찬 방입니다.',
        });
        return;
      }

      leaveCurrentRoom();
      currentRoom = room;
      room.join(clientId, ws);
      return;
    }

    if (msg.type === 'leave_room') {
      leaveCurrentRoom();
      return;
    }

    if (!currentRoom) return;

    if (msg.type === 'set_ready') {
      currentRoom.handleSetReady(clientId, msg.ready);
    } else if (msg.type === 'input') {
      currentRoom.handleInput(clientId, msg.seq, msg.input);
    } else if (msg.type === 'rematch') {
      currentRoom.handleRematch(clientId);
    }
  });

  ws.on('close', () => {
    leaveCurrentRoom();
  });

  ws.on('error', () => {
    leaveCurrentRoom();
  });
});

console.log(`[smash-server] WebSocket game server listening on ws://localhost:${PORT}`);
