import {
  cancelStroke,
  createBallMachine,
  createDoublesDrill,
  createGameState,
  createRallyHand,
  createTeamMatch,
  createTeamRally,
  createTraining,
  presentBall,
  SIMULATION_HZ,
  startMatch,
  stepBallMachine,
  stepDoublesDrill,
  stepRallyHand,
  stepTeamRally,
  stepTraining,
  stepTrainingHand,
  teamHand,
  type CourtContact,
  type DoublesDrill,
  type LatencyRally,
  type MatchOptions,
  type PaddlePose,
  type PartnerBody,
  type PlayerState,
  type RallyControls,
  type ServeMode,
  type TeamRally,
  type Training,
} from "@table-tennis/game";
import { Vector3 } from "three";

import { createFixedStepClock } from "../../fixed-step";
import type { Controls } from "../../input/controls";
import type { DrawTeam } from "../partner/team";

import { DuelDrill } from "./duel";
import { PracticeLog } from "./practice-log";
import { Stride, type StepListener } from "./steps";
import { recordFlight, sampleFlight, type FlightPath } from "./trajectory";
import type { DrawPaddle } from "./paddle";

export type PracticeImpact = CourtContact | "feed";
type ImpactListener = (hit: PracticeImpact, listenerX: number) => void;
type PracticeInput = Pick<Controls, "step" | "skipTo" | "reset">;

export interface Practice {
  setLink(factory: () => LatencyRally): void;
  setStepListener(listener: StepListener | undefined): void;
  setImpactListener(listener: ImpactListener | undefined): void;
  setInput(input: PracticeInput | undefined): void;
  advance(timestamp: number): void;
  suspend(): void;
  setPaused(paused: boolean, rehearse?: boolean): void;
  setAutomatic(automatic: boolean): void;
  restart(
    controls?: RallyControls,
    alternate?: boolean,
    serve?: ServeMode,
    match?: MatchOptions,
  ): void;
  log: PracticeLog;
  doubles?: DoublesDrill;
  team?: TeamRally;
  duel?: DuelDrill;
}

type Draw = (
  path: Pick<FlightPath, "samples" | "contacts">,
  time: number,
  ready: number,
  feed: number,
  log: PracticeLog,
  training?: Training,
  team?: TeamRally,
) => void;

export type DrawPlayer = (x: number, z: number, manual: boolean) => void;
export interface Gaze {
  eyes: Vector3;
  head: Vector3;
}

export interface DrawPartner {
  (...args: [...Parameters<DrawPaddle>, Training, number, Gaze]): void;
  body?: PartnerBody;
}

function initialTeam(match?: MatchOptions): TeamRally {
  return match ? createTeamMatch(startMatch(match)) : createTeamRally();
}

function practicePlayer(): PlayerState {
  const seat = createGameState("singles").home[0];
  if (!seat)
    throw new Error("Missing practice player");
  return seat;
}

