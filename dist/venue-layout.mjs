
export const ROW_COUNT = 6;
export const SEATS_PER_ROW = 8;
export const SEAT_COUNT = ROW_COUNT * SEATS_PER_ROW;
export const ROOM_CAPACITIES = [6, 16];
export const ENTRANCE = {x: 0, z: 17};
const FIRST_ROW_Z = -2;
const ROW_SPACING = 2.15;
const ROW_ACCESS_OFFSET = 1.15;
const CHAIR_HALF_WIDTH = 0.75;
const CHAIR_DEPTH = 0.65;
const SEAT_REACH = 0.9;
const ROW_RISE = 0.36;
const RISER_CLEARANCE = 0.14;

function normalizedIndex(index) {
  const numericIndex = Number(index);

  if (!Number.isFinite(numericIndex)) return 0;
  return Math.max(0, Math.min(SEAT_COUNT - 1, Math.floor(numericIndex)));
}

function roundedPosition(value) {
  return Math.round((value + 1e-8) * 100) / 100;
}

export function seatPosition(index) {
  const normalizedSeat = normalizedIndex(index);
  const row = Math.floor(normalizedSeat / SEATS_PER_ROW);
  const column = normalizedSeat % SEATS_PER_ROW;
  const z = roundedPosition(FIRST_ROW_Z + row * ROW_SPACING);
  const x = roundedPosition((column - 3.5) * 1.5 + (column < 4 ? -0.62 : 0.62));

  return {
    index: normalizedSeat,
    row,
    column,
    label: String.fromCharCode(65 + row) + String(column + 1).padStart(2, '0'),
    x,
    height: roundedPosition(ROW_RISE * row),
    z,
    facing: Math.PI,
    approachX: x,
    approachZ: roundedPosition(z + ROW_ACCESS_OFFSET),
  };
}

export const VENUE_SEATS = Array.from({length: SEAT_COUNT}, (_, index) => seatPosition(index));

function createRoom(capacity, {width, screenZ, screenWidth, screenHeight, entranceZ, approachOffset, rows}) {
  const seats = rows.flatMap(row => row.columns.map((column, position) => ({
    ...seatPosition(row.index * SEATS_PER_ROW + column),
    x: row.xPositions[position],
    z: row.z,
    height: row.height,
    approachX: row.xPositions[position],
    approachZ: roundedPosition(row.z + approachOffset),
  })));
  const startZ = screenZ - 5;
  const endZ = entranceZ + 1.6;
  const seatOffsets = seats.map(seat => Math.abs(seat.x));
  const centerAisleHalfWidth = roundedPosition(Math.min(...seatOffsets) - CHAIR_HALF_WIDTH - 0.02);
  const sideAisleEdge = roundedPosition(Math.max(...seatOffsets) + CHAIR_HALF_WIDTH + 0.1);
  const maxX = roundedPosition(width / 2 - 1.18);

  return {
    capacity,
    width,
    depth: roundedPosition(endZ - startZ),
    minX: -maxX,
    maxX,
    minZ: startZ,
    maxZ: endZ,
    screenZ,
    screenWidth,
    screenHeight,
    entrance: {x: 0, z: entranceZ},
    centerAisleHalfWidth,
    sideAisleEdge,
    sideAisleCenter: (sideAisleEdge + maxX) / 2,
    approachHalfWidth: 0.42,
    seats,
  };
}

const rooms = new Map([
  [6, createRoom(6, {
    width: 11.2,
    screenZ: -8.5,
    screenWidth: 8.2,
    screenHeight: 4.8,
    entranceZ: 10.2,
    approachOffset: 0.95,
    rows: [
      {index: 1, z: -1.4, height: 0, columns: [3, 4], xPositions: [-1.15, 1.15]},
      {index: 2, z: 0.7, height: 0.32, columns: [3, 4], xPositions: [-1.15, 1.15]},
      {index: 3, z: 2.8, height: 0.64, columns: [3, 4], xPositions: [-1.15, 1.15]},
    ],
  })],
  [16, createRoom(16, {
    width: 19.6,
    screenZ: -10.65,
    screenWidth: 13.9,
    screenHeight: 8,
    entranceZ: 16.3,
    approachOffset: 0.95,
    rows: [
      {index: 1, z: 0.15, height: 0, columns: [2, 3, 4, 5], xPositions: [-2.8, -1.3, 1.3, 2.8]},
      {index: 2, z: 2.3, height: 0.36, columns: [2, 3, 4, 5], xPositions: [-2.8, -1.3, 1.3, 2.8]},
      {index: 3, z: 4.45, height: 0.72, columns: [2, 3, 4, 5], xPositions: [-2.8, -1.3, 1.3, 2.8]},
      {index: 4, z: 6.6, height: 1.08, columns: [2, 3, 4, 5], xPositions: [-2.8, -1.3, 1.3, 2.8]},
    ],
  })],
]);

