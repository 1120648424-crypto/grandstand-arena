import test from 'node:test';
import {hoop} from '../dist/basketball.mjs';
import assert from 'node:assert/strict';

import {
  chair, courtCenter,
  ENTRANCE,
  ROW_FLOOR_END,
  VENUE_SEATS,
  isAtSeatApproach,
  isWalkable,
  movePlayer,
  walkAisle,
  isSeatWithinReach,
  routeToSeat,
  roomForCapacity,
  rowFloorStart,
  seatsForRoom,
  seatPosition,
  walkwayHeight,
} from '../dist/venue-layout.mjs';

test('numbers all 48 seats across six rows with stable world coordinates', () => {
  const seats = [
    [0, 'A01', -5.87, 0, -2, -0.85],
    [7, 'A08', 5.87, 0, -2, -0.85],
    [8, 'B01', -5.87, 0.36, 0.15, 1.3],
    [35, 'E04', -1.37, 1.44, 6.6, 7.75],
    [40, 'F01', -5.87, 1.8, 8.75, 9.9],
    [47, 'F08', 5.87, 1.8, 8.75, 9.9],
  ];

  for (const [index, label, x, height, z, accessZ] of seats) {
    assert.deepEqual(seatPosition(index), {
      index,
      row: Math.floor(index / 8),
      column: index % 8,
      label,
      x,
      height,
      z,
      facing: Math.PI,
      approachX: x,
      approachZ: accessZ,
    });
  }
});

test('clamps seat indices and falls back to the first seat for invalid input', () => {
  assert.equal(seatPosition(-10).label, 'A01');
  assert.equal(seatPosition(48).label, 'F08');
  assert.equal(seatPosition(7.9).label, 'A08');
  assert.equal(seatPosition(Number.NaN).label, 'A01');
});

test('keeps the entrance, center stairs, side aisles, and all row approaches connected', () => {
  assert.equal(isWalkable(0, 17), true);
  assert.equal(isWalkable(0, 12), true);
  assert.equal(isWalkable(0, -8), true);
  assert.equal(isWalkable(8, 0), true);
  assert.equal(isWalkable(-8.05, -0.85), true);
  assert.equal(isWalkable(8.05, -0.85), true);

  for (let row = 0; row < 6; row++) {
    const firstSeat = seatPosition(row * 8);
    const lastSeat = seatPosition(row * 8 + 7);

    assert.equal(isWalkable(0, firstSeat.approachZ), true, `${firstSeat.label} center-aisle junction`);
    assert.equal(isWalkable(firstSeat.approachX, firstSeat.approachZ), true, `${firstSeat.label} approach`);
    assert.equal(isWalkable(lastSeat.approachX, lastSeat.approachZ), true, `${lastSeat.label} approach`);
  }
});

test('does not permit walking through a chair block, an unmarked riser, or a wall', () => {
  assert.equal(isWalkable(-5.87, -2), false);
  assert.equal(isWalkable(5.87, 0.15), false);
  assert.equal(isWalkable(-5.87, 4.05), false);
  assert.equal(isWalkable(10, 0), false);
  assert.equal(isWalkable(0, 19), false);
});

test('stops movement at chair rows instead of tunneling into the selected seat', () => {
  const stoppedAtChair = movePlayer(0, -2, -5.87, 0);

  assert.ok(stoppedAtChair.x > -0.85 && stoppedAtChair.x < 0);
  assert.equal(isWalkable(stoppedAtChair.x, stoppedAtChair.z), true);
  assert.equal(isWalkable(-5.87, -2), false);
});

test('moves along connected aisles and stops before entering a chair block', () => {
  const landing = movePlayer(0, 17, 0, -9.4);
  assert.equal(landing.x, 0);
  assert.ok(Math.abs(landing.z - 7.6) < 1e-8);

  const diagonalApproach = movePlayer(0, 7.6, 5.87, -9.6);
  assert.ok(diagonalApproach.z > -2);
  assert.equal(isWalkable(diagonalApproach.x, diagonalApproach.z), true);
  const sideAisle = movePlayer(0, 7.6, 8, 0);
  assert.ok(Math.abs(sideAisle.x - 8) < 1e-8);
  const front = movePlayer(sideAisle.x, sideAisle.z, 0, -9.6);
  assert.ok(Math.abs(front.z - -2) < 1e-8);
});

