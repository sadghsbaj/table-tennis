import { expect, test } from "vitest";
import type { SocialAction, SocialState, TableOptions } from "@table-tennis/game";

import { LobbyDirectory, type Presence } from "./lobby";

const options: TableOptions = { weather: "Random", first: "Guest" };

class Player implements Presence {
  private readonly directory: LobbyDirectory;
  private readonly user: string;
  private latest?: SocialState;
  replaced = false;

  constructor(directory: LobbyDirectory, user: string, now = 0) {
    this.directory = directory;
    this.user = user;
    directory.connect(user, user, this, now);
  }

  get state(): SocialState {
    if (!this.latest)
      throw new Error("Missing lobby state");
    return this.latest;
  }

  publish(data: SocialState): void {
    this.latest = data;
  }

  replace(): void {
    this.replaced = true;
  }

  send(action: SocialAction, now = 0): void {
    this.directory.receive(this.user, this, action, now);
  }

  drop(now = 0): void {
    this.directory.disconnect(this.user, this, now);
  }
}

function setup(): {
  directory: LobbyDirectory;
  host: Player;
  guest: Player;
  lobby: string;
  invitation: string;
  invite: Extract<SocialAction, { type: "invite" }>;
  ready: Extract<SocialAction, { type: "ready" }>;
} {
  const directory = new LobbyDirectory();
  const host = new Player(directory, "Alex");
  const guest = new Player(directory, "Sam");
  host.send({ type: "create", options });
  const lobby = host.state.lobby?.id ?? "";
  const invite = { type: "invite", lobby, player: guest.state.me.id } as const;
  const ready = { type: "ready", lobby, active: true, options } as const;
  host.send(invite);
  const invitation = guest.state.invite?.id ?? "";
  return { directory, host, guest, lobby, invite, ready, invitation };
}

test("only the invited player may answer, even with two hosts competing for one seat", () => {
  const { directory, host, guest, invitation, invite, lobby } = setup();
  const other = new Player(directory, "Kim");
  other.send({ type: "create", options });
  other.send({ ...invite, lobby: other.state.lobby?.id ?? "" });
  expect(other.state.notice).toBe("Player unavailable");
  other.send({ type: "accept", invitation });
  expect(host.state.lobby?.guest).toBeUndefined();
  host.send({ type: "cancel", lobby });
  host.send(invite);
  guest.send({ type: "accept", invitation });
  expect(guest.state.invite?.id).not.toBe(invitation);
  expect(guest.state.lobby).toBeUndefined();
  guest.send({ type: "decline", invitation: guest.state.invite?.id ?? "" });
  expect(host.state.notice).toMatch(/Sam declined/);
  expect(host.state.lobby?.outgoing).toBeUndefined();
});

test("invitations expire and a local game makes its player unavailable", () => {
  const { directory, host, guest, invitation, invite } = setup();
  directory.expire(59999);
  expect(guest.state.invite?.id).toBe(invitation);
  guest.send({ type: "accept", invitation }, 60000);
  expect(guest.state.lobby).toBeUndefined();
  expect(host.state.lobby?.outgoing).toBeUndefined();
  host.send(invite, 60001);
  guest.send({ type: "busy", active: true }, 60002);
  expect(guest.state.invite).toBeUndefined();
  expect(host.state.people[0]?.status).toBe("Playing");
  host.send(invite, 60003);
  expect(host.state.notice).toBe("Player unavailable");
  guest.send({ type: "busy", active: false }, 60004);
  host.send(invite, 60005);
  expect(guest.state.invite?.from.name).toBe("Alex");
});

test("only the host sets the rules and starts after the guest approved those rules", () => {
  const { host, guest, lobby, invitation, ready } = setup();
  guest.send({ type: "accept", invitation });
  const change = { type: "settings", lobby, options: { first: "Host", weather: "Rain" } } as const;
  guest.send(change);
  host.send(ready);
  host.send({ type: "start", lobby });
  expect(host.state.lobby).toMatchObject({ options, ready: false });
  expect(host.state.lobby?.ticket).toBeUndefined();
  guest.send(ready);
  guest.send({ type: "start", lobby });
  expect(host.state.lobby?.ticket).toBeUndefined();
  expect(host.state.lobby?.ready).toBe(true);
  host.send(change);
  guest.send(ready);
  expect(host.state.lobby?.ready).toBe(false);
  guest.send({ ...ready, options: change.options });
  host.send({ type: "start", lobby });
  expect(guest.state.lobby?.ticket).toMatchObject({ side: "away", weather: "Rain" });
  const reportId = guest.state.lobby?.ticket?.reportId;
  expect(reportId).toMatch(/^[a-f0-9]{12}$/);
  expect(reportId).toBe(host.state.lobby?.ticket?.reportId);
  expect(reportId).not.toBe(lobby);
  expect(reportId).not.toBe(guest.state.lobby?.ticket?.token);
  guest.send({ type: "return", lobby });
  expect(host.state.lobby?.ticket).toBeUndefined();
  expect(host.state.lobby?.ready).toBe(false);
  guest.send({ ...ready, options: change.options });
  host.send({ type: "start", lobby });
  expect(host.state.lobby?.ticket?.reportId).toBeDefined();
  expect(host.state.lobby?.ticket?.reportId).not.toBe(reportId);
  guest.send({ type: "return", lobby });
  guest.send({ type: "leave", lobby });
  expect(host.state.lobby?.guest).toBeUndefined();
  expect(host.state.notice).toMatch(/Sam left/);
});