export function roomForCapacity(capacity) {
  return rooms.get(capacity);
}

export function seatsForRoom(capacity) {
  return roomForCapacity(capacity)?.seats;
}

export const ROOM_FLOOR_END = Object.fromEntries(
  ROOM_CAPACITIES.map(capacity => [capacity, roundedPosition(roomForCapacity(capacity).entrance.z + 1.6)]),
);
export const ROW_FLOOR_END = roundedPosition(ENTRANCE.z + 1.6);

export function rowFloorStart(row, seats = VENUE_SEATS) {
  const seat = seats.find(position => position.row === row);
  return seat ? roundedPosition(seat.z - CHAIR_DEPTH) : roundedPosition(FIRST_ROW_Z + row * ROW_SPACING - CHAIR_DEPTH);
}

function rowSeatsFor(seats) {
  const byRow = new Map();
  for (const seat of seats) {
    if (!byRow.has(seat.row)) byRow.set(seat.row, seat);
  }
  return [...byRow.values()].sort((first, second) => first.z - second.z);
}

export function walkwayHeight(z, seats = VENUE_SEATS) {
  if (!Number.isFinite(z)) return 0;
  let height = 0;
  for (const seat of rowSeatsFor(seats)) {
    if (z < seat.z - CHAIR_DEPTH) break;
    height = seat.height;
  }
  return height;
}

const seatsByLabel = new Map(VENUE_SEATS.map(seat => [seat.label, seat]));

export function seatByLabel(label) {
  return seatsByLabel.get(label);
}

// The arena mesh and both movement validators share one footprint. The floor
// extends behind the screen and beneath the walls, the walking area does not.
export const cage = {deck:2.22, fence:2.1, height:1.55};
export const chair = {top:.46, halfWidth:.54, front:.37, back:.38};
export function courtCenter(room) {
  return (room.screenZ + rowFloorStart(room.seats[0].row, room.seats) - .33) / 2;
}

export function isWalkable(x, z, seats = VENUE_SEATS, theme) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;

  const room = [...rooms.values()].find(candidate => candidate.seats === seats);
  const bounds = room ?? {minX: -9, maxX: 9, minZ: -10.2, maxZ: 18,
    centerAisleHalfWidth: 0.82, sideAisleEdge: 7.25, sideAisleCenter: 8.05, approachHalfWidth: 0.42};
  const insideBounds = x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ;

  if (!insideBounds || (room && (z > room.maxZ - .42 || z < room.screenZ + .6))) return false;
  if (room && seats.some(seat => Math.abs(z-seat.z) <= chair.back+.34 &&
      Math.abs(x-seat.x) <= chair.halfWidth+.32)) return false;
  if (seats.some(seat => Math.abs(z - seat.z) <= CHAIR_DEPTH && Math.abs(x - seat.x) <= CHAIR_HALF_WIDTH)) return false;
  if (Math.abs(x) <= bounds.centerAisleHalfWidth || Math.abs(x) >= bounds.sideAisleEdge) return true;
  const rows = rowSeatsFor(seats);
  if (z <= rows[0].approachZ - bounds.approachHalfWidth || z >= rows.at(-1).approachZ + bounds.approachHalfWidth) return true;
  const atRowAccess = rows.some(({approachZ}) => Math.abs(z - approachZ) <= bounds.approachHalfWidth);
  const atRiser = rows.slice(1).some(({z: rowZ}) => Math.abs(z - (rowZ - CHAIR_DEPTH)) < RISER_CLEARANCE);
  return atRowAccess || !atRiser;
}