// Physics and rendering share both world poses and the exact impact times.
export function createPractice(
  draw: Draw,
  drawPaddle?: DrawPaddle,
  drawPlayer?: DrawPlayer,
  controls: RallyControls = { block: true },
  drawPartner?: DrawPartner,
  serve?: ServeMode,
  match?: MatchOptions,
  extra?: DrawPaddle | { drawTeam: DrawTeam } | DuelDrill,
): Practice {
  const log = new PracticeLog();
  let alternate = false;
  let link: (() => LatencyRally) | undefined;
  let network: LatencyRally | undefined;
  const drawMate = typeof extra === "function" ? extra : undefined;
  const drawTeam = typeof extra === "object" && "drawTeam" in extra ? extra.drawTeam : undefined;
  const duel = extra instanceof DuelDrill ? extra : undefined;
  const team = drawTeam && initialTeam(match);
  const doubles = drawMate ? createDoublesDrill() : undefined;
  let previousMate = doubles?.mate.hand.blade;
  function localSeat(): DoublesDrill["local"] | undefined {
    return duel?.probe.live.home ?? team?.pair.local ?? doubles?.local;
  }
  let player = localSeat()?.player ?? practicePlayer();
  const previousFeet = { ...player.position };
  let input: PracticeInput | undefined;
  let stride = new Stride();
  let mateStride = doubles ? new Stride() : undefined;
  let onStep: StepListener | undefined;
  let onImpact: ImpactListener | undefined;
  let hand = localSeat()?.hand ?? createRallyHand(player);
  const training = drawPartner ? createTraining(serve, 0, match && startMatch(match)) : undefined;
  let current = readyBlade();
  let previous = current;

  const gaze = { eyes: new Vector3(), head: new Vector3() };
  let previousPartner = training?.partner;
  const continuous = !!(training || team || duel);
  let machine = duel?.probe.live ?? training ?? team ?? doubles ?? createBallMachine();
  const loadTicks = -machine.age;
  let track = recordFlight(machine.ball, machine.age / SIMULATION_HZ);
  let clock = createFixedStepClock(step, skip);
  let frozen = false;
  let rehearsal: ReturnType<typeof createFixedStepClock> | undefined;

  function readyBlade(): PaddlePose {
    if (team?.service?.seat === "home:1")
      return teamHand(team, controls);
    return (
      training?.service?.server === "player"
        ? stepTrainingHand(training, hand, player, controls)
        : hand.blade
    );
  }

  function skip(time: number): void {
    if (!duel)
      cancelStroke(hand);
    input?.skipTo(time);
  }

  function rememberPose(): void {
    previous = current;
    Object.assign(previousFeet, player.position);
  }

  function move(endMs: number): void {
    rememberPose();
    const sample = input?.step(endMs);
    if (rehearsal && training?.service && training.service.phase !== "live")
      return;
    log.sample(machine, player, hand, controls, alternate, !!rehearsal, sample);
    if (team && !rehearsal) {
      current = teamHand(team, controls, sample);
      return;
    }
    if (training && !rehearsal) {
      current = stepTrainingHand(network?.local ?? training, hand, player, controls, sample);
      return;
    }
    const live = sample && !rehearsal && machine.age >= 0 && !machine.struck;
    current = stepRallyHand(hand, player, controls, sample, live ? machine.ball : undefined);
  }

  function step(endMs: number): void {
    if (training?.match?.winner || team?.match?.winner)
      return;
    if (duel) {
      rememberPose();
      const sample = input?.step(endMs);
      advanceBall(() => {
        const hits = duel.step(controls.block, sample);
        player = duel.probe.live.home.player;
        hand = duel.probe.live.home.hand;
        return hits;
      });
      current = hand.blade;
      return;
    }
    move(endMs);
    const sweep = { from: previous, to: current };
    if (network && training) {
      network.step(
        sweep,
        player.position,
        drawPartner?.body,
        ({ state, hits }) => {
          advanceBall(() => {
            Object.assign(machine, state);
            return hits;
          });
        },
      );
      for (const hit of network.lateImpacts())
        onImpact?.(hit, player.position.x);
      return;
    }
    if (team)
      return advanceBall(() => stepTeamRally(team, sweep));
    previousMate = doubles?.mate.hand.blade;
    advanceBall(
      () =>
        training
          ? stepTraining(training, sweep, drawPartner?.body)
          : doubles ? stepDoublesDrill(doubles, sweep) : stepBallMachine(machine, sweep, alternate),
    );
  }

  function advanceBall(simulate: () => CourtContact[]): void {
    previousPartner = training?.partner;
    const feed = machine.feed;
    const outgoing = machine.struck;
    const live = !training?.outcome && !team?.outcome && !duel?.probe.live.outcome;
    const age = machine.age;
    const hits = simulate();
    if (duel?.network && machine.age === age && feed === machine.feed)
      return;
    if (feed !== machine.feed || machine.age < age)
      beginFlight();
    recordImpacts(hits, live);
    if (onStep)
      stride.update(player, training, onStep, team);
    if (onStep && doubles && mateStride) {
      const mate = doubles.mate.player;
      mateStride.update(
        mate,
        undefined,
        (step) =>
          onStep?.({
            ...step,
            offset: step.offset + mate.position.x - player.position.x,
            effort: 0.45 * step.effort,
            skid: 0,
          }),
      );
    }
    if (machine.age === 0 && continuous && !team?.service && !training?.service)
      onImpact?.("feed", player.position.x);
    updateLog(feed, outgoing);
  }

  function updateLog(feed: number, outgoing: boolean): void {
    if (duel)
      return;
    if (training)
      log.result(training.outcome ?? (training.struck && training.bounced ? "In" : ""));
    if (feed !== machine.feed || outgoing && !machine.struck)
      log.next();
    if (!training?.service || training.service.phase === "live")
      log.observe(machine, hand, player);
  }

  function beginFlight(): void {
    if (training?.service?.server === "player")
      presentBall(machine.ball, player);
    previousPartner = training?.partner;
    track = recordFlight(machine.ball, machine.age / SIMULATION_HZ);
  }

  function recordImpacts(hits: CourtContact[], live: boolean): void {
    if (machine.age === 0 && !team?.service && !training?.service) {
      // Spin starts at release. Retain the last unspun sample so the ball
      // and the partner's paddle meet on the same interpolated frame.
      const before = track.last;
      track = recordFlight(machine.ball);
      if (continuous)
        track.samples.unshift(before);
    }
    if (machine.age <= 0 && !continuous)
      return;
    const end = machine.age / SIMULATION_HZ;
    // Emit each impact once from the simulation, independent of how many
    // display frames interpolate the same contact.
    for (const hit of hits) {
      track.contact(hit, end - 1 / SIMULATION_HZ + hit.time);
      if (doubles && hit.kind === "paddle")
        log.contact(doubles.lastHit);
      if (live)
        onImpact?.(hit, player.position.x);
    }
    track.record(machine.ball, end);
    if (continuous)
      trimHistory();
  }

  function trimHistory(): void {
    // A rally has no fixed end time. Only interpolate the current tick
    // and retain a short impact history for the net response.
    if (track.samples.length > 16)
      track.samples.splice(0, track.samples.length - 8);
    if (track.contacts.length > 8)
      track.contacts.shift();
  }

  function displayPlayer(alpha: number): void {
    duel?.draw(alpha);
    drawPaddle?.(previous, current, alpha);
    if (doubles && previousMate)
      drawMate?.(previousMate, doubles.mate.hand.blade, rehearsal ? 1 : alpha);
    drawPlayer?.(
      previousFeet.x + (player.position.x - previousFeet.x) * alpha,
      previousFeet.z + (player.position.z - previousFeet.z) * alpha,
      hand.paddle.manual,
    );
  }

  // After game point the input and ball clocks stop. Give only the
  // opponent time to finish the stroke and acknowledge the result.
  let finishTicks = 0;
  const finish = createFixedStepClock(() => finishTicks++);

  function display(alpha: number): void {
    displayPlayer(alpha);
    const phase = network?.time(alpha) ?? alpha;
    const age = machine.age - 1 + phase;
    // Rehearsal has its own clock. Only the ball clock can move the partner.
    if (team && drawTeam) {
      sampleFlight(track, age / SIMULATION_HZ, gaze.eyes);
      sampleFlight(track, (age - 4) / SIMULATION_HZ, gaze.head);
      drawTeam(team, age, phase, gaze);
    }
    if (training && previousPartner) {
      sampleFlight(track, age / SIMULATION_HZ, gaze.eyes);
      sampleFlight(track, (age - 4) / SIMULATION_HZ, gaze.head);
      const blend = Math.min(1, Math.max(0, phase));
      const poseAge = (network?.partnerAge ?? training.age) - 1 + blend;
      const pose = network?.partnerAt(age);
      if (pose)
        drawPartner?.(pose, pose, 1, training, age, gaze);
      else
        drawPartner?.(previousPartner, training.partner, blend, training, poseAge, gaze);
    }
    const ready = loadTicks > 0 && age < 0 ? Math.max(0, 1 + age / loadTicks) : 0;
    const time = (continuous ? age : Math.max(0, age)) / SIMULATION_HZ;
    draw(track, time, ready, machine.feed, log, training, team);
  }

  display(0);
  return {
    log,
    doubles,
    team,
    duel,
    setLink(factory) {
      link = factory;
      network = link();
    },
    setStepListener(listener) {
      onStep = listener;
    },
    setImpactListener(listener) {
      onImpact = listener;
    },
    setInput(source) {
      input = source;
    },
    advance(timestamp) {
      if (duel?.finished)
        return;
      if (training?.match?.winner || team?.match?.winner) {
        if (finishTicks < 2.4 * SIMULATION_HZ) {
          const alpha = finish.advance(timestamp);
          const age = machine.age + finishTicks + alpha;
          if (training)
            drawPartner?.(training.partner, training.partner, 1, training, age, gaze);
          if (team)
            drawTeam(team, age, 1, gaze);
        }
        return;
      }
      if (frozen)
        return;
      if (rehearsal) {
        const alpha = rehearsal.advance(timestamp);
        displayPlayer(alpha);
      } else {
        const alpha = clock.advance(timestamp, duel?.network?.client.prediction.pace);
        display(alpha);
      }
    },
    suspend() {
      if (!duel)
        cancelStroke(hand);
      clock.pause();
      rehearsal?.pause();
      finish.pause();
      input?.reset();
    },
    setAutomatic(automatic) {
      duel?.network?.setAutomatic(automatic);
      hand.paddle.manual = !automatic;
    },
    setPaused(value, rehearse = !match && !team && !duel) {
      duel?.network?.client.ready(!value);
      frozen = value && !rehearse;
      if (value && rehearse)
        cancelStroke(hand);
      clock.pause();
      // Rehearse without consuming the fractional tick of the paused feed.
      rehearsal = value && rehearse ? createFixedStepClock(move, skip) : undefined;
      if (rehearse)
        rememberPose();
    },
    restart(options = controls, vary = alternate, mode = serve, next = match) {
      match = next;
      serve = mode;
      input?.skipTo(performance.now());
      controls = options;
      alternate = vary;
      log.next();
      finishTicks = 0;
      finish.pause();
      network = link?.();
      stride = new Stride();
      if (team)
        Object.assign(
          team,
          match ? createTeamMatch(startMatch(match)) : createTeamRally(team.difficulty),
        );
      if (doubles) {
        Object.assign(doubles, createDoublesDrill(doubles.pattern));
        mateStride = new Stride();
        previousMate = doubles.mate.hand.blade;
      }
      if (duel) {
        duel.restart(match?.first === "player" ? "home" : "away");
        machine = duel.probe.live;
      }
      player = localSeat()?.player ?? practicePlayer();
      hand = localSeat()?.hand ?? createRallyHand(player);
      if (training)
        Object.assign(
          training,
          createTraining(serve, 0, match && startMatch(match)),
          { best: training.best },
        );
      else if (!doubles && !team && !duel)
        Object.assign(machine, createBallMachine());
      current = readyBlade();
      beginFlight();
      rememberPose();
      clock = createFixedStepClock(step, skip);
      rehearsal = undefined;
      frozen = false;
      display(0);
    },
  };
}
