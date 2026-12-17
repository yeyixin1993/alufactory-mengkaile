"""Extract measurements from STEP solids in the isolated CAD worker.

OCCT transfers the model to millimetres. Vectors in the result are in the
original right-handed CAD world frame. The caller maps them to designer axes
and asks the customer to verify the catalogue match before ordering.
"""

import math
from itertools import combinations

from OCP.Bnd import Bnd_Box
from OCP.BRepAdaptor import BRepAdaptor_Surface
from OCP.BRepBndLib import BRepBndLib
from OCP.BRepGProp import BRepGProp
from OCP.GProp import GProp_GProps
from OCP.GeomAbs import GeomAbs_Cylinder, GeomAbs_Plane
from OCP.IFSelect import IFSelect_RetDone
from OCP.IntCurvesFace import IntCurvesFace_ShapeIntersector
from OCP.Quantity import Quantity_Color, Quantity_TOC_sRGB
from OCP.STEPCAFControl import STEPCAFControl_Reader
from OCP.STEPConstruct import STEPConstruct_ExternRefs
from OCP.TCollection import TCollection_ExtendedString
from OCP.TDataStd import TDataStd_Name
from OCP.TDF import TDF_Label, TDF_LabelSequence
from OCP.TDocStd import TDocStd_Document
from OCP.TopAbs import TopAbs_COMPOUND, TopAbs_COMPSOLID, TopAbs_FACE, TopAbs_REVERSED, TopAbs_SOLID
from OCP.TopExp import TopExp_Explorer
from OCP.TopLoc import TopLoc_Location
from OCP.TopTools import TopTools_IndexedMapOfShape
from OCP.TopoDS import TopoDS, TopoDS_Iterator
from OCP.XCAFDoc import XCAFDoc_ColorGen, XCAFDoc_ColorSurf, XCAFDoc_ColorTool, XCAFDoc_DocumentTool, XCAFDoc_ShapeTool
from OCP.gp import gp_Ax3, gp_Dir, gp_Lin, gp_Pnt, gp_Trsf


MAX_PARTS = 500


def _positive(direction):
    """Deterministic sign in the definition's frame, before assembly placement."""
    xyz = direction.Coord()
    return direction.Reversed() if max(xyz, key=abs) < 0 else direction


def _bounds(shape, x, y):
    # Measure the analytic geometry with OCCT, not projected display triangles.
    z = x.Crossed(y)
    transform = gp_Trsf()
    transform.SetTransformation(gp_Ax3(gp_Pnt(), z, x))
    local = shape.Moved(TopLoc_Location(transform))
    box = Bnd_Box()
    BRepBndLib.AddOptimal_s(local, box, False, False)
    if box.IsVoid() or box.IsOpen():
        raise ValueError('STEP 实体缺少完整的外形尺寸。')
    values = box.Get()
    sizes = [values[i + 3] - values[i] for i in range(3)]
    if any(not math.isfinite(v) or v <= 0 for v in sizes):
        raise ValueError('STEP 实体尺寸无效。')
    center = gp_Pnt(*[(values[i + 3] + values[i]) / 2 for i in range(3)])
    center.Transform(transform.Inverted())
    # Longest first. Ties favour local X, then local Y. Keep a right-handed
    # basis even if reordering the measured axes required an odd permutation.
    axes = [_positive(a) for a in (x, z.Crossed(x), z)]
    order = sorted(range(3), key=lambda i: (-round(sizes[i], 4), -abs(axes[i].X()), -abs(axes[i].Y())))
    a, b = (axes[i] for i in order[:2])
    return [sizes[i] for i in order], center, [a, b, a.Crossed(b)]


def _section_box(shape, normals):
    # A slot's diagonal walls and mitered ends may have large areas. Compare
    # candidate perpendicular frames by enclosed volume rather than accepting
    # the first large face, or arbitrary inertia axes on a square section.
    directions = sorted(normals.values(), key=lambda entry: -entry[1])[:10]
    frames = set()
    best = None
    for (x, _), (y, _) in combinations(directions, 2):
        if abs(x.Dot(y)) > 1e-6:
            continue
        frame = frozenset(tuple(round(c, 5) for c in _positive(a).Coord())
                          for a in (x, y, x.Crossed(y)))
        if frame in frames:
            continue
        frames.add(frame)
        candidate = _bounds(shape, x, y)
        if best is None or math.prod(candidate[0]) < math.prod(best[0]):
            best = candidate
    if best is None:
        return _bounds(shape, gp_Dir(1, 0, 0), gp_Dir(0, 1, 0)), False
    return best, True