test('room collision follows the visible chairs and keeps step edges outside the aisles closed', () => {
  const smallRoom = seatsForRoom(6);
  const largeRoom = seatsForRoom(16);
  const emptyChairPosition = {x: -2.8, z: 0.3};
  assert.equal(isWalkable(emptyChairPosition.x, emptyChairPosition.z, smallRoom), true);
  assert.equal(isWalkable(emptyChairPosition.x, emptyChairPosition.z, largeRoom), false);
  assert.equal(routeToSeat(0, 17, 10, smallRoom), null);
  assert.ok(routeToSeat(0, roomForCapacity(16).entrance.z, 10, largeRoom));
  const seat = smallRoom[0];
  const {x, z} = seat;
  assert.equal(isWalkable(seat.x, seat.z, smallRoom), false);
  assert.ok(movePlayer(0, z, seat.x, 0, smallRoom).x > seat.x + 0.55);
  const riser = rowFloorStart(2, smallRoom);
  assert.equal(isWalkable(-1.15, riser, smallRoom), false);
  assert.ok(movePlayer(-1.15, riser - 0.5, 0, 1, smallRoom).z < riser);
});

test('can walk beside the seat blocks from the rear landing to any row aisle', () => {
  for (const [capacity, sideX] of [[6, 2.6], [16, 4.3]]) {
    const {entrance, seats} = roomForCapacity(capacity);
    for (const side of [-1, 1]) {
      const startX = side * sideX;
      const landing = movePlayer(entrance.x, entrance.z, startX, 0, seats);
      assert.ok(Math.abs(landing.x - startX) < 1e-8);
      for (const seat of seats) {
        if (Math.sign(seat.x) !== side) continue;
        const aisle = movePlayer(landing.x, landing.z, 0, seat.approachZ - landing.z, seats);
        assert.ok(Math.abs(aisle.z - seat.approachZ) < 1e-8, seat.label);
        const approach = movePlayer(aisle.x, aisle.z, seat.approachX - aisle.x, 0, seats);
        assert.ok(isAtSeatApproach(approach.x, approach.z, seat.index, seats), seat.label);
      }
    }
  }
});

test('small and large rooms use separate entrance, screen, width, and seat layouts', () => {
  const small = roomForCapacity(6);
  const large = roomForCapacity(16);
  assert.equal(small.seats.length, 6);
  assert.equal(large.seats.length, 16);
  assert.ok(small.width < large.width);
  assert.ok(small.depth < large.depth);
  assert.ok(small.entrance.z < large.entrance.z);
  assert.ok(small.screenWidth < large.screenWidth);
  assert.deepEqual(small.seats.map(seat => seat.label), [
    'B04', 'B05', 'C04', 'C05', 'D04', 'D05',
  ]);
  assert.deepEqual(large.seats.map(seat => seat.label), [
    'B03', 'B04', 'B05', 'B06', 'C03', 'C04', 'C05', 'C06',
    'D03', 'D04', 'D05', 'D06', 'E03', 'E04', 'E05', 'E06',
  ]);
});

test('allows sitting only at the selected seat approach point', () => {
  const seat = seatPosition(40);

  assert.equal(isAtSeatApproach(seat.approachX, seat.approachZ, 40), true);
  assert.equal(isAtSeatApproach(seat.approachX, seat.approachZ, 39), false);
  assert.equal(isAtSeatApproach(0, 17, 40), false);
  assert.equal(isAtSeatApproach(seat.approachX, seat.approachZ + 4, 40), false);
});

test('keeps the standing height on the stairs aligned with each row landing', () => {
  const landings = [
    [-0.85, 0],
    [1.3, 0.36],
    [3.45, 0.72],
    [5.6, 1.08],
    [7.75, 1.44],
    [9.9, 1.8],
  ];

  for (const [z, height] of landings) {
    assert.equal(walkwayHeight(z), height);
  }
});

test('extends the final landing through the entrance', () => {
  assert.ok(ROW_FLOOR_END > ENTRANCE.z);
});

