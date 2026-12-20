"""Build a millimetre, Z-up assembly STEP in the isolated CAD worker."""
import math

from OCP.BRep import BRep_Tool
from OCP.BRepAlgoAPI import BRepAlgoAPI_Cut
from OCP.BRepBuilderAPI import (
    BRepBuilderAPI_MakeEdge, BRepBuilderAPI_MakeFace,
    BRepBuilderAPI_MakePolygon, BRepBuilderAPI_MakeWire,
)
from OCP.BRepCheck import BRepCheck_Analyzer
from OCP.BRepGProp import BRepGProp
from OCP.BRepPrimAPI import BRepPrimAPI_MakeCone, BRepPrimAPI_MakeCylinder, BRepPrimAPI_MakePrism
from OCP.GProp import GProp_GProps
from OCP.IFSelect import IFSelect_RetDone
from OCP.Interface import Interface_Static
from OCP.Quantity import Quantity_Color, Quantity_TOC_sRGB
from OCP.STEPCAFControl import STEPCAFControl_Writer
from OCP.STEPConstruct import STEPConstruct
from OCP.STEPControl import STEPControl_AsIs
from OCP.StepShape import StepShape_ManifoldSolidBrep
from OCP.TCollection import TCollection_ExtendedString
from OCP.TDataStd import TDataStd_Name
from OCP.TDocStd import TDocStd_Document
from OCP.TopAbs import TopAbs_SOLID
from OCP.TopExp import TopExp_Explorer
from OCP.TopLoc import TopLoc_Location
from OCP.TopoDS import TopoDS
from OCP.TopoDSToStep import TopoDSToStep_MakeManifoldSolidBrep
from OCP.XCAFDoc import XCAFDoc_ColorGen, XCAFDoc_DocumentTool
from OCP.gp import gp_Ax2, gp_Circ, gp_Dir, gp_Pln, gp_Pnt, gp_Trsf, gp_Vec


def _array(value, minimum, maximum):
    if not isinstance(value, list) or not minimum <= len(value) <= maximum:
        raise ValueError('STEP 零件数量或截面数据不符合要求')
    return value


def _number(value, minimum=-100000, maximum=100000):
    if type(value) not in (float, int) or not minimum <= value <= maximum:
        raise ValueError('STEP 尺寸或坐标超出允许范围')
    return float(value)


def _vector(values, size=3, **limits):
    return tuple(_number(v, **limits) for v in _array(values, size, size))


def _direction(values):
    vec = _vector(values)
    if abs(math.hypot(*vec) - 1) > 1e-5:
        raise ValueError('STEP 方向必须为单位向量')
    return gp_Dir(*vec)


def _placement(part):
    center = _vector(part['center'], minimum=-1000000, maximum=1000000)
    x, y, z = [_direction(axis) for axis in _array(part['axes'], 3, 3)]
    if abs(x.Dot(y)) > 1e-5 or x.Crossed(y).Angle(z) > 1e-5:
        raise ValueError('STEP 零件坐标轴必须相互垂直且符合右手规则')
    transform = gp_Trsf()
    # The three vectors are the columns of local-to-assembly rotation.
    transform.SetValues(*(value for row in zip(x.Coord(), y.Coord(), z.Coord(), center)
                          for value in row))
    return TopLoc_Location(transform)


def _polygon(x, points, inner=False):
    yz = [_vector(p, 2) for p in points]
    if math.dist(yz[0], yz[-1]) < 1e-7:
        yz.pop()
    area2 = sum(y0 * z1 - y1 * z0 for (y0, z0), (y1, z1) in zip(yz, yz[1:] + yz[:1]))
    if abs(area2) < 1e-6:
        raise ValueError('STEP 截面没有有效面积')
    if (area2 < 0) != inner:
        yz.reverse()
    builder = BRepBuilderAPI_MakePolygon()
    for y, z in yz:
        builder.Add(gp_Pnt(x, y, z))
    builder.Close()
    if not builder.IsDone() or not BRep_Tool.IsClosed_s(builder.Wire()):
        raise ValueError('STEP 截面轮廓未闭合')
    return builder.Wire()


def _volume(shape):
    props = GProp_GProps()
    BRepGProp.VolumeProperties_s(shape, props)
    return props.Mass()


def _openings(part):
    for key in ('holes', 'roundedCuts'):
        for rec in part.get(key, []):
            radius = _number(rec['radius'], minimum=0.01)
            a = b = radius
            if key == 'roundedCuts':
                a = _number(rec['width'], minimum=2 * radius) / 2
                b = _number(rec['height'], minimum=2 * radius) / 2
            yield _number(rec['y']), _number(rec['z']), a, b, radius