export function movePlayer(x, z, dx, dz, seats = VENUE_SEATS, theme) {
  if (![x, z, dx, dz].every(Number.isFinite)) return { x, z };

  const stepCount = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.05));
  const stepX = dx / stepCount;
  const stepZ = dz / stepCount;
  let nextX = x;
  let nextZ = z;

  for (let step = 0; step < stepCount; step++) {
    const targetX = nextX + stepX;
    const targetZ = nextZ + stepZ;
    if (isWalkable(targetX, nextZ, seats, theme)) nextX = targetX;
    if (isWalkable(nextX, targetZ, seats, theme)) nextZ = targetZ;
  }

  return { x: nextX, z: nextZ };
}

// Manual turns can miss a row opening by a few centimetres. Spend only the
// blocked part of a sideways step sliding along the chair, never through it.
// Routing and network interpolation still use the strict collision check.
export function walkAisle(x,z,dx,dz,seats,theme) {
  const point=movePlayer(x,z,dx,dz,seats,theme);
  const remaining=Math.abs(dx)-Math.abs(point.x-x);
  if(remaining<1e-6||Math.abs(dz)>.2*Math.abs(dx))return point;
  const row=seats.find(seat=>Math.abs(point.z-seat.approachZ)<=.45 &&
    Math.abs(point.x-seat.x)<1 && (seat.x-point.x)*dx>0);
  if(!row)return point;
  const offset=row.approachZ-point.z;
  const slide=Math.sign(offset)*Math.min(Math.abs(offset),remaining);
  return movePlayer(point.x,point.z,0,slide,seats,theme);
}

export function isAtSeatApproach(x, z, index, seats = VENUE_SEATS) {
  const seat = seats.find(position => position.index === normalizedIndex(index));
  if (!seat) return false;
  const distance = Math.hypot(x - seat.approachX, z - seat.approachZ);

  return Number.isFinite(distance)
    && distance <= 0.45
    && isWalkable(x, z, seats);
}

export function isSeatWithinReach(x, z, seat, seats) {
  if (walkwayHeight(z, seats) !== seat.height) return false;
  const distanceFromApproach = point => Math.hypot(point.x - seat.approachX, point.z - seat.approachZ);
  // The first row can also be approached from the open floor in front of the chairs.
  const byFirstRowChair = seat.row === seats[0].row && Math.hypot(
    Math.max(0, Math.abs(x - seat.x) - CHAIR_HALF_WIDTH),
    Math.max(0, Math.abs(z - seat.z) - CHAIR_DEPTH),
  ) <= SEAT_REACH;
  if (!byFirstRowChair && distanceFromApproach({x, z}) > SEAT_REACH) return false;
  const route = routeToSeat(x, z, seat.index, seats);
  return route !== null && (byFirstRowChair || route.every(point => distanceFromApproach(point) <= SEAT_REACH));
}

export function routeToSeat(x, z, index, seats = VENUE_SEATS, theme) {
  const seat = seats.find(position => position.index === index);
  if (!seat || !isWalkable(x, z, seats, theme)) return null;

  let bestRoute = null;
  let bestDistance = Infinity;
  // The central and two side aisles connect every horizontal seat approach.
  const room = [...rooms.values()].find(candidate => candidate.seats === seats);
  const sideAisle = room?.sideAisleCenter ?? 8.05;
  for (const aisleX of [x, 0, -sideAisle, sideAisle]) {
    const waypoints = [
      {x: aisleX, z},
      {x: aisleX, z: seat.approachZ},
      {x: seat.approachX, z: seat.approachZ},
    ];
    let previous = {x, z};
    let distance = 0;
    const route = [];
    for (const point of waypoints) {
      const dx = point.x - previous.x;
      const dz = point.z - previous.z;
      if (!dx && !dz) continue;
      const reached = movePlayer(previous.x, previous.z, dx, dz, seats, theme);
      if (Math.hypot(reached.x - point.x, reached.z - point.z) > 1e-7) {
        distance = Infinity;
        break;
      }
      route.push(point);
      distance += Math.hypot(dx, dz);
      previous = point;
    }
    if (distance < bestDistance) {
      bestDistance = distance;
      bestRoute = route;
    }
  }
  return bestRoute;
}
