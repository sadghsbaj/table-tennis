import { randomUUID } from "node:crypto";

import { decodeLook } from "@table-tennis/game";
import type {
  LobbyView,
  PlayerCard,
  Sky,
  SocialAction,
  SocialState,
  TableOptions,
  Team,
} from "@table-tennis/game";

import { Room } from "./room";

const skies: Sky[] = ["Sunny", "Cloudy", "Rain", "Snow"];
const grace = 60000;

export interface Presence {
  publish(state: SocialState): void;
  replace(): void;
}

interface Member {
  id: string;
  name: string;
  character?: string;
  link?: Presence;
  expires: number;
  busy: boolean;
  lobby?: Lobby;
  invitation?: Invitation;
  notice?: string;
  token: string;
  release?: () => void;
}

interface Invitation {
  id: string;
  lobby: Lobby;
  target: Member;
  expires: number;
}

interface Lobby {
  id: string;
  host: Member;
  guest?: Member;
  options: TableOptions;
  ready: boolean;
  outgoing?: Invitation;
  match?: { room: Room; weather: Sky; reportId: string; home?: string; away?: string };
}

interface Admission {
  id: string;
  room: Room;
  side: Team;
  attach(release: () => void): void;
}

function status(member: Member): PlayerCard["status"] {
  if (!member.link)
    return "Reconnecting";
  if (member.busy || member.lobby?.match)
    return "Playing";
  return member.lobby ? "In lobby" : "Online";
}

function card(member: Member): PlayerCard {
  return { id: member.id, name: member.name, character: member.character, status: status(member) };
}

function view(lobby: Lobby, member: Member): LobbyView {
  const { host, guest, options, ready, match, outgoing } = lobby;
  return {
    id: lobby.id,
    host: card(host),
    guest: guest && card(guest),
    options,
    ready,
    outgoing: outgoing && card(outgoing.target),
    ticket: match &&
      {
        weather: match.weather,
        character: host === member ? match.home : match.away,
        opponent: host === member ? match.away : match.home,
        reportId: match.reportId,
        side: host === member ? "home" : "away",
        token: member.token,
      },
  };
}

function valid(options?: TableOptions): boolean {
  return (
    !!options &&
    (options.weather === "Random" || skies.includes(options.weather)) &&
    ["Random", "Host", "Guest"].includes(options.first)
  );
}

function settings({ weather, first }: TableOptions): TableOptions {
  return { weather, first };
}

function cancel(invite?: Invitation, reason?: string, notice?: string): void {
  if (!invite)
    return;
  const { target, lobby } = invite;
  target.invitation = lobby.outgoing = undefined;
  if (reason)
    lobby.host.notice = target.name + reason;
  if (notice)
    target.notice = notice;
}

function finish(lobby: Lobby): void {
  lobby.match = undefined;
  lobby.ready = false;
  lobby.host.release?.();
  lobby.guest?.release?.();
}

function leave(member: Member): void {
  const lobby = member.lobby;
  if (!lobby)
    return;
  finish(lobby);
  cancel(lobby.outgoing, undefined, member.name + " closed the lobby");
  member.lobby = undefined;
  if (lobby.host === member) {
    if (lobby.guest) {
      lobby.guest.lobby = undefined;
      lobby.guest.notice = member.name + " closed the lobby";
    }
  } else {
    lobby.host.notice = member.name + " left the lobby";
    lobby.guest = undefined;
  }
}

function answer(member: Member, id: string, accepted: boolean): void {
  const invite = member.invitation;
  if (!invite || invite.id !== id) {
    member.notice = "Invitation no longer available";
    return;
  }
  cancel(invite, accepted ? undefined : " declined your invitation");
  if (accepted) {
    invite.lobby.guest = member;
    member.lobby = invite.lobby;
    invite.lobby.host.notice = member.name + " joined";
  }
}

function start(lobby: Lobby): void {
  if (!lobby.ready || !lobby.guest?.link)
    return;
  const { weather, first } = lobby.options;
  const home = first === "Random" ? Math.random() < 0.5 : first === "Host";
  lobby.host.token = randomUUID();
  lobby.guest.token = randomUUID();
  lobby.match = {
    // Pin both looks for the whole match, including resuming from another tab.
    home: lobby.host.character,
    away: lobby.guest.character,
    // Both players can pair exported reports without exposing either seat.
    reportId: randomUUID().replaceAll("-", "").slice(0, 12),
    room: new Room(home ? "home" : "away"),
    weather: weather === "Random"
      ? skies[Math.floor(Math.random() * skies.length)] ?? "Sunny"
      : weather,
  };
}

