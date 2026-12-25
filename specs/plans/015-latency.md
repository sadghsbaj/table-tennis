# 7.1 Simulated latency

Can a player read a delayed opponent stroke while keeping immediate control of
their own paddle? Compare identical rally inputs in **Raw** and **Smooth** at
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

## Limits

Both players share symmetric link conditions. The target RTT is split across
the two legs and rounded to simulation ticks. At 80 ms the steady pose age is
10 ticks, about 83 ms. Each leg samples up to half the selected jitter in
either direction. The repeatable loss model assumes every later packet
covers outstanding ticks. This is optimistic for real transport stalls.

The harness uses in-memory tick histories, a bot with a known stroke path and
one browser clock. It does not measure bandwidth, clock drift, human reaction,
score agreement or the Pi route. Next compare two independent browsers with
real input streams and measure the actual round trip before choosing transport.
