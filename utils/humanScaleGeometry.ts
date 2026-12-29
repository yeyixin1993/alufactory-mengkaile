import * as THREE from 'three';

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
