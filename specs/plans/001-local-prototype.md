# First local prototype

The first playable milestone is one repeatable rally against a bot. Work in
small steps and review the feel of each change before adding another mechanic.

1. **Court and camera.** Try a stylized table, net and ball. Check whether a
   player can judge depth and bounce position at different window sizes.
2. **Ball flight.** Simulate a single shot at a fixed time step. Test table,
   net and out-of-bounds cases independently of rendering. Replay the same
   inputs at different render frame rates and compare the results.
3. **One return.** Try keyboard movement and one timed mouse action. Compare
   early, centered and late contact. Check that the player understands misses.
4. **Rally.** Add a bot, a point decision and a quick restart. Test singles
   before adding a partner, doubles positioning or more shot types.

## Later networking experiment

Run two local simulations with artificial delay and jitter. Try sending
timestamped inputs, confirmed shots and occasional state snapshots. Check
whether a late correction changes a visible hit or point. Measure round-trip
time and jitter on the actual hosting route before picking a transport or
setting a latency budget.