def _bores(shape, cylinders, center, axis, length):
    # Only inward cylinders are candidates. Rounded outside edges, bosses,
    # threads and blind/through status cannot be inferred from a diameter.
    transverse = {}
    axial = {}
    for surface in cylinders:
        cylinder = surface.Cylinder()
        direction = _positive(cylinder.Axis().Direction())
        point = cylinder.Location()
        # Closest point on the cylinder axis to the solid's centre.
        offset = sum((c - p) * d for c, p, d in zip(center.Coord(), point.Coord(), direction.Coord()))
        point.SetCoord(*[p + offset * d for p, d in zip(point.Coord(), direction.Coord())])
        key = tuple(round(c, 4) for c in (*direction.Coord(), *point.Coord()))
        if direction.IsParallel(axis, 1e-6):
            # A cross drill can split a continuous extrusion bore into many
            # cylindrical patches. Count its axis once and reject blind ends.
            axial[key] = point
        elif direction.IsNormal(axis, 1e-6):
            transverse[key, round(cylinder.Radius(), 4)] = (direction, point, 2 * cylinder.Radius())
    through = 0
    if 0 < len(axial) <= 128:
        intersector = IntCurvesFace_ShapeIntersector()
        intersector.Load(shape, 1e-6)
        for point in axial.values():
            intersector.Perform(gp_Lin(point, axis), -length / 2 - 1, length / 2 + 1)
            if intersector.IsDone() and intersector.NbPnt() == 0:
                through += 1
    return through, list(transverse.values())


def _measure(shape):
    normals, cylinders = {}, []
    props = GProp_GProps()
    faces = TopExp_Explorer(shape, TopAbs_FACE)
    count = 0
    while faces.More():
        count += 1
        if count > 12000:
            raise ValueError('单个 STEP 实体过于复杂，请简化后重新导入。')
        face = TopoDS.Face_s(faces.Current())
        surface = BRepAdaptor_Surface(face)
        if surface.GetType() == GeomAbs_Plane:
            normal = _positive(surface.Plane().Axis().Direction())
            key = tuple(round(c, 6) for c in normal.Coord())
            BRepGProp.SurfaceProperties_s(face, props)
            normals[key] = (normal, normals.get(key, (None, 0))[1] + abs(props.Mass()))
        elif surface.GetType() == GeomAbs_Cylinder and face.Orientation() == TopAbs_REVERSED:
            if surface.LastUParameter() - surface.FirstUParameter() >= math.tau - 1e-5:
                cylinders.append(surface)
        faces.Next()
    (size, center, axes), reliable = _section_box(shape, normals)
    BRepGProp.VolumeProperties_s(shape, props)
    volume = abs(props.Mass())
    if not math.isfinite(volume) or volume <= 0:
        raise ValueError('STEP 实体的体积无效，请检查封闭性。')
    rectangular = reliable and math.isclose(volume, math.prod(size), rel_tol=1e-7)
    longitudinal, holes = _bores(shape, cylinders, center, axes[0], size[0])
    warnings = [] if reliable else ['未找到可靠的正交基准面，尺寸仅为外包尺寸。']
    if len(holes) > 128:
        warnings.append('横孔候选过多，请核对原图纸。')
        holes = []
    return size, center, axes, rectangular, warnings, longitudinal, holes


def _name(label):
    name = TDataStd_Name()
    if label.FindAttribute(TDataStd_Name.GetID_s(), name):
        return ' '.join(name.Get().ToExtString().split())[:160]
    return ''


def _color(label):
    color = Quantity_Color()
    for category in (XCAFDoc_ColorSurf, XCAFDoc_ColorGen):
        if XCAFDoc_ColorTool.GetColor_s(label, category, color):
            return [round(channel, 5) for channel in color.Values(Quantity_TOC_sRGB)]
    return None


