import { DuelOpponent, SIMULATION_HZ } from "@table-tennis/game";

import { DuelClient } from "./client";
import type { Connection } from "./socket";

// The solo peer gets its own socket and simulation clock. It only sees
// confirmed inputs and its own prediction, exactly like the human client.
self.onmessage = ({ data }: MessageEvent<Connection>) => {
  const client = new DuelClient(data);
  let opponent = new DuelOpponent();
  let resets = 0;
  let due = performance.now();
  client.ready(true);
  setInterval(
    () => {
      const now = performance.now();
      if (resets !== client.resets) {
        resets = client.resets;
        // A pause or peer reconnect can fall between a bounce and our
        // contact. Keep the read for that shot across a clock restart.
        if (!client.prediction.confirmed.tick)
          opponent = new DuelOpponent();
        due = now;
      }
      if (!client.playing)
        return;
      client.prediction.reconcile();
      due = Math.max(due, now - 80);
      while (due <= now) {
        client.step(
          opponent.sample(client.prediction.live, data.side, client.prediction.confirmed),
        );
        due += 1000 / (SIMULATION_HZ * client.prediction.pace);
      }
    },
    6,
  );
};
