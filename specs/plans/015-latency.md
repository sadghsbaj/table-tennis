# 7.1 Simulated latency

Can a player read a delayed opponent stroke while keeping immediate control of
their own paddle? Compare identical rally inputs in **Raw**, **Smooth** and **Hybrid** at
`/lab#latency`. Watch the far contact, incoming pace and near bounce.

## Model

- Local footwork and paddle movement run at 120 Hz. The client predicts its
  own hits and ball flight. The opening toss is agreed in advance.
- A simulated server consumes timestamped paddle sweeps after an uplink delay.
  It runs the same contact physics, including the lab's animated body collider.
  Confirmed snapshots and poses travel back over a second queue.
- The remote bot can plan a stroke only after receiving the player's hit.
  It has less time to wind up and sends the plan back through the input queue.
  The server resolves contact from the actual stroke. A divergent snapshot
  replaces the prediction and pending local sweeps are replayed.
- Smooth playback adds delay across the table and removes it on the return.
  This changes visible speed and leaves less time to read a fast ball.
  Compare this tradeoff with an abrupt correction in Raw mode.

## 7.1.1 Hybrid playback

Start the forecast only when a stroke plan reaches the client. Advance a
separate copy through the same flight, rubber and body contacts. Retiming
the visible wind-up leaves the collision path alone. The server still
resolves the shot and the local hand uses the original input timeline.
Confirming a previewed contact plays no second sound. The opponent waits
for a confirmed result before reacting to the point.

Measure recent packet age and gradually adjust the far-side buffer up to
seven ticks (58 ms). Ease back to current time as the ball approaches.
Spread residual position errors over nine ticks at most. Stop correcting at
a new impact or on approach to the local player.

For a repeatable stress run, select 200 ms RTT, 30 ms jitter, 5% loss and
150 ms outages. Both directions stop sending every three seconds, starting
two seconds into the run. Compare contacts, final state and near-side ball
samples with the same input sequence. Switch back to steady RTT to compare
peak display buffers.

## Limits

Both players share symmetric link conditions. The target RTT is split across
the two legs and rounded to simulation ticks. At 80 ms the steady pose age is
10 ticks, about 83 ms. Each leg samples up to half the selected jitter in
either direction. The repeatable loss model assumes every later packet
covers outstanding ticks. This is optimistic for real transport stalls.

The harness uses in-memory tick histories, a bot with a known stroke path and
one browser clock. Hybrid benefits from the bot committing to a stroke.
A live mouse stream can change direction until impact. Human opponents
will need separate prediction tests. This setup does not measure bandwidth,
clock drift, human reaction, score agreement or the Pi route. Next compare
two independent browsers with real input streams and measure the actual
round trip before choosing transport.