def _rounded_wire(x, y, z, a, b, radius):
    # Straight runs and true circular arcs keep the R1 corners and 5x15 slots
    # editable in CAD. Each y/z pair below is an arc centre relative to the hole.
    dy, dz = a - radius, b - radius
    if not dy and not dz:
        circle = gp_Circ(gp_Ax2(gp_Pnt(x, y, z), gp_Dir(-1, 0, 0)), radius)
        return BRepBuilderAPI_MakeWire(BRepBuilderAPI_MakeEdge(circle).Edge()).Wire()
    if not dy:
        arcs = [(0, dz), (0, -dz)]
        start = 0
    elif not dz:
        arcs = [(dy, 0), (-dy, 0)]
        start = -math.pi / 2
    else:
        arcs = [(dy, dz), (-dy, dz), (-dy, -dz), (dy, -dz)]
        start = 0
    wire = BRepBuilderAPI_MakeWire()
    step = math.tau / len(arcs)
    for i, (u, v) in enumerate(arcs):
        center = gp_Pnt(x, y + u, z + v)
        circle = gp_Circ(gp_Ax2(center, gp_Dir(1, 0, 0), gp_Dir(0, 1, 0)), radius)
        end = start + step
        wire.Add(BRepBuilderAPI_MakeEdge(circle, start, end).Edge())
        u1, v1 = arcs[(i + 1) % len(arcs)]
        p = y + radius * math.cos(end)
        q = z + radius * math.sin(end)
        wire.Add(BRepBuilderAPI_MakeEdge(gp_Pnt(x, p + u, q + v), gp_Pnt(x, p + u1, q + v1)).Edge())
        start = end
    result = wire.Wire()
    result.Reverse()
    return result


def _panel_area(part, openings):
    # For high-count pegboards, validate the analytic 2D pattern directly.
    # OCCT's general wire nesting test is quadratic in the number of holes.
    yz = [_vector(p, 2) for p in part['outline']]
    if yz[0] == yz[-1]:
        yz.pop()
    if (part.get('drills') or part.get('cutouts') or len(yz) != 4 or len(set(yz)) != 4
            or any(p != s and q != t for (p, q), (s, t) in zip(yz, yz[1:] + yz[:1]))):
        raise ValueError('密集孔阵列仅支持矩形平板')
    ys, zs = zip(*yz)
    ymin, ymax, zmin, zmax = min(ys), max(ys), min(zs), max(zs)
    area = (ymax - ymin) * (zmax - zmin)
    active = []
    for y, z, a, b, r in sorted(openings, key=lambda h: h[0] - h[2]):
        if min(y - a - ymin, ymax - y - a, z - b - zmin, zmax - z - b) <= 1e-6:
            raise ValueError('STEP 孔位超出板面')
        active = [h for h in active if h[0] + h[2] >= y - a - 1e-6]
        for cy, cz, hw, hh, cr in active:
            if abs(z - cz) > b + hh + 1e-6:
                continue
            # Distance between the unrounded core rectangles must exceed
            # their combined corner radii. Circles simply have a point core.
            dy = max(0, abs(y - cy) - (a - r) - (hw - cr))
            dz = max(0, abs(z - cz) - (b - r) - (hh - cr))
            if math.hypot(dy, dz) <= r + cr + 1e-6:
                raise ValueError('STEP 板面孔位相交或相切')
        active.append((y, z, a, b, r))
        area -= 4 * a * b - (4 - math.pi) * r * r
    return area


def _solid(part, dense=False):
    length = _number(part['length'], minimum=0.01)
    x = -length / 2
    plane = gp_Pln(gp_Pnt(x, 0, 0), gp_Dir(1, 0, 0))
    section = BRepBuilderAPI_MakeFace(plane, _polygon(x, part['outline']))
    for loop in part.get('cutouts', []):
        section.Add(_polygon(x, loop, inner=True))
    openings = list(_openings(part))
    if dense:
        area = _panel_area(part, openings)
    for opening in openings:
        section.Add(_rounded_wire(x, *opening))
    if not section.IsDone() or (not dense and not BRepCheck_Analyzer(section.Face()).IsValid()):
        raise ValueError('STEP 截面有自交、重叠或越界的开孔')
    shape = BRepPrimAPI_MakePrism(section.Face(), gp_Vec(length, 0, 0)).Shape()
    volume = _volume(shape)
    if dense and not math.isclose(volume, length * area, rel_tol=1e-6):
        raise ValueError('STEP 孔阵列体积校验失败')
    for drill in part.get('drills', []):
        axis = gp_Ax2(gp_Pnt(*_vector(drill['start'])), _direction(drill['direction']))
        radius = _number(drill['radius'], minimum=0.0005)
        depth = _number(drill['depth'], minimum=0.001)
        if 'endRadius' in drill:
            tip = _number(drill['endRadius'], minimum=0.0005, maximum=radius - 1e-6)
            tool = BRepPrimAPI_MakeCone(axis, radius, tip, depth).Shape()
        else:
            tool = BRepPrimAPI_MakeCylinder(axis, radius, depth).Shape()
        cut = BRepAlgoAPI_Cut(shape, tool)
        if not cut.IsDone():
            raise ValueError('STEP 钻孔运算失败')
        solids = TopExp_Explorer(cut.Shape(), TopAbs_SOLID)
        if not solids.More():
            raise ValueError('STEP 钻孔后无剩余实体')
        shape = solids.Current()
        solids.Next()
        if solids.More():
            raise ValueError('STEP 钻孔将零件切分为多个实体')
        remaining = _volume(shape)
        if remaining >= volume - 1e-7:
            raise ValueError('STEP 钻孔未切到材料，请核对孔位或重复孔')
        volume = remaining
    if volume <= 0 or (not dense and not BRepCheck_Analyzer(shape).IsValid()):
        raise ValueError('STEP 零件不是有效实体')
    return shape


