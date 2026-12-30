/** Physical dimensions of the campus model. One unit is roughly four meters. */
export const PAD_W = 15;
export const PAD_D = 12;
/** Centerlines of the streets. */
export const STREET_X = [-48.5, 48.5];
export const STREET_Z = [-36.5, 0, 36.5];
export const ROAD_W = 7;
export const AVENUE_W = 6;
export const SLAB = { x0: -82, x1: 82, z0: -55, z1: 47 };
export const RIVER_Z1 = 60;

const COL_X = [-36, -18, 0, 18, 36];
const ROW_Z = [-25.5, -10.5, 10.5, 25.5];

export interface Spot {
  x: number;
  z: number;
}

/** Center of a parcel. 0–19 are the historic grid, 20–23 lie across Elm Street, 24–25 are the rail yard. */
export function parcelSpot(id: number): Spot {
  if (id < 20) return { x: COL_X[id % 5], z: ROW_Z[Math.floor(id / 5)] };
  if (id < 24) return { x: 61, z: ROW_Z[id - 20] };
  return { x: -61, z: id === 24 ? -10.5 : 10.5 };
}
