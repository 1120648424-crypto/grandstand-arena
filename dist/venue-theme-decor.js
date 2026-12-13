import * as THREE from './vendor/three.js';
import {hoop} from './basketball.mjs';
import {rowFloorStart} from './venue-layout.mjs';

export const VENUE_FINISHES = {
  esports: {
    backdrop: 0x101321, fog: 0x17182c, fogDensity: .024,
    sky: 0xe3deff, ground: 0x47335c, keyLight: 0xffe8d8,
    floor: 0x252634, tiers: 0x32303f, wall: 0x29283b, pier: 0x29293c, accentPier: 0x43354d,
    leftWallLight: 0x8b9eff, rightWallLight: 0xff7354,
    leftScreenLight: 0x9eabff, rightScreenLight: 0xff785a,
    leftAisle: 0x58d8d0, rightAisle: 0xff785a, rowMarker: 0xbce6ea,
  },
  football: {
    backdrop: 0x111d22, fog: 0x17252c, fogDensity: .015,
    sky: 0xe2f3ff, ground: 0x34483e, keyLight: 0xe7f7ff,
    floor: 0x263435, tiers: 0x2c3d3d, wall: 0x243539, pier: 0x344a4d, accentPier: 0x3c5455,
    leftWallLight: 0xd5f4ff, rightWallLight: 0xd5f4ff,
    leftScreenLight: 0xd5f4ff, rightScreenLight: 0xd5f4ff,
    leftAisle: 0xa1d4bd, rightAisle: 0xa1d4bd, rowMarker: 0xe3f6eb,
  },
  basketball: {
    backdrop: 0x211b21, fog: 0x262027, fogDensity: .014,
    sky: 0xffeddd, ground: 0x52423d, keyLight: 0xffe4bc,
    floor: 0x433833, tiers: 0x3a3434, wall: 0x302931, pier: 0x463941, accentPier: 0x55443d,
    leftWallLight: 0xffe4b7, rightWallLight: 0xffe4b7,
    leftScreenLight: 0xffd9ab, rightScreenLight: 0xffd9ab,
    leftAisle: 0xebbd85, rightAisle: 0xebbd85, rowMarker: 0xffe1b3,
  },
};

const cube = new THREE.BoxGeometry();
const matte = color => new THREE.MeshStandardMaterial({color, roughness: .88});
const lit = color => new THREE.MeshBasicMaterial({color});

