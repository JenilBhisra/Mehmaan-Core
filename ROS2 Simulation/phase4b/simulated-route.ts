import { roomGeometry } from '../../lib/hotel/layout';
import { pickupFor } from '../../lib/service-departments';
import type { Order } from '../../lib/operations';
import type { RobotStatus } from '../../lib/pal/contracts';
import { groundFloor, upperGallery, hasDeliveryRoute, type RobotId } from './routes';

export function simulatedRobotSample(robot: RobotId, order?: Order): RobotStatus['simulatedSample'] {
  const { poses, gallery_y } = robot === 'robot_1' ? groundFloor : upperGallery;
  const room = order?.room;
  const pickup = room ? pickupFor(room, order?.serviceTask?.department ?? 'FNB')?.goal ?? poses.loading : poses.loading;
  if (!order || !order.assignment || !hasDeliveryRoute(room))
    return { pose: pickup, stage: 'docked', lid: 0 };
  if (!order.simulatedDelivery) return;

  const handoff = roomGeometry(room).handoff;
  const returning = order.phase === 'RETURNING';
  if (order.phase === 'ARRIVED') return { pose: handoff, stage: 'collection', lid: 1, destination: room };

  const hall = groundFloor.floor[1];
  const passageX = (hall[0] + hall[2]) / 2;
  const corridorY = robot === 'robot_1' && handoff[1] < hall[3] ? handoff[1] : gallery_y;
  const path = robot === 'robot_1'
    ? [pickup, [passageX, pickup[1]], [passageX, corridorY], [handoff[0], corridorY], handoff]
    : [pickup, [handoff[0], corridorY], handoff];
  if (returning) path.reverse();

  const segments = path.slice(1).map(([x, y], index) => {
    const [startX, startY] = path[index];
    const dx = x - startX;
    const dy = y - startY;
    return { startX, startY, dx, dy, length: Math.hypot(dx, dy) };
  }).filter(segment => segment.length > 0);
  let distance = segments.reduce((total, segment) => total + segment.length, 0) * order.assignment.progress / 100;
  let pose = returning ? pickup : handoff;
  for (const { startX, startY, dx, dy, length } of segments) {
    if (distance < length) {
      pose = [startX + dx * distance / length, startY + dy * distance / length, Math.atan2(dy, dx)];
      break;
    }
    distance -= length;
  }
  return { pose, stage: order.assignment.interrupted ? 'recovery' : returning ? 'returning' : 'outbound',
    lid: 0, destination: returning ? undefined : room };
}