function setup(lobby: Lobby, member: Member, action: SocialAction): void {
  if (action.type === "ready" && member === lobby.guest && typeof action.active === "boolean") {
    const { weather, first } = lobby.options;
    if (
      valid(action.options) && action.options.weather === weather && action.options.first === first
    )
      lobby.ready = action.active;
    return;
  }
  if (member !== lobby.host)
    return;
  if (action.type === "settings") {
    const next = { ...lobby.options, ...action.options };
    if (
      valid(next) && (next.weather !== lobby.options.weather || next.first !== lobby.options.first)
    ) {
      lobby.options = settings(next);
      lobby.ready = false;
    }
  }
  if (action.type === "start")
    start(lobby);
  if (action.type === "cancel")
    cancel(lobby.outgoing, undefined, member.name + " cancelled the invitation");
}

// Identity keys never leave the server. Directory IDs are short-lived and
// cannot be used to claim a seat. A fresh control socket retires the old tab.
export class LobbyDirectory {
  private members = new Map<string, Member>();

  connect(user: string, name: string, link: Presence, now: number): void {
    this.expire(now);
    const old = this.members.get(user);
    const member: Member = old ?? { id: randomUUID(), name, token: "", expires: 0, busy: false };
    const previous = member.link;
    member.link = link;
    member.name = name;
    member.token = randomUUID();
    member.release?.();
    previous?.replace();
    this.members.set(user, member);
    this.publish();
  }

  disconnect(user: string, link: Presence, now: number): void {
    const member = this.members.get(user);
    if (!member || member.link !== link)
      return;
    member.link = undefined;
    member.expires = now + grace;
    member.release?.();
    this.publish();
  }

  expire(now: number): void {
    let changed = false;
    for (const [user, member] of this.members) {
      if (member.invitation && member.invitation.expires <= now) {
        cancel(member.invitation, " did not respond", "Invitation expired");
        changed = true;
      }
      if (!member.link && member.expires <= now) {
        cancel(member.invitation, " went offline");
        leave(member);
        this.members.delete(user);
        changed = true;
      }
    }
    if (changed)
      this.publish();
  }

  seat(user: string, token: string): Admission | undefined {
    const member = this.members.get(user);
    const lobby = member?.lobby;
    if (!member?.link || !lobby?.match || member.token !== token)
      return;
    return {
      id: lobby.id,
      room: lobby.match.room,
      side: member === lobby.host ? "home" : "away",
      attach(release) {
        member.release = () => {
          member.release = undefined;
          release();
        };
      },
    };
  }

  receive(user: string, link: Presence, action: SocialAction, now: number): void {
    this.expire(now);
    const member = this.members.get(user);
    if (!member || member.link !== link || !action || typeof action.type !== "string")
      return;
    this.apply(member, action, now);
    this.publish();
  }

  private apply(member: Member, action: SocialAction, now: number): void {
    if (action.type === "character") {
      if (decodeLook(action.character))
        member.character = action.character;
      return;
    }
    if (action.type === "busy" && !member.lobby && typeof action.active === "boolean") {
      member.busy = action.active;
      if (member.busy)
        cancel(member.invitation, " started playing");
      return;
    }
    if (member.busy)
      return;
    if (action.type === "create" && !member.lobby && valid(action.options)) {
      cancel(member.invitation, " created a lobby");
      member.lobby = {
        id: randomUUID(),
        host: member,
        ready: false,
        options: settings(action.options),
      };
      return;
    }
    if (action.type === "accept" || action.type === "decline")
      return answer(member, action.invitation, action.type === "accept");
    this.manage(member, action, now);
  }

  private manage(member: Member, action: SocialAction, now: number): void {
    const lobby = member.lobby;
    if (!lobby || !("lobby" in action) || lobby.id !== action.lobby)
      return;
    if (action.type === "leave")
      return leave(member);
    if (lobby.match) {
      if (action.type === "return")
        finish(lobby);
      return;
    }
    if (action.type === "invite" && member === lobby.host)
      return this.invite(lobby, action.player, now);
    setup(lobby, member, action);
  }

  private invite(lobby: Lobby, id: string, now: number): void {
    const target = Array.from(this.members.values()).find((other) => other.id === id);
    if (
      lobby.guest || lobby.outgoing || !target || target.invitation || status(target) !== "Online"
    ) {
      lobby.host.notice = "Player unavailable";
      return;
    }
    target.invitation = lobby.outgoing = { id: randomUUID(), lobby, target, expires: now + grace };
  }

  private publish(): void {
    const online = Array.from(this.members.values()).filter((member) => member.link);
    const people = online.map(card);
    for (const member of online) {
      const { invitation, lobby } = member;
      member.link?.publish({
        me: card(member),
        people: people.filter((person) => person.id !== member.id),
        lobby: lobby && view(lobby, member),
        invite: invitation &&
          {
            id: invitation.id,
            from: card(invitation.lobby.host),
            options: invitation.lobby.options,
          },
        notice: member.notice,
      });
      member.notice = undefined;
    }
  }
}