function box(group, material, x, y, z, width, height, depth) {
  const mesh = new THREE.Mesh(cube, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(width, height, depth);
  group.add(mesh);
  return mesh;
}

function floorLine(group, material, x, z, width, depth) {
  box(group, material, x, .012, z, width, .01, depth);
}

function floorBorder(group, material, x, z, width, depth, thickness) {
  for (const side of [-1, 1]) {
    floorLine(group, material, x + side * width / 2, z, thickness, depth + thickness);
    floorLine(group, material, x, z + side * depth / 2, width, thickness);
  }
}

function floorArc(group, material, x, z, radius, thickness, start = 0, sweep = 2 * Math.PI) {
  const arc = new THREE.Mesh(new THREE.RingGeometry(radius - thickness, radius, 48, 1, start, sweep), material);
  arc.rotation.x = -Math.PI / 2;
  arc.position.set(x, .014, z);
  group.add(arc);
}

function buildFootball(group, room, {front, depth, mid, equipment}) {
  const turf = [matte(0x2e6c46), matte(0x34794d)];
  const paint = matte(0xf3f5e9);
  const width = room.width - 2.2;
  const stripeDepth = depth / 8;
  for (let stripe = 0; stripe < 8; stripe++) {
    box(group, turf[stripe % 2], 0, -.012, front + (stripe + .5) * stripeDepth, width, .028, stripeDepth);
  }
  floorBorder(group, paint, 0, mid, width - .44, depth - .44, .06);
  floorLine(group, paint, 0, mid, width - .44, .06);
  floorArc(group, paint, 0, mid, depth * .14, .06);
  const boxDepth = depth * .21;
  const boxWidth = width * .5;
  for (const side of [-1, 1]) {
    floorLine(group, paint, side * boxWidth / 2, front + .22 + boxDepth / 2, .06, boxDepth);
  }
  floorLine(group, paint, 0, front + .22 + boxDepth, boxWidth + .06, .06);

  if(!equipment)return;
  // The pocket is deep enough for a whole ball between the line and back net.
  const goalWidth = Math.min(room.screenWidth * .48, 4.8);
  const frame = lit(0xe2f2f4), net = matte(0x659888);
  const goalZ = room.screenZ + .86, rear=room.screenZ+.12;
  box(group, matte(0x122922), 0, .48, rear-.05, goalWidth + .36, .95, .055);
  box(group, frame, 0, .9, goalZ, goalWidth + .064, .061, .064);
  for (const side of [-1, 1]){
    const x=side*goalWidth/2;
    box(group, frame, x, .45, goalZ, .064, .9, .064);
    for(const h of [.035,.89])box(group,frame,x,h,(rear+goalZ)/2,.036,.032,goalZ-rear);
    for(let i=0;i<6;i++)box(group,net,x,.455,rear+i*.125,.011,.87,.011);
    for(let i=1;i<8;i++)box(group,net,x,i*.11,(rear+goalZ)/2,.01,.01,goalZ-rear);
  }
  for (let i=1;i<32;i++) {
    const x=(i/32-.5)*goalWidth;
    box(group,net,x,.45,rear,.009,.87,.009);
    box(group,net,x,.89,(rear+goalZ)/2,.009,.009,goalZ-rear);
  }
  for(let i=1;i<8;i++)box(group,net,0,i*.11,rear,goalWidth,.009,.009);
  for(let i=0;i<6;i++)box(group,net,0,.89,rear+i*.125,goalWidth,.009,.009);
  floorLine(group,paint,0,goalZ,goalWidth,.04);
  floorArc(group,paint,0,room.screenZ+3.66,.084,.083);

  const boards = [matte(0x1f4140), matte(0x2d5551)];
  const cap = lit(0x9bd7c6);
  const boardDepth = depth / 4;
  for (const side of [-1, 1]) {
    const x = side * (room.width / 2 - .76);
    for (let panel = 0; panel < 4; panel++) {
      const z = front + (panel + .5) * boardDepth;
      box(group, boards[panel % 2], x, .48, z, .15, .92, boardDepth - .055);
      box(group, cap, x, .946, z, .16, .024, boardDepth - .055);
    }
  }
}

const boardAngle = hoop.yaw;
const boardScale = 1.5;
const rimOffset = new THREE.Vector3(0, -.22, hoop.depth / boardScale);

function boardPosition(room) {
  return new THREE.Vector3(room.width / 2 - hoop.wallInset, hoop.height - rimOffset.y * boardScale, room.screenZ + hoop.boardZ);
}

export function basketRim(room) {
  const offset = rimOffset.clone().multiplyScalar(boardScale);
  return boardPosition(room).add(offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), boardAngle));
}

