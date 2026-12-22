import { WebSocketServer, type WebSocket } from 'ws';
import type { ClientMessage, ServerMessage } from './protocol';
import { SmashRoom } from './room';

const PORT = Number(process.env.PORT || 8787);
const CODE_LENGTH = 4;

const rooms = new Map<string, SmashRoom>();
let clientCounter = 0;

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    if (!rooms.has(code)) return code;
  }
  return String(Math.floor(1000 + (Date.now() % 9000)));
}

function normalizeCode(raw: string): string {
  return raw.trim().replace(/\D/g, '').slice(0, CODE_LENGTH);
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
      if (code.length !== 4) {
        send(ws, {
          type: 'room_error',
          code: 'INVALID_CODE',
          message: '방 코드는 4자리 숫자여야 합니다.',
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
          message: '정원(4명)이 가득 찬 방입니다.',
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
    } else if (msg.type === 'add_ai') {
      currentRoom.handleAddAi();
    } else if (msg.type === 'remove_ai') {
      currentRoom.handleRemoveAi();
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
