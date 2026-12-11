import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { UserCheck, Users, Wifi, WifiOff } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { gameSound } from '../utils/gameSound';

export interface MultiplayerSeat {
  seatIndex: number;
  name: string;
  isBot: boolean;
  connected: boolean;
}

export interface MultiplayerRoomState {
  roomId: string;
  gameId: string;
  mode: 'real' | 'demo';
  maxSeats: number;
  phase: 'lobby' | 'playing';
  seats: MultiplayerSeat[];
  realCount: number;
  botCount: number;
}

const FALLBACK_PLAYER_NAMES = ['rakib24', 'shanto_bd', 'tasnim_bd', 'mehedi_07'];

export function pickDisplayFallbackName(seed = 0): string {
  return FALLBACK_PLAYER_NAMES[Math.abs(seed) % FALLBACK_PLAYER_NAMES.length];
}

/** Natural human-paced reaction & thinking time (ms) so automated opponents never feel mechanical */
export function humanDelayMs(min = 780, max = 1850): number {
  return Math.floor(min + Math.random() * Math.max(120, max - min));
}

interface UseMultiplayerRoomOptions {
  gameId: string;
  mode: 'real' | 'demo';
  seatCount?: 2 | 4;
  onRemoteMove?: (move: any, nextState: any, fromSeat: number, fromUser: string) => void;
  onStateSync?: (state: any, fromSeat?: number, fromUser?: string) => void;
  onPlayerJoin?: (seatIndex: number, username: string, room: MultiplayerRoomState) => void;
  onSeatReverted?: (seatIndex: number, newName: string, leftUsername: string, room: MultiplayerRoomState) => void;
}

