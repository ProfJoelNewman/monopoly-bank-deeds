import Peer, { type DataConnection } from 'peerjs';
import { generateId } from '../engine/monopolyEngine';
import type { GameAction, GameState } from '../types/monopoly';

export const LIVE_REPO_URL = 'https://profjoelnewman.github.io/monopoly-bank-deeds/';

export function getAppBaseUrl(): string {
  if (typeof window === 'undefined') return LIVE_REPO_URL;
  const { origin, pathname, hostname } = window.location;
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('github.io')) {
    const cleanPath = pathname.endsWith('/') ? pathname : `${pathname}/`;
    return `${origin}${cleanPath}`;
  }
  return LIVE_REPO_URL;
}

export function buildRoomJoinUrl(roomCode: string, playerId?: string): string {
  const base = getAppBaseUrl();
  const params = new URLSearchParams();
  params.set('room', roomCode.toUpperCase());
  if (playerId) params.set('player', playerId);
  return `${base}?${params.toString()}`;
}

// ============================================================================
// Wire Protocol Types
// ============================================================================

export interface ActionRequestEnvelope {
  kind: 'ACTION_REQUEST';
  _mid: string;
  actionId: string;
  clientId: string;
  actorPlayerId?: string;
  seatToken?: string;
  action: GameAction;
  ts: number;
}

export interface StateSnapshotEnvelope {
  kind: 'STATE_SNAPSHOT';
  _mid: string;
  roomCode: string;
  state: GameState;
  ts: number;
}

export interface ActionReceiptEnvelope {
  kind: 'ACTION_RECEIPT';
  _mid: string;
  actionId: string;
  targetClientId: string;
  ok: boolean;
  error?: string;
  shortfall?: number;
  notice?: string;
  ts: number;
}

export interface SyncPingEnvelope {
  kind: 'SYNC_PING';
  _mid: string;
  clientId: string;
  playerId?: string;
  seatToken?: string;
  ts: number;
}

export type WireEnvelope =
  | ActionRequestEnvelope
  | StateSnapshotEnvelope
  | ActionReceiptEnvelope
  | SyncPingEnvelope;

export interface TransportStatus {
  peerConnected: boolean;
  peerCount: number;
  wssConnected: boolean;
  wssBrokerName: string;
  broadcastActive: boolean;
}

// ============================================================================
// Lightweight Zero-Dependency Browser MQTT 3.1.1 over WSS Client (Failover Mesh)
// ============================================================================

const WSS_BROKERS = [
  { name: 'EMQX WSS', url: 'wss://broker.emqx.io:8084/mqtt' },
  { name: 'HiveMQ WSS', url: 'wss://broker.hivemq.com:8884/mqtt' },
  { name: 'Mosquitto WSS', url: 'wss://test.mosquitto.org:8081/mqtt' },
];

const textEnc = new TextEncoder();
const textDec = new TextDecoder();

function encodeVarint(num: number): number[] {
  const out: number[] = [];
  let x = num;
  do {
    let b = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) b |= 128;
    out.push(b);
  } while (x > 0);
  return out;
}

function encodeUtf8Field(str: string): Uint8Array {
  const bytes = textEnc.encode(str);
  const out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >> 8) & 0xff;
  out[1] = bytes.length & 0xff;
  out.set(bytes, 2);
  return out;
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

class MiniMqttWssClient {
  private ws: WebSocket | null = null;
  public connected = false;
  private closed = false;
  private packetId = 1;
  private buf: Uint8Array = new Uint8Array(0);
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private subscriptions = new Set<string>();
  public onMessage: ((topic: string, payload: string) => void) | null = null;
  public onClose: (() => void) | null = null;

  constructor(
    private url: string,
    private clientId: string,
  ) {}

  private nextPid(): number {
    this.packetId = (this.packetId % 65535) + 1;
    return this.packetId;
  }