test(
  "reload replaces the old tab, preserves a pending invitation and recovers both seats",
  () => {
    const { directory, host, guest, lobby, invitation, ready } = setup();
    const second = new Player(directory, "Sam");
    expect(guest.replaced).toBe(true);
    guest.send({ type: "decline", invitation });
    guest.drop();
    expect(second.state.invite?.id).toBe(invitation);
    expect(host.state.people).toHaveLength(1);
    second.send({ type: "accept", invitation });
    second.send(ready);
    second.drop();
    host.send({ type: "start", lobby });
    expect(host.state.lobby?.guest?.status).toBe("Reconnecting");
    expect(host.state.lobby?.ticket).toBeUndefined();
    const returning = new Player(directory, "Sam", 100);
    host.send({ type: "start", lobby }, 200);
    const ticket = returning.state.lobby?.ticket;
    expect(ticket?.weather).toBe(host.state.lobby?.ticket?.weather);
    const token = ticket?.token ?? "";
    const room = directory.seat("Sam", token)?.room;
    expect(room).toBeDefined();
    expect(directory.seat("Alex", token)).toBeUndefined();
    host.drop(300);
    returning.drop(300);
    const back = new Player(directory, "Sam", 60100);
    const owner = new Player(directory, "Alex", 60100);
    expect(back.state.lobby?.ticket?.reportId).toBe(ticket?.reportId);
    expect(directory.seat("Sam", token)).toBeUndefined();
    expect(directory.seat("Sam", back.state.lobby?.ticket?.token ?? "")?.room).toBe(room);
    expect(directory.seat("Alex", owner.state.lobby?.ticket?.token ?? "")?.room).toBe(room);
    owner.send({ type: "leave", lobby }, 60150);
    expect(back.state.lobby).toBeUndefined();
    expect(back.state.notice).toMatch(/closed/);
  },
);

test("a guest who times out frees the seat and an expired host closes the lobby", () => {
  const { directory, host, guest, invitation } = setup();
  guest.send({ type: "accept", invitation });
  guest.drop();
  directory.expire(60000);
  expect(host.state.lobby?.guest).toBeUndefined();
  const another = new Player(directory, "Sam", 60100);
  expect(another.state.lobby).toBeUndefined();
  expect(another.state.me.id).not.toBe(guest.state.me.id);
  host.send(
    { type: "invite", lobby: host.state.lobby?.id ?? "", player: another.state.me.id },
    60200,
  );
  another.send({ type: "accept", invitation: another.state.invite?.id ?? "" }, 60300);
  host.drop(60400);
  directory.expire(120400);
  expect(another.state.lobby).toBeUndefined();
  expect(another.state.notice).toMatch(/closed/);
});

test(
  "rapid rule changes merge on the server and invalid fields cannot replace the rules",
  () => {
    const { host, guest, lobby, invitation } = setup();
    host.send({ type: "settings", lobby, options: { first: "Host" } });
    host.send({ type: "settings", lobby, options: { weather: "Snow" } });
    host.send(
      { type: "settings", lobby, options: { first: "Invalid" } } as unknown as SocialAction,
    );
    expect(guest.state.invite?.options).toEqual({ first: "Host", weather: "Snow" });
    guest.send({ type: "accept", invitation });
    expect(guest.state.lobby?.options).toEqual({ first: "Host", weather: "Snow" });
  },
);

test(
  "appearance follows the seat, survives reconnects and stays fixed during a match",
  () => {
    const { directory, host, guest, lobby, invitation, ready } = setup();
    const a = "v1-1322312";
    const b = "v1-0143241";
    host.send({ type: "character", character: a });
    guest.send({ type: "character", character: b });
    guest.send({ type: "character", character: "v1-9999999" });
    expect(guest.state.invite?.from.character).toBe(a);
    expect(host.state.people[0]?.character).toBe(b);
    guest.send({ type: "accept", invitation });
    guest.send(ready);
    host.send({ type: "start", lobby });
    expect(host.state.lobby?.ticket).toMatchObject({ character: a, opponent: b });
    guest.drop(200);
    const resumed = new Player(directory, "Sam", 500);
    resumed.send({ type: "character", character: a }, 600);
    expect(resumed.state.lobby?.ticket).toMatchObject({ character: b, opponent: a });
    expect(host.state.lobby?.ticket?.opponent).toBe(b);
    resumed.send({ type: "return", lobby }, 700);
    expect(host.state.lobby?.guest?.character).toBe(a);
  },
);