export function useMultiplayerRoom({
  gameId,
  mode,
  seatCount,
  onRemoteMove,
  onStateSync,
  onPlayerJoin,
  onSeatReverted,
}: UseMultiplayerRoomOptions) {
  const { currentPlayer } = useAppContext();
  const username = currentPlayer?.username?.trim() || 'Player';

  const [room, setRoom] = useState<MultiplayerRoomState | null>(null);
  const [mySeatIndex, setMySeatIndex] = useState<number>(0);
  const [connected, setConnected] = useState<boolean>(false);

  const wsRef = useRef<WebSocket | null>(null);
  const seatCountRef = useRef<2 | 4 | undefined>(seatCount);
  seatCountRef.current = seatCount;

  const onRemoteMoveRef = useRef(onRemoteMove);
  const onStateSyncRef = useRef(onStateSync);
  const onPlayerJoinRef = useRef(onPlayerJoin);
  const onSeatRevertedRef = useRef(onSeatReverted);

  useEffect(() => {
    onRemoteMoveRef.current = onRemoteMove;
  }, [onRemoteMove]);
  useEffect(() => {
    onStateSyncRef.current = onStateSync;
  }, [onStateSync]);
  useEffect(() => {
    onPlayerJoinRef.current = onPlayerJoin;
  }, [onPlayerJoin]);
  useEffect(() => {
    onSeatRevertedRef.current = onSeatReverted;
  }, [onSeatReverted]);

  useEffect(() => {
    if (typeof window === 'undefined' || !gameId) return;

    let disposed = false;
    let reconnectTimer: number | null = null;
    let attempt = 0;

    const connect = () => {
      if (disposed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws/arena`;

      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch {
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        attempt = 0;
        setConnected(true);
        ws.send(
          JSON.stringify({
            type: 'join_room',
            gameId,
            mode,
            username,
            ...(seatCountRef.current ? { seatCount: seatCountRef.current } : {}),
          })
        );
      };

      ws.onmessage = (evt) => {
        if (disposed) return;
        let msg: any;
        try {
          msg = JSON.parse(String(evt.data || ''));
        } catch {
          return;
        }
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'room_joined') {
          if (typeof msg.seatIndex === 'number') setMySeatIndex(msg.seatIndex);
          if (msg.room) setRoom(msg.room);
          if (msg.latestState) {
            onStateSyncRef.current?.(msg.latestState);
          }
        } else if (msg.type === 'player_joined') {
          if (msg.room) setRoom(msg.room);
          gameSound.playPlayerJoin();
          toast.success(`${msg.username} লাইভ টেবিলে যোগ দিয়েছে!`, { duration: 2600 });
          if (msg.room) {
            onPlayerJoinRef.current?.(msg.seatIndex, msg.username, msg.room);
          }
        } else if (msg.type === 'seat_swapped' || msg.type === 'seat_reverted_to_bot') {
          if (msg.room) setRoom(msg.room);
          const replacement = msg.newName || msg.botName || 'rakib24';
          if (msg.room) {
            onSeatRevertedRef.current?.(msg.seatIndex, replacement, msg.leftUsername, msg.room);
          }
        } else if (msg.type === 'room_update') {
          if (msg.room) setRoom(msg.room);
        } else if (msg.type === 'state_synced') {
          onStateSyncRef.current?.(msg.state, msg.fromSeat, msg.fromUser);
        } else if (msg.type === 'remote_move') {
          onRemoteMoveRef.current?.(msg.move, msg.nextState, msg.fromSeat, msg.fromUser);
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        if (disposed) return;
        setConnected(false);
        attempt += 1;
        const waitMs = Math.min(8000, 900 * Math.pow(1.4, attempt));
        reconnectTimer = window.setTimeout(connect, waitMs);
      };

      ws.onerror = () => {
        // Error triggers onclose which handles reconnect cleanly
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
      setConnected(false);
    };
  }, [gameId, mode, username]);

  // Seamlessly switch between 2P & 4P rooms over the open socket without tearing down WS
  useEffect(() => {
    const ws = wsRef.current;
    if (!seatCount || !ws || ws.readyState !== WebSocket.OPEN) return;
    if (room && room.maxSeats === seatCount) return;
    ws.send(
      JSON.stringify({
        type: 'join_room',
        gameId,
        mode,
        username,
        seatCount,
      })
    );
  }, [seatCount, gameId, mode, username, room]);

  const sendPayload = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  const sendMove = useCallback(
    (move: unknown, nextState?: unknown) => {
      return sendPayload({
        type: 'game_move',
        move,
        ...(nextState !== undefined ? { nextState } : {}),
      });
    },
    [sendPayload]
  );

  const syncState = useCallback(
    (state: unknown) => {
      return sendPayload({
        type: 'sync_state',
        state,
      });
    },
    [sendPayload]
  );

  const setRoomPhase = useCallback(
    (phase: 'lobby' | 'playing') => {
      return sendPayload({
        type: 'set_phase',
        phase,
      });
    },
    [sendPayload]
  );

  const isLivePvP = Boolean(room && room.realCount >= 2);

  const opponentSeat = useMemo(() => {
    if (!room || room.seats.length === 0) return null;
    const targetIdx = mySeatIndex === 0 ? 1 : 0;
    return room.seats[targetIdx] || room.seats[0] || null;
  }, [room, mySeatIndex]);

  return {
    room,
    mySeatIndex,
    connected,
    isLivePvP,
    opponentSeat,
    username,
    sendMove,
    syncState,
    setRoomPhase,
  };
}

export const MultiplayerTableStrip: React.FC<{
  room: MultiplayerRoomState | null;
  mySeatIndex: number;
  connected: boolean;
  seatCount?: 2 | 4;
  onSeatCountChange?: (count: 2 | 4) => void;
  lockSeatCount?: boolean;
}> = ({ room, mySeatIndex, connected, seatCount, onSeatCountChange, lockSeatCount }) => {
  const effectiveSeats = seatCount || room?.maxSeats || 2;

  return (
    <div className="bg-black/50 border border-white/10 rounded-xl px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-2 text-[11px] font-bold text-slate-300">
          {connected ? (
            <Wifi size={13} className="text-emerald-400 shrink-0" />
          ) : (
            <WifiOff size={13} className="text-amber-400 shrink-0" />
          )}
          <Users size={14} className="text-[#FFCC00]" />
          <span>
            {room
              ? `লাইভ টেবিল (${room.seats.length}/${room.maxSeats} প্লেয়ার)`
              : 'প্লেয়ার ম্যাচিং চলছে...'}
          </span>
        </div>

        {onSeatCountChange && (
          <div className="inline-flex items-center bg-black/60 border border-white/15 rounded-lg p-0.5">
            {([2, 4] as const).map((cnt) => {
              const active = effectiveSeats === cnt;
              return (
                <button
                  key={cnt}
                  type="button"
                  disabled={lockSeatCount}
                  onClick={() => onSeatCountChange(cnt)}
                  className={`px-2.5 py-0.5 rounded-md text-[11px] font-black transition-all ${
                    active
                      ? 'bg-[#FFCC00] text-black shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  } ${lockSeatCount ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  {cnt} জন
                </button>
              );
            })}
          </div>
        )}
      </div>

      {room ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {room.seats.map((seat) => {
            const isMe = seat.seatIndex === mySeatIndex;
            return (
              <div
                key={seat.seatIndex}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                  isMe
                    ? 'bg-[#FFCC00]/15 border-[#FFCC00]/60 text-[#FFCC00]'
                    : 'bg-emerald-500/10 border-emerald-400/35 text-emerald-200'
                }`}
              >
                <UserCheck
                  size={12}
                  className={isMe ? 'text-[#FFCC00] shrink-0' : 'text-emerald-400 shrink-0'}
                />
                <span className="truncate max-w-[96px]">
                  {seat.name}
                  {isMe ? ' (আপনি)' : ''}
                </span>
                <span
                  className={`text-[9px] uppercase px-1 rounded font-black ${
                    isMe
                      ? 'bg-[#FFCC00] text-black'
                      : 'bg-emerald-500/90 text-black'
                  }`}
                >
                  {isMe ? 'YOU' : 'LIVE'}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <span className="text-[11px] text-emerald-300/90 font-semibold">
          রিয়েল-টাইম প্লেয়ার সংযুক্ত হচ্ছে...
        </span>
      )}
    </div>
  );
};
