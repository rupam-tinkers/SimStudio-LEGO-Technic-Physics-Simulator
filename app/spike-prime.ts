import type { LDrawPlacement } from "./ldraw";

/**
 * LEGO Education SPIKE Prime electronics.
 *
 * LDraw ships every SPIKE motor and sensor as one "shortcut" file holding a rigid body plus
 * a coiled cable frozen in a single pose. Physics needs the opposite: no cable, and the
 * motor's output disc as a part of its own so that it can turn. This module describes both
 * the split and the motors; hole positions live with the other connection maps.
 */

const DRIVE_HUB = "u9363p01";

type Component = {
  part: string;
  /** LDU, in the shortcut's own frame. */
  position: LDrawPlacement["position"];
  /** LDraw colour; omitted means the colour of the shortcut. */
  color?: number;
};

const motorComponents = (body: string): Component[] => [
  { part: body, position: [0, 0, 0] },
  { part: DRIVE_HUB, position: [0, -50, 0], color: 322 },
];

const cabledShortcuts: Record<string, Component[]> = {
  "54696p01c01": motorComponents("u9364c01"),
  "54675c01": motorComponents("u9367c01"),
  "37308c01": [{ part: "37308", position: [0, 0, -49] }],
};

/** Replaces cabled SPIKE shortcuts by their rigid components and counts the cables dropped. */
export const expandCabledShortcuts = (
  rows: LDrawPlacement[],
): { rows: LDrawPlacement[]; cables: number } => {
  let cables = 0;
  const expanded = rows.flatMap((row) => {
    const components = cabledShortcuts[row.part.toLowerCase()];
    if (!components) return [row];
    cables++;
    const m = row.matrix;
    return components.map(({ part, position: [x, y, z], color }) => ({
      part,
      color: color ?? row.color,
      position: [
        row.position[0] + m[0] * x + m[1] * y + m[2] * z,
        row.position[1] + m[3] * x + m[4] * y + m[5] * z,
        row.position[2] + m[6] * x + m[7] * y + m[8] * z,
      ] as LDrawPlacement["position"],
      matrix: [...m] as LDrawPlacement["matrix"],
    }));
  });
  return { rows: expanded, cables };
};

export type SpikeMotor = {
  name: string;
  /** Speed at LEGO's rated load, 135 rpm for both motors, in rad/s. */
  speed: number;
  /**
   * Torque limit in the simulator's units. LEGO rates the medium motor at 3.5 N·cm and the
   * large one at 8 N·cm, both at 135 rpm. The simulator's parts have no real mass, so the
   * medium value is the one that drives a two-motor rover steadily on the default floor and
   * the large value follows from the 8 : 3.5 ratio.
   */
  force: number;
};

const RATED_SPEED = (135 * 2 * Math.PI) / 60;

/** Keyed by motor body. The output axis is the axis of the body's first connector. */
const spikeMotors: Record<string, SpikeMotor> = {
  u9364c01: { name: "Medium Angular Motor", speed: RATED_SPEED, force: 7300 },
  u9367c01: { name: "Large Angular Motor", speed: RATED_SPEED, force: 16700 },
};

type PartReference = { part: string; modelPart?: string };

const referenceOf = (piece: PartReference) =>
  (piece.modelPart ?? piece.part).toLowerCase();

/** The motor behind a body/drive-hub joint, or undefined for every other pair of parts. */
export const spikeMotorFor = (host: PartReference, rod: PartReference) =>
  referenceOf(rod) === DRIVE_HUB ? spikeMotors[referenceOf(host)] : undefined;

/**
 * Default direction: a wheel on a horizontal output shaft rolls towards -Z, which is the
 * front (+Z in LDraw) of the robots built from lego-subassemblies-ldr. Two motors mounted
 * back to back therefore drive straight ahead instead of spinning the robot on the spot.
 */
export const spikeMotorSpeed = (motor: SpikeMotor, axis: { x: number }) =>
  axis.x > 0.5 ? -motor.speed : motor.speed;
