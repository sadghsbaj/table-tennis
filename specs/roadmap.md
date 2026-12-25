# Table Tennis roadmap

Aim for the rhythm of a good amateur rally. An ordinary return should feel
natural. Winning the point takes placement, pace and a good read of the opponent.
Lean toward simulation while keeping contact forgiving.

Each phase ends with a small playable or measurable result. Revisit the feel
of the previous step before adding another mechanic.

| Phase | Focus                                                                                                                        | Ready to move on when…                                                                                  |
| ----- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 0     | [Game design](design/gameplay.md)                                                                                            | We can describe a safe return, a risky shot and how to compare camera views.                            |
| 1     | [Simulation and rendering](adrs/0001-workspace.md)                                                                           | A fixed-step replay produces the same state at 30, 60 and 144 render FPS.                               |
| 2     | [Court and camera](adrs/0002-rendering.md)                                                                                   | Players can judge a bounce and see contact from the center and both corners.                            |
| 3     | Ball physics                                                                                                                 | Repeatable shots cover bounce, net contact, drag and shots that land long.                              |
| 4     | [Rally controls](plans/007-rally-controls.md)                                                                                | Players can repeat a safe return, aim a drive and deliberately curve a shot in practice.                |
| 5     | [Singles](plans/008-training-rally.md), [animated partner](plans/009-animated-partner.md) and [serves](plans/010-service.md) | A full local game against a bot includes serves, scoring, pause and restart.                            |
| 6     | Presentation                                                                                                                 | One finished court, animated players, sound and a readable HUD make each contact clear.                 |
| 7     | Depth and doubles                                                                                                            | Spin, bot difficulty and 2v2 with a bot partner hold up in playtests.                                   |
| 8     | Online play                                                                                                                  | Friends can invite each other, finish 1v1 and 2v2 matches and agree on the score under realistic delay. |

Use the [local prototype plan](plans/001-local-prototype.md) for phases 1–5,
starting with [1.1 WebGL 2 canvas](plans/002-webgl-canvas.md).
Test simulated latency as soon as returns work. Decide on transport and hosting
after measuring the real connection. Revisit 2v1, shared pauses and statistics later.
