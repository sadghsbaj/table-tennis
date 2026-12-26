// One direction of a reliable ordered link. A late packet also holds the
// packets behind it. Each direction and player gets a separate jitter stream.
interface Link {
  rtt: number;
  jitter: number;
  stall: number;
}

export const links = {
  split: { label: "20 / 90", you: 20, blue: 90, jitter: 0, stall: 0 },
  reverse: { label: "90 / 20", you: 90, blue: 20, jitter: 0, stall: 0 },
  jitter: { label: "Jitter", you: 50, blue: 100, jitter: 20, stall: 0 },
  stalls: { label: "Stalls", you: 50, blue: 100, jitter: 20, stall: 180 },
};

export type Profile = keyof typeof links;

export function profileFor(key: string | null): Profile | undefined {
  return key && Object.hasOwn(links, key) ? key as Profile : undefined;
}

export function linkFor(profile: Profile | undefined, delay: number, peer: boolean): Link {
  if (!profile)
    return { rtt: delay, jitter: 0, stall: 0 };
  const preset = links[profile];
  return { rtt: peer ? preset.blue : preset.you, jitter: preset.jitter, stall: preset.stall };
}

export class Channel {
  private due = 0;
  private seed: number;
  private nextStall: number;
  private readonly link: Link;

  constructor(link: Link, stream: number) {
    this.link = link;
    this.seed = 193 + stream * 179;
    this.nextStall = 100 + 73 * stream;
  }

  schedule(now: number, playing: boolean): number {
    const { rtt, jitter, stall } = this.link;
    this.seed = Math.imul(this.seed, 1664525) + 1013904223 >>> 0;
    const spread = jitter * (this.seed / 2147483648 - 1);
    // Stagger the four directions so a burst is followed by clear play.
    const extra = playing && --this.nextStall === 0;
    if (extra)
      this.nextStall = 420;
    this.due = Math.max(this.due, now + rtt / 2 + spread + (extra ? stall : 0));
    return this.due;
  }
}

// A single timer per direction also preserves ordering when browser timers
// are clamped or several packets are released at the same instant.
export class Delivery {
  private readonly channel: Channel;
  private queue: { at: number; run: () => void }[] = [];
  private timer = 0;

  constructor(link: Link, stream: number) {
    this.channel = new Channel(link, stream);
  }

  send(run: () => void, playing: boolean): void {
    const now = performance.now();
    const at = this.channel.schedule(now, playing);
    if (!this.queue.length && at <= now)
      return run();
    this.queue.push({ at, run });
    if (!this.timer)
      this.arm(at - now);
  }

  private arm(wait: number): void {
    this.timer = self.setTimeout(
      () => {
        while (this.queue[0] && this.queue[0].at <= performance.now() + 0.5)
          this.queue.shift()?.run();
        this.timer = 0;
        if (this.queue[0])
          this.arm(this.queue[0].at - performance.now());
      },
      Math.ceil(wait),
    );
  }

  clear(): void {
    clearTimeout(this.timer);
    this.timer = 0;
    this.queue = [];
  }
}