  connect(timeoutMs = 6000): Promise<void> {
    if (typeof WebSocket === 'undefined') {
      return Promise.reject(new Error('WebSocket unavailable'));
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const done = (ok: boolean, err?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (ok) resolve();
        else reject(err ?? new Error('WSS connect failed'));
      };

      const timer = setTimeout(() => {
        try {
          this.ws?.close();
        } catch {
          // ignore
        }
        done(false, new Error('WSS timeout'));
      }, timeoutMs);

      try {
        this.ws = new WebSocket(this.url, ['mqtt']);
        this.ws.binaryType = 'arraybuffer';
      } catch (e) {
        done(false, e instanceof Error ? e : new Error('WS init failed'));
        return;
      }

      this.ws.onopen = () => {
        const proto = encodeUtf8Field('MQTT');
        const flags = new Uint8Array([0x04, 0x02, 0x00, 0x1e]);
        const cid = encodeUtf8Field(this.clientId);
        const body = concatBytes([proto, flags, cid]);
        const header = new Uint8Array([0x10, ...encodeVarint(body.length)]);
        this.sendRaw(concatBytes([header, body]));
      };

      this.ws.onmessage = (ev: MessageEvent) => {
        const chunk = new Uint8Array(ev.data as ArrayBuffer);
        this.buf = concatBytes([this.buf, chunk]);
        this.drainBuffer(
          () => done(true),
          (err) => done(false, err),
        );
      };

      this.ws.onerror = () => {
        if (!settled) done(false, new Error('WebSocket error'));
      };

      this.ws.onclose = () => {
        this.stopPing();
        const wasConnected = this.connected;
        this.connected = false;
        if (!settled) done(false, new Error('Closed before CONNACK'));
        if (wasConnected && !this.closed && this.onClose) this.onClose();
      };
    });
  }

  private sendRaw(bytes: Uint8Array): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(bytes as Uint8Array<ArrayBuffer>);
    }
  }

  subscribe(topic: string): void {
    this.subscriptions.add(topic);
    if (!this.connected) return;
    const pid = this.nextPid();
    const pidBytes = new Uint8Array([(pid >> 8) & 0xff, pid & 0xff]);
    const topicField = encodeUtf8Field(topic);
    const qosByte = new Uint8Array([0x00]);
    const body = concatBytes([pidBytes, topicField, qosByte]);
    const header = new Uint8Array([0x82, ...encodeVarint(body.length)]);
    this.sendRaw(concatBytes([header, body]));
  }

  publish(topic: string, payloadStr: string, retain = false): void {
    if (!this.connected) return;
    const firstByte = 0x30 | (retain ? 0x01 : 0x00);
    const topicField = encodeUtf8Field(topic);
    const payloadBytes = textEnc.encode(payloadStr);
    const body = concatBytes([topicField, payloadBytes]);
    const header = new Uint8Array([firstByte, ...encodeVarint(body.length)]);
    this.sendRaw(concatBytes([header, body]));
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = setInterval(() => {
      if (this.connected) this.sendRaw(new Uint8Array([0xc0, 0x00]));
    }, 20000);
  }

  private stopPing(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private drainBuffer(onOk: () => void, onFail: (e: Error) => void): void {
    while (this.buf.length >= 2) {
      let mult = 1;
      let remLen = 0;
      let pos = 1;
      let complete = false;
      while (pos < this.buf.length && pos <= 4) {
        const b = this.buf[pos];
        remLen += (b & 0x7f) * mult;
        pos++;
        if ((b & 0x80) === 0) {
          complete = true;
          break;
        }
        mult *= 128;
      }
      if (!complete) return;
      const totalLen = pos + remLen;
      if (this.buf.length < totalLen) return;

      const pkt = this.buf.slice(0, totalLen);
      this.buf = this.buf.slice(totalLen);

      const type = pkt[0] >> 4;
      const flags = pkt[0] & 0x0f;
      const body = pkt.slice(pos);

      if (type === 2) {
        if (body[1] === 0) {
          this.connected = true;
          this.startPing();
          for (const t of this.subscriptions) this.subscribe(t);
          onOk();
        } else {
          onFail(new Error(`CONNACK ${body[1]}`));
        }
      } else if (type === 3) {
        const qos = (flags >> 1) & 0x03;
        const tLen = (body[0] << 8) | body[1];
        const topic = textDec.decode(body.slice(2, 2 + tLen));
        let pStart = 2 + tLen;
        if (qos > 0) pStart += 2;
        const payload = textDec.decode(body.slice(pStart));
        if (this.onMessage) this.onMessage(topic, payload);
      }
    }
  }

  close(): void {
    this.closed = true;
    this.stopPing();
    this.connected = false;
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
  }
}

// ============================================================================
// Unified Host-Authoritative Sync Controller (PeerJS WebRTC + WSS + BroadcastChannel)
// ============================================================================

export function buildHostPeerId(roomCode: string): string {
  return `monopoly-bd-host-v1-${roomCode.toUpperCase()}`;
}