def _placed(geometry, location, name, color):
    size, center, axes, rectangular, warnings, longitudinal, holes = geometry
    transform = location.Transformation()

    def world(value):
        return [round(v, 10) for v in value.Transformed(transform).Coord()]

    part = {
        'name': name,
        'center': world(center),
        'basis': [world(gp_Dir(1, 0, 0)), world(gp_Dir(0, 1, 0)), world(gp_Dir(0, 0, 1))],
        'axes': [world(axis) for axis in axes],
        'size': [round(v, 6) for v in size],
        'rectangular': rectangular,
        'longitudinalBores': longitudinal,
        'bores': [{'axis': world(axis), 'point': world(point), 'diameter': round(d, 6)}
                  for axis, point, d in holes],
        'warnings': warnings,
    }
    if color:
        part['color'] = color
    return part


def read_step(path: str) -> dict:
    """Read single-file B-rep assemblies, retaining one part per physical solid."""
    reader = STEPCAFControl_Reader()
    reader.SetNameMode(True)
    reader.SetColorMode(True)
    if reader.ReadFile(path) != IFSelect_RetDone:
        raise ValueError('无法读取 STEP 文件，请检查文件内容。')
    # Reject linked assemblies before XCAF transfers any geometry. Use the
    # same STEP entity resolver the XCAF reader uses to discover its links.
    references = STEPConstruct_ExternRefs(reader.Reader().WS())
    references.LoadExternRefs()
    if references.NbExternRefs():
        raise ValueError('不支持外部文件引用，请导出包含全部零件的单个 STEP 文件。')
    doc = TDocStd_Document(TCollection_ExtendedString('XmlXCAF'))
    if not reader.Transfer(doc):
        raise ValueError('无法转换 STEP 模型，请导出封闭实体。')

    shapes = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main())
    roots = TDF_LabelSequence()
    shapes.GetFreeShapes(roots)
    parts = []
    skipped = 0
    # Identical members may be instanced many times. Cache only the local
    # measurements so every occurrence retains its own world transform.
    definitions = TopTools_IndexedMapOfShape()
    measured = {}

    def visit_shape(shape, location, name, color, depth):
        nonlocal skipped
        if depth > 64:
            raise ValueError('STEP 装配嵌套过深。')
        if shape.IsNull():
            skipped += 1
        elif shape.ShapeType() == TopAbs_SOLID:
            if len(parts) >= MAX_PARTS:
                raise ValueError(f'STEP 包含超过 {MAX_PARTS} 个实体，请分批导入。')
            definition = shape.Located(TopLoc_Location())
            index = definitions.Add(definition)
            if index not in measured:
                measured[index] = _measure(definition)
            parts.append(_placed(measured[index], location.Multiplied(shape.Location()),
                                 name or f'Part {len(parts) + 1}', color))
        elif shape.ShapeType() in (TopAbs_COMPOUND, TopAbs_COMPSOLID):
            children = TopoDS_Iterator(shape)
            if not children.More():
                skipped += 1
            while children.More():
                visit_shape(children.Value(), location, name, color, depth + 1)
                children.Next()
        else:
            skipped += 1

    def visit_label(label, location, depth, inherited_color=None):
        nonlocal skipped
        if depth > 64:
            raise ValueError('STEP 装配嵌套过深。')
        color = _color(label)
        if XCAFDoc_ShapeTool.IsReference_s(label):
            definition = TDF_Label()
            if not XCAFDoc_ShapeTool.GetReferredShape_s(label, definition):
                skipped += 1
                return
            location = location.Multiplied(XCAFDoc_ShapeTool.GetLocation_s(label))
            label = definition
            color = color or _color(label)
        color = color or inherited_color
        if XCAFDoc_ShapeTool.IsAssembly_s(label):
            children = TDF_LabelSequence()
            XCAFDoc_ShapeTool.GetComponents_s(label, children)
            for i in range(1, children.Length() + 1):
                visit_label(children.Value(i), location, depth + 1, color)
        else:
            visit_shape(XCAFDoc_ShapeTool.GetShape_s(label), location, _name(label), color, depth)

    for i in range(1, roots.Length() + 1):
        visit_label(roots.Value(i), TopLoc_Location(), 0)
    if not parts:
        raise ValueError('未找到可导入的封闭实体，请将曲面或线框转换为实体。')
    warnings = [f'有 {skipped} 个非实体或空对象未导入，请与原图核对。'] if skipped else []
    return {'parts': parts, 'warnings': warnings}