def _validate_size(parts):
    points = drills = 0
    for part in _array(parts, 1, 500):
        if not isinstance(part, dict):
            raise ValueError('STEP 零件记录格式不正确')
        points += len(_array(part.get('outline'), 3, 512))
        for loop in _array(part.get('cutouts', []), 0, 64):
            points += len(_array(loop, 3, 512))
        points += len(_array(part.get('holes', []), 0, 20004))
        for slot in _array(part.get('roundedCuts', []), 0, 8000):
            if not isinstance(slot, dict):
                raise ValueError('STEP 孔位数据无效')
            diameter = 2 * _number(slot.get('radius'), minimum=0.01)
            points += 4 if diameter in (slot.get('width'), slot.get('height')) else 8
        drills += len(_array(part.get('drills', []), 0, 128))
        if points > 35000 or drills > 800:
            raise ValueError('STEP 装配过大，请分批导出')


def _transfer_panels(writer, panels):
    """Transfer validated perforated prisms without quadratic wire healing.

    XCAF creates the assembly, product, style and placement references on the
    rectangular blanks. Keep each referenced B-rep, replace its shell via OCCT's
    direct topology converter, then collect only the final reachable entities.
    """
    session = writer.ChangeWriter().WS()
    process = session.TransferWriter().FinderProcess()
    model = session.Model()
    roots = []
    iterator = session.Graph().RootEntities()
    while iterator.More():
        roots.append(iterator.Value())
        iterator.Next()
    for blank, panel in panels:
        target = STEPConstruct.FindEntity_s(process, blank)
        brep = TopoDSToStep_MakeManifoldSolidBrep(TopoDS.Solid_s(panel), process)
        if not isinstance(target, StepShape_ManifoldSolidBrep) or not brep.IsDone():
            raise ValueError('STEP 孔阵列转换失败')
        target.SetOuter(brep.Value().Outer())
    model.ClearEntities()
    for entity in roots:
        model.AddWithRefs(entity)
    session.ComputeGraph(True)


def write_step(path: str, parts: list) -> None:
    """Export one independent named component per part, with local +X extrusion."""
    _validate_size(parts)
    doc = TDocStd_Document(TCollection_ExtendedString('XmlXCAF'))
    shapes = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main())
    colors = XCAFDoc_DocumentTool.ColorTool_s(doc.Main())
    root = shapes.NewShape()
    TDataStd_Name.Set_s(root, TCollection_ExtendedString('Mengkaile Assembly'))
    panels = []
    for index, part in enumerate(parts, 1):
        try:
            name = part['name']
            if not (isinstance(name, str) and name.isascii() and name.isprintable()
                    and name.strip() and len(name) <= 150):
                raise ValueError('STEP 零件名称不符合要求')
            label = TCollection_ExtendedString(name)
            rgb = _vector(part['color'], minimum=0, maximum=1)
            placement = _placement(part)
            if len(part.get('holes', [])) + len(part.get('roundedCuts', [])) > 64:
                panel = _solid(part, dense=True)
                body = _solid(dict(part, holes=[], roundedCuts=[]))
                panels.append((body, panel))
            else:
                body = _solid(part)
            definition = shapes.AddShape(body, False)
            TDataStd_Name.Set_s(definition, label)
            colors.SetColor(definition, Quantity_Color(*rgb, Quantity_TOC_sRGB), XCAFDoc_ColorGen)
            instance = shapes.AddComponent(root, definition, placement)
            TDataStd_Name.Set_s(instance, label)
        except ValueError as error:
            raise ValueError(f'第 {index} 个零件：{error}') from error
        except (KeyError, TypeError, RuntimeError) as error:
            raise ValueError(f'第 {index} 个零件的 STEP 几何数据无效') from error
    shapes.UpdateAssemblies()
    writer = STEPCAFControl_Writer()
    # The worker writes exactly one document. The 3D edges fully specify the
    # analytic surfaces; omitting duplicate 2D pcurves keeps dense panels small.
    Interface_Static.SetIVal_s('write.surfacecurve.mode', 0)
    writer.SetColorMode(True)
    writer.SetNameMode(True)
    if not writer.Transfer(doc, STEPControl_AsIs):
        raise ValueError('无法转换 STEP 装配')
    if panels:
        _transfer_panels(writer, panels)
    if writer.Write(path) != IFSelect_RetDone:
        raise ValueError('无法生成 STEP 装配文件')