export interface MonopolySyncCallbacks {
  onActionRequest?: (req: ActionRequestEnvelope) => void;
  onSyncPing?: (ping: SyncPingEnvelope) => void;
  onStateSnapshot?: (snap: StateSnapshotEnvelope) => void;
  onActionReceipt?: (rcpt: ActionReceiptEnvelope) => void;
  onStatusChange?: (status: TransportStatus) => void;
}

export class MonopolyRealtimeSync {
  public readonly clientId: string;
  public readonly roomCode: string;
  public readonly role: 'banker' | 'player';

  private peer: Peer | null = null;
  private hostConn: DataConnection | null = null;
  private guestConns = new Map<string, DataConnection>();

  private mqtt: MiniMqttWssClient | null = null;
  private brokerIdx = 0;
  private brokerName = 'Connecting…';

  private bc: BroadcastChannel | null = null;
  private seenMids = new Set<string>();
  private seenQueue: string[] = [];
  private destroyed = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private peerReconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private latestWireState: StateSnapshotEnvelope | null = null;

  constructor(
    opts: { roomCode: string; role: 'banker' | 'player'; clientId?: string },
    private callbacks: MonopolySyncCallbacks,
  ) {
    this.roomCode = opts.roomCode.toUpperCase();
    this.role = opts.role;
    this.clientId = opts.clientId ?? generateId('cli', 10);
  }

  private get topicPrefix(): string {
    return `monopoly-bank-deeds/v1/${this.roomCode}`;
  }

  start(): void {
    if (this.destroyed) return;
    this.initBroadcastChannel();
    this.initPeerJs();
    void this.initWssWithFailover();
    this.emitStatus();
  }

  private rememberMid(mid: string): boolean {
    if (!mid) return false;
    if (this.seenMids.has(mid)) return true;
    this.seenMids.add(mid);
    this.seenQueue.push(mid);
    if (this.seenQueue.length > 600) {
      const old = this.seenQueue.shift();
      if (old) this.seenMids.delete(old);
    }
    return false;
  }

  private emitStatus(): void {
    this.callbacks.onStatusChange?.({
      peerConnected:
        this.role === 'banker'
          ? Boolean(this.peer && !this.peer.disconnected && !this.peer.destroyed)
          : Boolean(this.hostConn && this.hostConn.open),
      peerCount:
        this.role === 'banker'
          ? Array.from(this.guestConns.values()).filter((c) => c.open).length
          : this.hostConn?.open
            ? 1
            : 0,
      wssConnected: Boolean(this.mqtt?.connected),
      wssBrokerName: this.mqtt?.connected ? this.brokerName : 'Standby',
      broadcastActive: Boolean(this.bc),
    });
  }

