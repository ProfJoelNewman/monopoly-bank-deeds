import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_HOUSE_RULES,
  applyGameAction,
  createInitialGameState,
  generateId,
  generateRoomCode,
} from '../engine/monopolyEngine';
import {
  MonopolyRealtimeSync,
  type TransportStatus,
} from '../sync/realtimeSync';
import type { GameAction, GameState, HouseRules } from '../types/monopoly';

const HOST_ROOM_KEY = 'mbd_last_host_room_v1';
const HOST_STATE_PREFIX = 'mbd_host_state_v1_';
const PLAYER_SESSION_PREFIX = 'mbd_player_seat_v1_';
const DEVICE_TOKEN_KEY = 'mbd_device_token_v1';

export type SessionMode = 'home' | 'banker' | 'player';

export interface ToastNotice {
  id: string;
  tone: 'success' | 'error' | 'info';
  message: string;
  shortfall?: number;
}

function getOrCreateDeviceSeatToken(): string {
  try {
    const existing = localStorage.getItem(DEVICE_TOKEN_KEY);
    if (existing) return existing;
    const fresh = generateId('dev', 14);
    localStorage.setItem(DEVICE_TOKEN_KEY, fresh);
    return fresh;
  } catch {
    return generateId('dev', 14);
  }
}

function loadSavedHostState(roomCode: string): GameState | null {
  try {
    const raw = localStorage.getItem(`${HOST_STATE_PREFIX}${roomCode.toUpperCase()}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (parsed && parsed.roomCode) {
      return {
        ...parsed,
        rules: { ...DEFAULT_HOUSE_RULES, ...parsed.rules },
        freeParkingRequests: parsed.freeParkingRequests ?? [],
        payoutRequests: parsed.payoutRequests ?? [],
        propertyPurchaseRequests: parsed.propertyPurchaseRequests ?? [],
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveHostState(state: GameState): void {
  try {
    localStorage.setItem(`${HOST_STATE_PREFIX}${state.roomCode}`, JSON.stringify(state));
    localStorage.setItem(HOST_ROOM_KEY, state.roomCode);
  } catch {
    // ignore quota errors
  }
}

export function getLastSavedHostRoom(): string | null {
  try {
    const code = localStorage.getItem(HOST_ROOM_KEY);
    if (code && loadSavedHostState(code)) return code;
    return null;
  } catch {
    return null;
  }
}

function loadSavedPlayerSeat(roomCode: string): { playerId: string; seatToken: string } | null {
  try {
    const raw = localStorage.getItem(`${PLAYER_SESSION_PREFIX}${roomCode.toUpperCase()}`);
    if (!raw) return null;
    return JSON.parse(raw) as { playerId: string; seatToken: string };
  } catch {
    return null;
  }
}

function savePlayerSeat(roomCode: string, playerId: string, seatToken: string): void {
  try {
    localStorage.setItem(
      `${PLAYER_SESSION_PREFIX}${roomCode.toUpperCase()}`,
      JSON.stringify({ playerId, seatToken }),
    );
  } catch {
    // ignore
  }
}

export function useMonopolySession() {
  const initialUrlParams = useMemo(() => {
    if (typeof window === 'undefined') return { room: '', player: '' };
    const sp = new URLSearchParams(window.location.search);
    return {
      room: (sp.get('room') ?? '').trim().toUpperCase(),
      player: (sp.get('player') ?? '').trim(),
    };
  }, []);

  const [mode, setMode] = useState<SessionMode>(() =>
    initialUrlParams.room ? 'player' : 'home',
  );
  const [roomCode, setRoomCode] = useState<string>(() => initialUrlParams.room || '');
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);

  // When Banker views/switches into a simulated or proxy player's wallet on the Banker device
  const [bankerViewSeatId, setBankerViewSeatId] = useState<string | null>(null);

  // On a Player phone, which player seat is claimed on this phone
  const [claimedPlayerId, setClaimedPlayerId] = useState<string | null>(() => {
    if (!initialUrlParams.room) return null;
    if (initialUrlParams.player) return initialUrlParams.player;
    return loadSavedPlayerSeat(initialUrlParams.room)?.playerId ?? null;
  });

  const [deviceSeatToken] = useState<string>(() => getOrCreateDeviceSeatToken());

  const [transportStatus, setTransportStatus] = useState<TransportStatus>({
    peerConnected: false,
    peerCount: 0,
    wssConnected: false,
    wssBrokerName: 'Standby',
    broadcastActive: false,
  });

  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [lastShortfall, setLastShortfall] = useState<number | null>(null);

  const stateRef = useRef<GameState | null>(null);
  stateRef.current = gameState;

  const syncRef = useRef<MonopolyRealtimeSync | null>(null);
  const processedActionIds = useRef<Set<string>>(new Set());

  const pushToast = useCallback(
    (tone: ToastNotice['tone'], message: string, shortfall?: number) => {
      const id = generateId('tst', 6);
      setToasts((prev) => [{ id, tone, message, shortfall }, ...prev].slice(0, 4));
      if (shortfall && shortfall > 0) {
        setLastShortfall(shortfall);
      }
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const clearShortfall = useCallback(() => setLastShortfall(null), []);

  // Authoritative Banker execution helper
  const executeHostAction = useCallback(
    (action: GameAction, silent = false) => {
      const current = stateRef.current;
      if (!current) return { ok: false, error: 'No active game session.' };

      const res = applyGameAction(current, action);
      if (!res.ok) {
        if (!silent) {
          pushToast('error', res.error ?? 'Transaction rejected', res.shortfall);
        }
        return { ok: false, error: res.error, shortfall: res.shortfall };
      }

      stateRef.current = res.state;
      setGameState(res.state);
      saveHostState(res.state);
      syncRef.current?.broadcastState(res.state);

      if (!silent) {
        const latestSummary = res.notice ?? res.state.ledger[0]?.summary;
        if (latestSummary && action.type !== 'SET_PLAYER_CONNECTION') {
          pushToast('success', latestSummary);
        }
      }
      return { ok: true, notice: res.notice ?? res.state.ledger[0]?.summary, state: res.state };
    },
    [pushToast],
  );

  // Start or tear down real-time sync engine when mode + roomCode are active
  useEffect(() => {
    if (mode === 'home' || !roomCode) {
      syncRef.current?.destroy();
      syncRef.current = null;
      return;
    }

    const sync = new MonopolyRealtimeSync(
      { roomCode, role: mode },
      {
        onStatusChange: (st) => setTransportStatus(st),
        onActionRequest: (req) => {
          if (processedActionIds.current.has(req.actionId)) return;
          processedActionIds.current.add(req.actionId);

          // Authoritative guard: remote Player phones can NEVER directly self-credit Pass GO, Bank payouts, or buy unowned properties without Banker verification
          let safeAction: GameAction = req.action;
          if (safeAction.type === 'PASS_GO') {
            safeAction = {
              type: 'REQUEST_PASS_GO',
              playerId: safeAction.playerId,
              landedExact: safeAction.landedExact,
            };
          } else if (safeAction.type === 'BANK_PAY_PLAYER') {
            safeAction = {
              type: 'REQUEST_BANK_PAYOUT',
              playerId: safeAction.playerId,
              amount: safeAction.amount,
              reason: safeAction.reason,
            };
          } else if (safeAction.type === 'ISSUE_OR_BUY_PROPERTY') {
            safeAction = {
              type: 'REQUEST_PROPERTY_PURCHASE',
              playerId: safeAction.playerId,
              propertyId: safeAction.propertyId,
            };
          }

          // If a new player joins from their phone via ADD_PLAYER, also auto-return their new playerId
          const prevPlayersCount = stateRef.current?.players.length ?? 0;
          const result = executeHostAction(safeAction, true);
          let notice = result.notice;

          if (result.ok && safeAction.type === 'ADD_PLAYER' && result.state) {
            const added = result.state.players[prevPlayersCount];
            if (added) {
              notice = `JOINED_PLAYER_ID:${added.id}`;
            }
          }

          sync.sendReceipt({
            actionId: req.actionId,
            targetClientId: req.clientId,
            ok: result.ok,
            error: result.error,
            shortfall: result.shortfall,
            notice,
          });
        },
        onSyncPing: (ping) => {
          if (ping.playerId && stateRef.current) {
            executeHostAction(
              {
                type: 'SET_PLAYER_CONNECTION',
                playerId: ping.playerId,
                connected: true,
              },
              true,
            );
          }
        },
        onStateSnapshot: (snap) => {
          setGameState((prev) => {
            if (prev && prev.version > snap.state.version) return prev;
            return snap.state;
          });
        },
        onActionReceipt: (rcpt) => {
          if (!rcpt.ok) {
            pushToast('error', rcpt.error ?? 'Transaction declined by Bank', rcpt.shortfall);
          } else if (rcpt.notice?.startsWith('JOINED_PLAYER_ID:')) {
            const newPid = rcpt.notice.replace('JOINED_PLAYER_ID:', '');
            setClaimedPlayerId(newPid);
            savePlayerSeat(roomCode, newPid, deviceSeatToken);
            pushToast('success', 'Wallet connected to Banker!');
          } else if (rcpt.notice) {
            pushToast('success', rcpt.notice);
          }
        },
      },
    );

    syncRef.current = sync;
    sync.start();

    if (mode === 'banker' && stateRef.current) {
      // Broadcast initial state shortly after sockets bind
      const t = setTimeout(() => {
        if (stateRef.current) sync.broadcastState(stateRef.current);
      }, 350);
      return () => {
        clearTimeout(t);
        sync.destroy();
      };
    }

    return () => {
      sync.destroy();
    };
  }, [mode, roomCode, executeHostAction, pushToast, deviceSeatToken]);

  // Auto-resync on phone screen wake / visibilitychange / network reconnect
  useEffect(() => {
    if (mode !== 'player' || !roomCode) return;
    const handleWake = () => {
      if (document.visibilityState === 'visible') {
        syncRef.current?.sendSyncPing(claimedPlayerId ?? undefined, deviceSeatToken);
      }
    };
    document.addEventListener('visibilitychange', handleWake);
    window.addEventListener('online', handleWake);
    return () => {
      document.removeEventListener('visibilitychange', handleWake);
      window.removeEventListener('online', handleWake);
    };
  }, [mode, roomCode, claimedPlayerId, deviceSeatToken]);

  // Auto-claim seat when joining via direct player link or returning saved phone session
  useEffect(() => {
    if (mode !== 'player' || !gameState || !claimedPlayerId) return;
    const matched = gameState.players.find((p) => p.id === claimedPlayerId);
    if (!matched) return;
    savePlayerSeat(gameState.roomCode, matched.id, deviceSeatToken);
    if (!matched.connected) {
      syncRef.current?.sendPlayerAction(
        {
          type: 'CLAIM_SEAT',
          playerId: matched.id,
          seatToken: deviceSeatToken,
        },
        { actorPlayerId: matched.id, seatToken: deviceSeatToken },
      );
    }
  }, [mode, gameState, claimedPlayerId, deviceSeatToken]);

  // Universal dispatch function used by both Banker UI and Player Phone UI
  const dispatchAction = useCallback(
    (action: GameAction) => {
      clearShortfall();
      if (mode === 'banker') {
        return executeHostAction(action);
      }
      if (mode === 'player') {
        if (!syncRef.current) {
          pushToast('error', 'Connecting to Banker session…');
          return { ok: false, error: 'Connecting' };
        }
        syncRef.current.sendPlayerAction(action, {
          actorPlayerId: claimedPlayerId ?? undefined,
          seatToken: deviceSeatToken,
        });
        return { ok: true };
      }
      return { ok: false, error: 'Not in active session' };
    },
    [mode, executeHostAction, claimedPlayerId, deviceSeatToken, pushToast, clearShortfall],
  );

  // Session Lifecycle Starters
  const createNewBankerGame = useCallback((customRules?: Partial<HouseRules>) => {
    const code = generateRoomCode();
    const initial = createInitialGameState(code, customRules);
    saveHostState(initial);
    stateRef.current = initial;
    setGameState(initial);
    setRoomCode(code);
    setBankerViewSeatId(null);
    setIsDemoMode(false);
    setMode('banker');
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const resumeBankerGame = useCallback((code: string) => {
    const saved = loadSavedHostState(code);
    if (!saved) return false;
    stateRef.current = saved;
    setGameState(saved);
    setRoomCode(saved.roomCode);
    setBankerViewSeatId(null);
    setIsDemoMode(false);
    setMode('banker');
    return true;
  }, []);

  const launchDemoMode = useCallback(() => {
    const code = generateRoomCode();
    let st = createInitialGameState(code, {
      startingCash: 1500,
      freeParkingMode: 'jackpot',
      freeParkingSeed: 100,
      evenBuilding: true,
    });

    for (const [name, token, isProxy] of [
      ['Dad (Banker)', 'top_hat', false],
      ['Mom', 'scottie_dog', false],
      ['Maya', 'racecar', false],
      ['Leo (Kid Proxy)', 'battleship', true],
    ] as const) {
      st = applyGameAction(st, { type: 'ADD_PLAYER', name, token, isProxy }).state;
    }
    st = applyGameAction(st, { type: 'START_GAME' }).state;

    // Issue a few realistic opening deeds so every feature (2x monopoly, build houses, rent, trade) is ready immediately
    const [p1, p2, p3, p4] = st.players.map((p) => p.id);
    st = applyGameAction(st, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p1, propertyId: 'oriental_ave' }).state;
    st = applyGameAction(st, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p1, propertyId: 'vermont_ave' }).state;
    st = applyGameAction(st, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p1, propertyId: 'connecticut_ave' }).state;
    st = applyGameAction(st, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p2, propertyId: 'reading_rr' }).state;
    st = applyGameAction(st, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p2, propertyId: 'bo_rr' }).state;
    st = applyGameAction(st, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p3, propertyId: 'electric_company' }).state;
    st = applyGameAction(st, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p3, propertyId: 'boardwalk' }).state;
    st = applyGameAction(st, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p4, propertyId: 'st_james_place' }).state;
    st = applyGameAction(st, { type: 'ASSIGN_JAIL_CARD', cardId: 'chance_goojf', playerId: p2 }).state;

    saveHostState(st);
    stateRef.current = st;
    setGameState(st);
    setRoomCode(code);
    setBankerViewSeatId(null);
    setIsDemoMode(true);
    setMode('banker');
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const joinRoomAsPlayer = useCallback((code: string, preselectedPlayerId?: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setGameState(null);
    setRoomCode(clean);
    const saved = loadSavedPlayerSeat(clean);
    setClaimedPlayerId(preselectedPlayerId || saved?.playerId || null);
    setIsDemoMode(false);
    setMode('player');
  }, []);

  const claimPlayerSeat = useCallback(
    (playerId: string, forceRebind = false) => {
      setClaimedPlayerId(playerId);
      savePlayerSeat(roomCode, playerId, deviceSeatToken);
      dispatchAction({
        type: 'CLAIM_SEAT',
        playerId,
        seatToken: deviceSeatToken,
        forceRebind,
      });
    },
    [roomCode, deviceSeatToken, dispatchAction],
  );

  const switchPlayerSeatOnPhone = useCallback(() => {
    setClaimedPlayerId(null);
  }, []);

  const exitToHome = useCallback(() => {
    syncRef.current?.destroy();
    syncRef.current = null;
    setMode('home');
    setGameState(null);
    setBankerViewSeatId(null);
    setIsDemoMode(false);
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  return {
    mode,
    roomCode,
    gameState,
    isDemoMode,
    setIsDemoMode,
    bankerViewSeatId,
    setBankerViewSeatId,
    claimedPlayerId,
    deviceSeatToken,
    transportStatus,
    toasts,
    dismissToast,
    lastShortfall,
    clearShortfall,
    dispatchAction,
    createNewBankerGame,
    resumeBankerGame,
    launchDemoMode,
    joinRoomAsPlayer,
    claimPlayerSeat,
    switchPlayerSeatOnPhone,
    exitToHome,
  };
}
