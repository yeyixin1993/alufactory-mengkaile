import * as THREE from 'three';
import { DESIGNER_MM_PER_SCENE_UNIT } from './designerSceneUnits';

// Front elevation in mm, measured down from the crown. One continuous outline
// avoids overlapping translucent meshes at the shoulders and hips.
export function humanScaleGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-14, 0);
  const curve = shape.bezierCurveTo.bind(shape);
  // Hair, temple, nose and jaw in a slight turn toward the furniture.
  curve(18, 0, 40, 15, 68, 10);
  curve(68, 23, 62, 30, 58, 33);
  curve(78, 51, 74, 72, 78, 91);
  curve(82, 103, 72, 108, 80, 121);
  curve(96, 145, 96, 147, 81, 151);
  curve(79, 160, 82, 163, 76, 168);
  curve(79, 177, 72, 178, 72, 189);
  curve(72, 213, 52, 209, 35, 207);
  curve(31, 229, 35, 244, 49, 252);
  // Relaxed sleeve and hanging arm.
  curve(89, 274, 172, 272, 190, 326);
  curve(207, 375, 199, 428, 218, 488);
  shape.lineTo(205, 494);
  curve(208, 542, 216, 568, 218, 601);
  curve(236, 671, 216, 734, 223, 798);
  curve(235, 835, 244, 866, 230, 905);
  curve(221, 935, 198, 957, 194, 942);
  curve(196, 927, 208, 909, 205, 884);
  curve(194, 867, 199, 911, 183, 905);
  curve(171, 880, 188, 838, 183, 805);
  curve(176, 735, 146, 679, 154, 601);
  shape.lineTo(143, 543);
  curve(126, 612, 158, 674, 148, 710);
  shape.lineTo(158, 762);
  shape.lineTo(149, 766);
  // Loose trousers, straighter weight-bearing leg and turned shoe.
  curve(166, 885, 132, 1080, 138, 1220);
  curve(155, 1361, 128, 1537, 139, 1628);
  shape.lineTo(134, 1660);
  curve(143, 1690, 187, 1695, 193, 1717);
  curve(198, 1735, 189, 1744, 155, 1746);
  shape.lineTo(44, 1746);
  curve(32, 1744, 38, 1704, 43, 1665);
  shape.lineTo(30, 1657);
  curve(44, 1531, 7, 1404, 18, 1275);
  curve(3, 1168, 5, 1028, -18, 941);
  curve(-45, 1044, -61, 1162, -80, 1256);
  curve(-80, 1392, -136, 1556, -134, 1661);
  shape.lineTo(-145, 1665);
  curve(-148, 1699, -133, 1727, -148, 1747);
  curve(-170, 1750, -212, 1750, -246, 1750);
  curve(-270, 1750, -267, 1721, -253, 1707);
  shape.lineTo(-216, 1660);
  shape.lineTo(-227, 1652);
  curve(-229, 1560, -211, 1340, -208, 1253);
  curve(-211, 1104, -226, 940, -198, 790);
  // Opposite hand in pocket, elbow slightly out.
  curve(-222, 755, -307, 644, -301, 603);
  curve(-296, 571, -264, 501, -253, 466);
  shape.lineTo(-268, 459);
  curve(-248, 405, -245, 328, -211, 296);
  curve(-185, 273, -110, 268, -78, 243);
  curve(-65, 232, -61, 200, -68, 182);
  curve(-98, 147, -112, 86, -93, 46);
  curve(-85, 24, -48, 0, -14, 0);
  const gap = new THREE.Path();
  gap.moveTo(-178, 495);
  gap.bezierCurveTo(-180, 552, -170, 598, -184, 663);
  gap.lineTo(-221, 610);
  gap.closePath();
  shape.holes.push(gap);
  return new THREE.ShapeGeometry(shape, 8).scale(0.01, -0.01, 1).translate(0, 17.5, 0);
}

// The scale figure stands on the floor at the depth of the furniture centre.
// Measure the space from its outline, including the label, not its origin.
const clearance = 300 / DESIGNER_MM_PER_SCENE_UNIT;

export function createHumanScaleLayout(group: THREE.Group) {
  const outline = new THREE.Box3().setFromObject(group);
  const furniture = new THREE.Box3();
  const projected = new THREE.Box3();
  const projection = new THREE.Matrix4();
  const right = new THREE.Vector3();
  const foot = new THREE.Vector3();

  function place(camera: THREE.PerspectiveCamera) {
    if (!group.visible || furniture.isEmpty()) return;
    camera.updateMatrixWorld();
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    projected.copy(furniture).applyMatrix4(projection);
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    group.rotation.y = Math.atan2(-right.z, right.x);
    furniture.getCenter(group.position);
    group.position.y = furniture.min.y;
    foot.copy(group.position).applyMatrix4(camera.matrixWorldInverse);

    // In camera space a vertical screen edge is x = slope * depth.
    // Check both ends because tilting the view changes the depth with height.
    const lens = camera.projectionMatrix.elements;
    const slope = (projected.min.x + lens[8]) / lens[0];
    const tilt = camera.matrixWorldInverse.elements[6];
    const limit = Math.min(
      slope * (-foot.z - tilt * outline.min.y),
      slope * (-foot.z - tilt * outline.max.y),
    );
    group.position.addScaledVector(right, limit - foot.x - outline.max.x - clearance);
  }

  function includeHeight(bounds: THREE.Box3) {
    bounds.max.y = Math.max(bounds.max.y, bounds.min.y + outline.max.y);
    bounds.min.y += outline.min.y;
  }

  function fit(camera: THREE.PerspectiveCamera, centre: THREE.Vector3, direction: THREE.Vector3, distance: number, padding: number) {
    // Keep the orbit centred on the furniture. Shift the framing to reserve
    // space on the left so a turn to the opposite side keeps the same layout.
    camera.clearViewOffset();
    const extent = new THREE.Box3();
    for (let i = 0; i < 4; i++) {
      camera.position.copy(centre).addScaledVector(direction, distance);
      camera.lookAt(centre);
      place(camera);
      group.updateMatrixWorld();
      extent.copy(outline).applyMatrix4(projection.multiply(group.matrixWorld)).union(projected);
      const factor = (extent.max.x - extent.min.x) * padding / 2;
      if (factor <= 1.001) break;
      distance *= factor;
    }
    const shift = (extent.min.x + extent.max.x) * camera.aspect / 4;
    camera.setViewOffset(camera.aspect, 1, shift, 0, camera.aspect, 1);
    return distance;
  }

  return { group, furniture, includeHeight, place, fit };
}
