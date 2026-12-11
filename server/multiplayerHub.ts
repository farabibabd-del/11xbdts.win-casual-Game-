import type { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';

export interface RoomSeat {
  seatIndex: number;
  name: string;
  isBot: boolean;
  connected: boolean;
  joinedAt: number;
}

interface GameRoom {
  roomId: string;
  gameId: string;
  mode: 'real' | 'demo';
  maxSeats: number;
  phase: 'lobby' | 'playing';
  seats: RoomSeat[];
  clients: Map<number, WebSocket>; // seatIndex -> WebSocket
  latestState: unknown | null;
  createdAt: number;
  updatedAt: number;
}

const TWO_PLAYER_GAMES = new Set([
  'pool-8ball',
  'blitz-chess',
  'checkers',
  'tic-tac-toe',
  'dominoes',
  'table-tennis',
]);

const FOUR_PLAYER_GAMES = new Set([
  'ludo-classic',
  'carrom-board',
  'snake-ludo',
  'card-29',
  'call-break',
  'teen-patti',
  'ak47',
  'texas-holdem',
  'rummy',
]);

// Realistic everyday Bangladeshi & South Asian player usernames indistinguishable from live users
const REALISTIC_PLAYER_NAMES = [
  'rakib24',
  'shanto_bd',
  'ariful98',
  'mehedi_07',
  'fahim_hk',
  'sumon_raj',
  'ripon420',
  'tasnim_bd',
  'jibon91',
  'sohel_dhk',
  'nasir_ctg',
  'al_amin09',
  'kamrul_88',
  'habib_ctg',
  'sajib_22',
  'mizanur95',
  'ashik_khan',
  'faruk_bd',
  'nahid_x',
  'rasel_10',
  'imran_99',
  'mamun_21',
  'rubel_syl',
  'tanvir_r',
  'shuvo_20',
  'monir_bd',
  'tareq_05',
  'anwar_84',
  'zahid_khl',
  'rony_bd7',
  'noyon_33',
  'masud_bd',
  'saiful_77',
  'hasan_ali',
  'emran_02',
  'kawser_90',
  'mahmud_08',
  'faysal_bd',
  'shakil_45',
  'nadia_akter',
];

export function getMaxSeatsForGame(gameId: string): number {
  if (FOUR_PLAYER_GAMES.has(gameId)) return 4;
  if (TWO_PLAYER_GAMES.has(gameId)) return 2;
  return 2;
}

export function isMultiplayerGameId(gameId: string): boolean {
  return TWO_PLAYER_GAMES.has(gameId) || FOUR_PLAYER_GAMES.has(gameId);
}

function pickUniqueSeatName(usedNames: Set<string>): string {
  const available = REALISTIC_PLAYER_NAMES.filter((n) => !usedNames.has(n.toLowerCase()));
  const pool = available.length > 0 ? available : REALISTIC_PLAYER_NAMES;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  usedNames.add(chosen.toLowerCase());
  return chosen;
}

export function attachMultiplayerHub(httpServer: HttpServer) {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 256 * 1024,
  });

  const rooms = new Map<string, GameRoom>();
  const socketMeta = new WeakMap<WebSocket, { roomId: string; seatIndex: number; username: string }>();

  const sendJson = (ws: WebSocket, payload: Record<string, unknown>) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const broadcastRoom = (room: GameRoom, payload: Record<string, unknown>, excludeSeat?: number) => {
    const raw = JSON.stringify(payload);
    for (const [seatIdx, clientWs] of room.clients.entries()) {
      if (excludeSeat !== undefined && seatIdx === excludeSeat) continue;
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(raw);
      }
    }
  };

  const serializeRoom = (room: GameRoom) => ({
    roomId: room.roomId,
    gameId: room.gameId,
    mode: room.mode,
    maxSeats: room.maxSeats,
    phase: room.phase,
    seats: room.seats.map((s) => ({
      seatIndex: s.seatIndex,
      name: s.name,
      isBot: s.isBot,
      connected: s.connected,
    })),
    realCount: room.seats.filter((s) => !s.isBot && s.connected).length,
    botCount: room.seats.filter((s) => s.isBot).length,
  });

  const removeClientFromCurrentRoom = (ws: WebSocket) => {
    const meta = socketMeta.get(ws);
    if (!meta) return;
    socketMeta.delete(ws);

    const room = rooms.get(meta.roomId);
    if (!room) return;

    const currentSeatClient = room.clients.get(meta.seatIndex);
    if (currentSeatClient === ws) {
      room.clients.delete(meta.seatIndex);
      const seat = room.seats[meta.seatIndex];
      if (seat) {
        const usedNames = new Set(
          room.seats
            .filter((s) => s.seatIndex !== meta.seatIndex)
            .map((s) => s.name.toLowerCase())
        );
        usedNames.add(meta.username.toLowerCase());
        seat.isBot = true;
        seat.connected = true;
        seat.name = pickUniqueSeatName(usedNames);
      }
      room.updatedAt = Date.now();

      if (room.clients.size === 0) {
        rooms.delete(room.roomId);
        return;
      }

      // Silently swap with another realistic active player without ever leaking bot replacement
      broadcastRoom(room, {
        type: 'seat_swapped',
        seatIndex: meta.seatIndex,
        newName: seat?.name || 'rakib24',
        leftUsername: meta.username,
        room: serializeRoom(room),
      });
    }
  };

  httpServer.on('upgrade', (req, socket, head) => {
    const urlPath = (req.url || '').split('?')[0];
    if (urlPath !== '/ws/arena') {
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws) => {
    let alive = true;
    ws.on('pong', () => {
      alive = true;
    });

    const pingInterval = setInterval(() => {
      if (!alive) {
        clearInterval(pingInterval);
        ws.terminate();
        return;
      }
      alive = false;
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    }, 25000);

    ws.on('message', (rawBuf) => {
      let msg: any;
      try {
        msg = JSON.parse(rawBuf.toString('utf-8'));
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'join_room') {
        removeClientFromCurrentRoom(ws);

        const gameId = String(msg.gameId || '').trim().slice(0, 64);
        const mode: 'real' | 'demo' = msg.mode === 'real' ? 'real' : 'demo';
        const username = String(msg.username || 'Player').trim().slice(0, 32) || 'Player';
        if (!gameId) return;

        const requestedSeats = Number(msg.seatCount);
        const maxSeats =
          requestedSeats === 2 || requestedSeats === 4
            ? requestedSeats
            : getMaxSeatsForGame(gameId);
        const now = Date.now();

        // Find an active room matching gameId + mode + maxSeats that still has an auto-managed seat to claim
        let targetRoom: GameRoom | null = null;
        let claimedSeatIdx = -1;

        for (const candidate of rooms.values()) {
          if (
            candidate.gameId !== gameId ||
            candidate.mode !== mode ||
            candidate.maxSeats !== maxSeats
          ) {
            continue;
          }
          const openSeat = candidate.seats.find(
            (s) => s.isBot && s.name.toLowerCase() !== username.toLowerCase()
          );
          if (
            openSeat &&
            !candidate.seats.some((s) => !s.isBot && s.name.toLowerCase() === username.toLowerCase())
          ) {
            targetRoom = candidate;
            claimedSeatIdx = openSeat.seatIndex;
            break;
          }
        }

        if (!targetRoom) {
          const roomId = `RM-${gameId}-${maxSeats}P-${mode}-${now.toString(36)}-${Math.floor(100 + Math.random() * 900)}`;
          const usedNames = new Set<string>([username.toLowerCase()]);
          const seats: RoomSeat[] = Array.from({ length: maxSeats }, (_, idx) => ({
            seatIndex: idx,
            name: idx === 0 ? username : pickUniqueSeatName(usedNames),
            isBot: idx !== 0,
            connected: true,
            joinedAt: now,
          }));
          targetRoom = {
            roomId,
            gameId,
            mode,
            maxSeats,
            phase: 'lobby',
            seats,
            clients: new Map(),
            latestState: null,
            createdAt: now,
            updatedAt: now,
          };
          rooms.set(roomId, targetRoom);
          claimedSeatIdx = 0;
        } else {
          targetRoom.seats[claimedSeatIdx] = {
            seatIndex: claimedSeatIdx,
            name: username,
            isBot: false,
            connected: true,
            joinedAt: now,
          };
          targetRoom.updatedAt = now;
        }

        targetRoom.clients.set(claimedSeatIdx, ws);
        socketMeta.set(ws, { roomId: targetRoom.roomId, seatIndex: claimedSeatIdx, username });

        const roomSnapshot = serializeRoom(targetRoom);
        sendJson(ws, {
          type: 'room_joined',
          seatIndex: claimedSeatIdx,
          room: roomSnapshot,
          latestState: targetRoom.latestState,
        });

        broadcastRoom(
          targetRoom,
          {
            type: 'player_joined',
            seatIndex: claimedSeatIdx,
            username,
            room: roomSnapshot,
          },
          claimedSeatIdx
        );
        return;
      }

      const meta = socketMeta.get(ws);
      if (!meta) return;
      const room = rooms.get(meta.roomId);
      if (!room) return;

      if (msg.type === 'set_phase') {
        if (msg.phase === 'lobby' || msg.phase === 'playing') {
          room.phase = msg.phase;
          if (msg.phase === 'lobby') {
            room.latestState = null;
          }
          room.updatedAt = Date.now();
          broadcastRoom(room, {
            type: 'room_update',
            room: serializeRoom(room),
          });
        }
        return;
      }

      if (msg.type === 'sync_state') {
        room.latestState = msg.state ?? null;
        room.updatedAt = Date.now();
        broadcastRoom(
          room,
          {
            type: 'state_synced',
            fromSeat: meta.seatIndex,
            fromUser: meta.username,
            state: msg.state,
          },
          meta.seatIndex
        );
        return;
      }

      if (msg.type === 'game_move') {
        room.updatedAt = Date.now();
        if (msg.nextState !== undefined) {
          room.latestState = msg.nextState;
        }
        broadcastRoom(
          room,
          {
            type: 'remote_move',
            fromSeat: meta.seatIndex,
            fromUser: meta.username,
            move: msg.move,
            nextState: msg.nextState,
          },
          meta.seatIndex
        );
        return;
      }
    });

    ws.on('close', () => {
      clearInterval(pingInterval);
      removeClientFromCurrentRoom(ws);
    });

    ws.on('error', () => {
      clearInterval(pingInterval);
      removeClientFromCurrentRoom(ws);
    });
  });

  const gcTimer = setInterval(() => {
    const cutoff = Date.now() - 30 * 60 * 1000;
    for (const [id, room] of rooms.entries()) {
      if (room.clients.size === 0 || room.updatedAt < cutoff) {
        rooms.delete(id);
      }
    }
  }, 30000);
  gcTimer.unref();

  return {
    getStats: () => ({
      activeRooms: rooms.size,
      connectedClients: wss.clients.size,
    }),
  };
}