function buildBackboard(group, room) {
  const assembly = new THREE.Group();
  assembly.scale.setScalar(boardScale);
  assembly.position.copy(boardPosition(room));
  assembly.rotation.y = boardAngle;
  group.add(assembly);

  const trim = matte(0x433c40);
  const face = matte(0xe9dfce);
  const rimMaterial = matte(0xd94e2b);
  box(assembly, trim, 0, 0, -.035, 1.24, .77, .085);
  box(assembly, face, 0, 0, .018, 1.17, .70, .05);
  for (const side of [-1, 1]) {
    box(assembly, rimMaterial, 0, -.07 + side * .12, .047, .41, .025, .012);
    box(assembly, rimMaterial, side * .192, -.07, .047, .025, .24, .012);
  }
  const bolts=matte(0x788291);
  for(const side of [-1,1]){
    box(assembly, rimMaterial, side*.53, -.376, -.01, .18, .043, .105);
    for(const h of [-.305,.305]){
      box(assembly,bolts,side*.533,h,.047,.028,.028,.012);
    }
  }
  // Anchor the rotated board from behind, clear of the side wall and light strips.
  const mountLength = (hoop.wallInset - .65) / (-Math.sin(boardAngle) * boardScale);
  for(const height of [-.18,.18]){
    box(assembly, trim, 0, height, -(mountLength+.07)/2, .092, .075, mountLength-.07);
  }
  box(assembly,trim,0,0,-mountLength,.18,.51,.055);
  const strut=box(assembly,bolts,0,0,-(mountLength+.07)/2,.05,.052,Math.hypot(.36,mountLength-.07));
  strut.rotation.x=Math.atan2(.36,mountLength-.07);
  const {y, z} = rimOffset;
  const bracketEnd = z - hoop.radius / boardScale;
  box(assembly, rimMaterial, 0, y, (bracketEnd+.043)/2, .15, .04, bracketEnd-.043);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(hoop.radius / boardScale, hoop.tube / boardScale, 12, 64), rimMaterial);
  rim.rotation.x = -Math.PI / 2;
  rim.position.set(0, y, z);
  assembly.add(rim);

  const strands = [];
  const divisions = 16;
  const rows = 4;
  function knot(i, row) {
    const angle = (i + (row % 2) / 2) * 2 * Math.PI / divisions;
    const fraction = row / rows;
    const radius = THREE.MathUtils.lerp(hoop.netTop, hoop.netBottom, fraction) / boardScale;
    return [radius * Math.cos(angle), -hoop.netDepth * fraction / boardScale, radius * Math.sin(angle)];
  }
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < divisions; i++) {
      strands.push(...knot(i,row), ...knot(i,row+1), ...knot(i,row), ...knot(i+(row%2?1:-1),row+1));
    }
  }
  const net = new THREE.BufferGeometry();
  net.setAttribute('position', new THREE.Float32BufferAttribute(strands, 3));
  const netMesh = new THREE.LineSegments(net, new THREE.LineBasicMaterial({color: 0xeee3d1}));
  netMesh.position.set(0, y - .01, z);
  assembly.add(netMesh);
}

function buildBasketball(group, room, {front, depth, mid, equipment}) {
  const wood = [0xc8955b, 0xc0915e, 0xd0a26a, 0xc69764, 0xc38f56].map(matte);
  const paint = matte(0x623d35);
  const width = room.width - 2.2;
  const planks = 18;
  const plankDepth = depth / planks;
  box(group, matte(0x865e43), 0, -.013, mid, width, .026, depth);
  for (let row = 0; row < planks; row++) {
    const z = front + (row + .5) * plankDepth;
    const joint = (row % 5 - 2) * width * .13;
    const leftWidth = width / 2 + joint, rightWidth = width / 2 - joint;
    box(group, wood[row % wood.length], (joint - width / 2) / 2, .001, z, leftWidth - .013, .008, plankDepth - .012);
    box(group, wood[(row + 2) % wood.length], (joint + width / 2) / 2, .001, z, rightWidth - .013, .008, plankDepth - .012);
  }
  floorBorder(group, paint, 0, mid, width - .44, depth - .44, .075);
  const baseline = front + .22;
  const arcStart = baseline + depth * .13;
  const radius = Math.min(width * .405, depth * .64);
  floorArc(group, paint, 0, arcStart, radius, .085, Math.PI, Math.PI);
  const keyWidth = width * .24, keyDepth = depth * .40;
  for (const side of [-1, 1]) {
    floorLine(group, paint, side * (radius - .0425), (baseline + arcStart) / 2, .085, arcStart - baseline);
    floorLine(group, paint, side * keyWidth / 2, baseline + keyDepth / 2, .07, keyDepth);
  }
  floorLine(group, paint, 0, baseline + keyDepth, keyWidth, .07);
  floorArc(group, paint, 0, baseline + keyDepth, keyWidth / 2, .07, Math.PI, Math.PI);
  if(equipment)buildBackboard(group, room);
}

export function buildThemeDecor(theme, room, group, equipment=false) {
  const front = room.screenZ + .26;
  const back = rowFloorStart(room.seats[0].row, room.seats) - .33;
  const court = {front, depth: back - front, mid: (front + back) / 2, equipment};
  if (theme === 'football') buildFootball(group, room, court);
  if (theme === 'basketball') buildBasketball(group, room, court);
}
