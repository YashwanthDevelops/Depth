export type SyncMessageType =
  | "data-changed"
  | "backup-restored"
  | "destructive-action"
  | "attempts-updated"
  | "notes-updated"
  | "planner-updated";

export interface SyncMessage {
  type: SyncMessageType;
  senderId: string;
  timestamp: string;
  detail?: string;
}

const VALID_SYNC_TYPES = new Set<SyncMessageType>([
  "data-changed",
  "backup-restored",
  "destructive-action",
  "attempts-updated",
  "notes-updated",
  "planner-updated",
]);

const CHANNEL_NAME = "depth-sync";

function createTabId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    // Fallback below
  }
  return `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export interface CrossTabSyncClient {
  readonly tabId: string;
  readonly supported: boolean;
  broadcast(type: SyncMessageType, detail?: string): void;
  subscribe(listener: (message: SyncMessage) => void): () => void;
  close(): void;
}

export function createCrossTabSyncClient(
  channelName: string = CHANNEL_NAME,
): CrossTabSyncClient {
  const tabId = createTabId();
  const listeners = new Set<(message: SyncMessage) => void>();
  let channel: BroadcastChannel | null = null;

  try {
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(channelName);
      channel.onmessage = (event: MessageEvent<unknown>) => {
        const data = event.data;
        if (!data || typeof data !== "object") return;
        const msg = data as Partial<SyncMessage>;
        if (
          typeof msg.type !== "string" ||
          !VALID_SYNC_TYPES.has(msg.type as SyncMessageType) ||
          typeof msg.senderId !== "string"
        ) {
          return;
        }
        if (msg.senderId === tabId) return;
        const normalized: SyncMessage = {
          type: msg.type as SyncMessageType,
          senderId: msg.senderId,
          timestamp: typeof msg.timestamp === "string" ? msg.timestamp : new Date().toISOString(),
          detail: typeof msg.detail === "string" ? msg.detail : undefined,
        };
        for (const listener of listeners) {
          listener(normalized);
        }
      };
    }
  } catch {
    channel = null;
  }

  return {
    tabId,
    supported: channel !== null,
    broadcast(type: SyncMessageType, detail?: string) {
      if (!channel) return;
      const message: SyncMessage = {
        type,
        senderId: tabId,
        timestamp: new Date().toISOString(),
        detail,
      };
      try {
        channel.postMessage(message);
      } catch {
        // Ignore closed channel or serialization errors
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    close() {
      listeners.clear();
      try {
        channel?.close();
      } catch {
        // Ignore
      }
      channel = null;
    },
  };
}

let sharedClient: CrossTabSyncClient | null = null;

export function getCrossTabSyncClient(): CrossTabSyncClient {
  if (!sharedClient) {
    sharedClient = createCrossTabSyncClient();
  }
  return sharedClient;
}
