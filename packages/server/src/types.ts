import type { PlayerId, ServerMessage } from '@parlour/shared';

/**
 * The seam between the hub and the transport. `hub.ts` only ever talks to a
 * `Client`; it never imports `ws`. Real sockets and fake test doubles both
 * satisfy this interface, which is what makes the whole hub unit-testable.
 */
export interface Client {
  send(msg: ServerMessage): void;
}

/** A logical player identity, surviving socket drops for the grace window. */
export interface Session {
  readonly id: PlayerId;
  readonly token: string;
  name: string;
  /** The live socket, or null while disconnected. */
  client: Client | null;
  connected: boolean;
  lobbyId: string | null;
  graceTimer: ReturnType<typeof setTimeout> | null;
}

/** A session's membership within one lobby. */
export interface Member {
  readonly session: Session;
  seated: boolean;
  isHost: boolean;
  /** Monotonic join order — drives seat assignment and host handoff. */
  readonly order: number;
  /** Last view JSON sent to this member, for cheap equality de-duping. */
  lastViewJson: string | null;
}
