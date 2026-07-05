import type {
  GameId,
  GameMeta,
  LobbyDetail,
  LobbyStatus,
  LobbySummary,
  LobbyVisibility,
} from '@parlour/shared';
import type { Match } from './match.js';
import type { Member, Session } from './types.js';

/**
 * One room: its members, visibility, and (when playing) the running match.
 * The Lobby is a data holder with small pure queries; all messaging and
 * timer orchestration lives in the Hub.
 */
export class Lobby {
  status: LobbyStatus = 'open';
  match: Match | null = null;
  lastResult: { winners: string[]; summary: string } | null = null;
  readonly members: Member[] = [];
  private orderCounter = 0;

  constructor(
    readonly id: string,
    readonly code: string,
    readonly gameId: GameId,
    readonly visibility: LobbyVisibility,
    /** Fixed match seed if supplied at creation; else random per match. */
    readonly seed: number | undefined,
    readonly createdAt: number,
  ) {}

  addMember(session: Session, seated: boolean, isHost: boolean): Member {
    const member: Member = {
      session,
      seated,
      isHost,
      order: this.orderCounter++,
      lastViewJson: null,
    };
    this.members.push(member);
    return member;
  }

  removeMember(member: Member): void {
    const i = this.members.indexOf(member);
    if (i >= 0) this.members.splice(i, 1);
  }

  member(session: Session): Member | undefined {
    return this.members.find((m) => m.session === session);
  }

  host(): Member | undefined {
    return this.members.find((m) => m.isHost);
  }

  /** Seated members in join order — the seat assignment for a new match. */
  seatedMembers(): Member[] {
    return this.members.filter((m) => m.seated).sort((a, b) => a.order - b.order);
  }

  seatedCount(): number {
    return this.members.reduce((n, m) => n + (m.seated ? 1 : 0), 0);
  }

  /** The longest-present member — inherits the host role on handoff. */
  oldest(): Member | undefined {
    return this.members.reduce<Member | undefined>(
      (best, m) => (best === undefined || m.order < best.order ? m : best),
      undefined,
    );
  }

  toSummary(meta: GameMeta): LobbySummary {
    return {
      id: this.id,
      code: this.code,
      gameId: this.gameId,
      hostName: this.host()?.session.name ?? '',
      seatedCount: this.seatedCount(),
      maxPlayers: meta.maxPlayers,
      status: this.status,
    };
  }

  /** Per-viewer detail — `startBlocked` is relative to who is looking. */
  toDetail(meta: GameMeta, viewer: Session): LobbyDetail {
    return {
      id: this.id,
      code: this.code,
      gameId: this.gameId,
      visibility: this.visibility,
      status: this.status,
      members: this.members.map((m) => ({
        id: m.session.id,
        name: m.session.name,
        seated: m.seated,
        isHost: m.isHost,
        connected: m.session.connected,
      })),
      startBlocked: this.startBlocked(meta, viewer),
      lastResult: this.lastResult,
    };
  }

  private startBlocked(meta: GameMeta, viewer: Session): string | null {
    if (this.status === 'playing') return 'A game is in progress';
    const host = this.host();
    if (!host || host.session !== viewer) return 'Only the host can start';
    const seated = this.seatedCount();
    if (seated < meta.minPlayers) return `Need at least ${meta.minPlayers} seated players`;
    if (seated > meta.maxPlayers) return `Only ${meta.maxPlayers} players can be seated`;
    return null;
  }
}
