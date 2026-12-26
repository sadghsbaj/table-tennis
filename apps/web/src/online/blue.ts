import { DuelOpponent, SIMULATION_HZ } from "@table-tennis/game";

import { DuelClient, type Connection } from "./client";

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
        opponent = new DuelOpponent();
        due = now;
      }
      if (!client.playing)
        return;
      client.prediction.reconcile();
      due = Math.max(due, now - 80);
      while (due <= now) {
        client.step(opponent.sample(client.prediction.live, data.side));
        due += 1000 / SIMULATION_HZ;
      }
    },
    6,
  );
};