  private initBroadcastChannel(): void {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      this.bc = new BroadcastChannel(`monopoly-bd-${this.roomCode}`);
      this.bc.onmessage = (ev: MessageEvent) => {
        this.handleIncoming(ev.data as WireEnvelope);
      };
    } catch {
      this.bc = null;
    }
  }

  private initPeerJs(): void {
    if (typeof window === 'undefined' || typeof RTCPeerConnection === 'undefined') return;
    try {
      const hostId = buildHostPeerId(this.roomCode);
      if (this.role === 'banker') {
        this.peer = new Peer(hostId);
        this.peer.on('open', () => this.emitStatus());
        this.peer.on('connection', (conn) => {
          this.guestConns.set(conn.peer, conn);
          conn.on('open', () => {
            this.emitStatus();
            if (this.latestWireState) {
              try {
                conn.send(this.latestWireState);
              } catch {
                // ignore
              }
            }
          });
          conn.on('data', (data) => this.handleIncoming(data as WireEnvelope));
          conn.on('close', () => {
            this.guestConns.delete(conn.peer);
            this.emitStatus();
          });
          conn.on('error', () => {
            this.guestConns.delete(conn.peer);
            this.emitStatus();
          });
        });
        this.peer.on('disconnected', () => {
          this.emitStatus();
          if (!this.destroyed && this.peer && !this.peer.destroyed) {
            this.peerReconnectTimer = setTimeout(() => {
              try {
                this.peer?.reconnect();
              } catch {
                // ignore
              }
            }, 3000);
          }
        });
        this.peer.on('error', () => {
          this.emitStatus();
        });
      } else {
        this.peer = new Peer();
        this.peer.on('open', () => {
          this.connectPlayerToHostPeer(hostId);
        });
        this.peer.on('error', () => {
          this.emitStatus();
          this.schedulePlayerPeerRetry(hostId);
        });
      }
    } catch {
      // PeerJS unavailable in test/headless environment; WSS + BroadcastChannel still active
    }
  }

  private connectPlayerToHostPeer(hostId: string): void {
    if (this.destroyed || !this.peer || this.peer.destroyed) return;
    try {
      const conn = this.peer.connect(hostId, { reliable: true });
      this.hostConn = conn;
      conn.on('open', () => {
        this.emitStatus();
        this.sendSyncPing();
      });
      conn.on('data', (data) => this.handleIncoming(data as WireEnvelope));
      conn.on('close', () => {
        this.emitStatus();
        this.schedulePlayerPeerRetry(hostId);
      });
      conn.on('error', () => {
        this.emitStatus();
        this.schedulePlayerPeerRetry(hostId);
      });
    } catch {
      this.schedulePlayerPeerRetry(hostId);
    }
  }

  private schedulePlayerPeerRetry(hostId: string): void {
    if (this.destroyed || this.role !== 'player') return;
    if (this.peerReconnectTimer) clearTimeout(this.peerReconnectTimer);
    this.peerReconnectTimer = setTimeout(() => {
      if (!this.destroyed && (!this.hostConn || !this.hostConn.open)) {
        this.connectPlayerToHostPeer(hostId);
      }
    }, 4000);
  }

  private async initWssWithFailover(): Promise<void> {
    if (this.destroyed || typeof WebSocket === 'undefined') return;
    for (let attempt = 0; attempt < WSS_BROKERS.length; attempt++) {
      const idx = (this.brokerIdx + attempt) % WSS_BROKERS.length;
      const broker = WSS_BROKERS[idx];
      const client = new MiniMqttWssClient(
        broker.url,
        `mbd_${this.roomCode}_${this.clientId.slice(-6)}_${Math.floor(Math.random() * 999)}`,
      );
      client.onMessage = (_topic, payloadStr) => {
        try {
          const parsed = JSON.parse(payloadStr) as WireEnvelope;
          this.handleIncoming(parsed);
        } catch {
          // ignore malformed frames
        }
      };
      client.onClose = () => {
        this.emitStatus();
        if (!this.destroyed) {
          this.reconnectTimer = setTimeout(() => {
            void this.initWssWithFailover();
          }, 2500);
        }
      };

      try {
        await client.connect(5500);
        if (this.destroyed) {
          client.close();
          return;
        }
        this.mqtt = client;
        this.brokerIdx = idx;
        this.brokerName = broker.name;

        if (this.role === 'banker') {
          this.mqtt.subscribe(`${this.topicPrefix}/up`);
          if (this.latestWireState) {
            this.mqtt.publish(
              `${this.topicPrefix}/state`,
              JSON.stringify(this.latestWireState),
              true,
            );
          }
        } else {
          this.mqtt.subscribe(`${this.topicPrefix}/state`);
          this.mqtt.subscribe(`${this.topicPrefix}/receipt`);
          this.sendSyncPing();
        }
        this.emitStatus();
        return;
      } catch {
        client.close();
      }
    }

    if (!this.destroyed) {
      this.reconnectTimer = setTimeout(() => {
        void this.initWssWithFailover();
      }, 5000);
    }
  }

  private handleIncoming(msg: WireEnvelope): void {
    if (!msg || typeof msg !== 'object' || !msg.kind) return;
    if (msg._mid && this.rememberMid(msg._mid)) return;

    if (this.role === 'banker') {
      if (msg.kind === 'ACTION_REQUEST') {
        this.callbacks.onActionRequest?.(msg);
      } else if (msg.kind === 'SYNC_PING') {
        this.callbacks.onSyncPing?.(msg);
        if (this.latestWireState) {
          this.rebroadcastLatestState();
        }
      }
    } else {
      if (msg.kind === 'STATE_SNAPSHOT' && msg.roomCode === this.roomCode) {
        this.callbacks.onStateSnapshot?.(msg);
      } else if (msg.kind === 'ACTION_RECEIPT' && msg.targetClientId === this.clientId) {
        this.callbacks.onActionReceipt?.(msg);
      }
    }
  }

  /**
   * Banker: Broadcast authoritative GameState (stripping deep undoStack to keep packets compact & fast).
   */
  broadcastState(fullState: GameState): void {
    if (this.role !== 'banker') return;
    const wireState: GameState = {
      ...fullState,
      // Keep 1 undo marker stub so clients know undo depth if needed, without shipping 35 snapshots
      undoStack: [],
    };
    const envelope: StateSnapshotEnvelope = {
      kind: 'STATE_SNAPSHOT',
      _mid: generateId('m', 12),
      roomCode: this.roomCode,
      state: wireState,
      ts: Date.now(),
    };
    this.latestWireState = envelope;
    this.rememberMid(envelope._mid);

    this.bc?.postMessage(envelope);

    for (const conn of this.guestConns.values()) {
      if (conn.open) {
        try {
          conn.send(envelope);
        } catch {
          // ignore
        }
      }
    }

    if (this.mqtt?.connected) {
      this.mqtt.publish(`${this.topicPrefix}/state`, JSON.stringify(envelope), true);
    }
  }

  private rebroadcastLatestState(): void {
    if (!this.latestWireState) return;
    const fresh: StateSnapshotEnvelope = {
      ...this.latestWireState,
      _mid: generateId('m', 12),
      ts: Date.now(),
    };
    this.latestWireState = fresh;
    this.rememberMid(fresh._mid);
    this.bc?.postMessage(fresh);
    for (const conn of this.guestConns.values()) {
      if (conn.open) {
        try {
          conn.send(fresh);
        } catch {
          // ignore
        }
      }
    }
    if (this.mqtt?.connected) {
      this.mqtt.publish(`${this.topicPrefix}/state`, JSON.stringify(fresh), true);
    }
  }

  sendReceipt(receipt: Omit<ActionReceiptEnvelope, 'kind' | '_mid' | 'ts'>): void {
    if (this.role !== 'banker') return;
    const env: ActionReceiptEnvelope = {
      kind: 'ACTION_RECEIPT',
      _mid: generateId('rc', 12),
      ts: Date.now(),
      ...receipt,
    };
    this.rememberMid(env._mid);
    this.bc?.postMessage(env);
    for (const conn of this.guestConns.values()) {
      if (conn.open) {
        try {
          conn.send(env);
        } catch {
          // ignore
        }
      }
    }
    if (this.mqtt?.connected) {
      this.mqtt.publish(`${this.topicPrefix}/receipt`, JSON.stringify(env), false);
    }
  }

  /**
   * Player: Send an action request to the authoritative Banker Host over all active transports.
   */
  sendPlayerAction(
    action: GameAction,
    opts?: { actorPlayerId?: string; seatToken?: string; actionId?: string },
  ): string {
    const actionId = opts?.actionId ?? generateId('act', 10);
    const env: ActionRequestEnvelope = {
      kind: 'ACTION_REQUEST',
      _mid: generateId('rq', 12),
      actionId,
      clientId: this.clientId,
      actorPlayerId: opts?.actorPlayerId,
      seatToken: opts?.seatToken,
      action,
      ts: Date.now(),
    };
    this.rememberMid(env._mid);

    this.bc?.postMessage(env);
    if (this.hostConn?.open) {
      try {
        this.hostConn.send(env);
      } catch {
        // ignore
      }
    }
    if (this.mqtt?.connected) {
      this.mqtt.publish(`${this.topicPrefix}/up`, JSON.stringify(env), false);
    }
    return actionId;
  }

  sendSyncPing(playerId?: string, seatToken?: string): void {
    if (this.role !== 'player') return;
    const ping: SyncPingEnvelope = {
      kind: 'SYNC_PING',
      _mid: generateId('pg', 10),
      clientId: this.clientId,
      playerId,
      seatToken,
      ts: Date.now(),
    };
    this.rememberMid(ping._mid);
    this.bc?.postMessage(ping);
    if (this.hostConn?.open) {
      try {
        this.hostConn.send(ping);
      } catch {
        // ignore
      }
    }
    if (this.mqtt?.connected) {
      this.mqtt.publish(`${this.topicPrefix}/up`, JSON.stringify(ping), false);
    }
  }

  destroy(): void {
    this.destroyed = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.peerReconnectTimer) clearTimeout(this.peerReconnectTimer);
    try {
      this.hostConn?.close();
      for (const c of this.guestConns.values()) c.close();
      this.peer?.destroy();
    } catch {
      // ignore
    }
    this.mqtt?.close();
    try {
      this.bc?.close();
    } catch {
      // ignore
    }
  }
}