test('routes from the entrance, front, center and side aisles to each seat in the layout', () => {
  for (const seats of [VENUE_SEATS, seatsForRoom(6), seatsForRoom(16)]) {
    const room = seats.length === 48 ? null : roomForCapacity(seats.length);
    const startPositions = room
      ? [[room.entrance.x, room.entrance.z], [-room.sideAisleCenter, 0], [0, 2], [room.sideAisleCenter, 0]]
      : [[0, 17], [-5, -7], [0.53, 6.2], [8.5, 3], [-5.87, 9.83]];
    for (const start of startPositions) {
      for (const {index, label} of seats) {
        const route = routeToSeat(...start, index, seats);
        assert.ok(route, `no path to seat ${label} from ${start}`);

        let [x, z] = start;
        for (const next of route) {
          assert.ok(next.x === x || next.z === z, 'each segment follows an aisle');
          const reached = movePlayer(x, z, next.x - x, next.z - z, seats);
          assert.ok(Math.hypot(reached.x - next.x, reached.z - next.z) < 1e-8);
          ({x, z} = next);
        }
        assert.equal(isAtSeatApproach(x, z, index, seats), true);
      }
    }
  }
});

test('rejects routing from inside a chair or to an invalid seat', () => {
  assert.equal(routeToSeat(-5.87, -2, 3), null);
  assert.equal(routeToSeat(0, 17, 48), null);
});

test('all themes have a walkable foreground with no phantom cage, goal or hoop', () => {
  for (const capacity of [6,16]) {
    const room=roomForCapacity(capacity);
    const {seats,entrance,screenZ}=room;
    const center=courtCenter(room);
    const stop=movePlayer(0,entrance.z,0,-50,seats,'esports');
    assert.ok(stop.z>=screenZ+.6 && stop.z<screenZ+.66);
    assert.equal(isWalkable(0,center,seats,'esports'),true);
    assert.equal(isWalkable(0,center,seats,'football'),true);
    for (const theme of ['esports','football','basketball']) {
      for (const x of [0,room.sideAisleCenter,-room.sideAisleCenter]) {
        const limit=movePlayer(x,entrance.z,0,-60,seats,theme);
        assert.ok(limit.z>=screenZ+.6);
        if(x===0)assert.ok(limit.z<screenZ+.66);
        for (const seat of seats) {
          const route=routeToSeat(limit.x,limit.z,seat.index,seats,theme);
          assert.ok(route,theme+' '+seat.label);
          let from=limit;
          for(const point of route) {
            const path=movePlayer(from.x,from.z,point.x-from.x,point.z-from.z,seats,theme);
            assert.ok(Math.hypot(path.x-point.x,path.z-point.z)<1e-6);
            from=point;
          }
        }
      }
    }
  }
});

test('former hoop location is open while door and chair shells retain clearance', () => {
  for(const capacity of [6,16]){
    const room=roomForCapacity(capacity);
    const x=room.width/2-hoop.wallInset,z=room.screenZ+hoop.boardZ;
    for(const offset of [-.3,0,hoop.depth]){
      assert.equal(isWalkable(x+offset*Math.sin(hoop.yaw),z+offset*Math.cos(hoop.yaw),room.seats,'basketball'),true);
    }
    assert.equal(isWalkable(0,room.maxZ,room.seats),false);
    for(const s of room.seats){
      assert.equal(isWalkable(s.x,s.z+chair.back+.2,room.seats),false);
      assert.equal(isWalkable(s.approachX,s.approachZ,room.seats),true);
    }
  }
});


test('manual turns slide past chair corners without crossing seats or exceeding walking speed',()=>{
  for(const capacity of [6,16]){
    const room=roomForCapacity(capacity),seats=room.seats;
    for(const sign of [-1,1]){
      const seat=seats.find(s=>s.row===3&&s.x*sign>0&&Math.abs(s.x)>=(capacity===6?1:2));
      for(const step of [.033,.066,.14]){
        let x=sign*(room.sideAisleEdge+.6),z=seat.approachZ-.28;
        for(let i=0;i<80&&Math.abs(x-seat.x)>.2;i++){
          const pos=walkAisle(x,z,-sign*step,0,seats,'football');
          assert.ok(isWalkable(pos.x,pos.z,seats));
          assert.ok(Math.hypot(pos.x-x,pos.z-z)<=step+1e-8);
          x=pos.x;z=pos.z;
        }
        assert.ok(isSeatWithinReach(x,z,seat,seats),seat.label);
      }
      let x=sign*(room.sideAisleEdge+.6),z=seat.z;
      for(let i=0;i<35;i++)({x,z}=walkAisle(x,z,-sign*.08,0,seats,'basketball'));
      assert.equal(z,seat.z);
      assert.ok(Math.abs(x-seat.x)>chair.halfWidth);
    }
  }
});
