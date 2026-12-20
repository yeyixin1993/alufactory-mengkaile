"""Extract measurements from STEP solids in the isolated CAD worker.

OCCT transfers the model to millimetres. Vectors in the result are in the
original right-handed CAD world frame. The caller maps them to designer axes
and asks the customer to verify the catalogue match before ordering.
"""

import math
import re
from itertools import combinations
from typing import NamedTuple

from OCP.Bnd import Bnd_Box
from OCP.BRepAdaptor import BRepAdaptor_Surface
from OCP.BRepBndLib import BRepBndLib
from OCP.BRepGProp import BRepGProp
from OCP.GProp import GProp_GProps
from OCP.GeomAbs import GeomAbs_BSplineSurface, GeomAbs_Cone, GeomAbs_Cylinder, GeomAbs_Plane
from OCP.IFSelect import IFSelect_RetDone
from OCP.IntCurvesFace import IntCurvesFace_ShapeIntersector
from OCP.Quantity import Quantity_Color, Quantity_TOC_sRGB
from OCP.STEPCAFControl import STEPCAFControl_Reader
from OCP.STEPConstruct import STEPConstruct, STEPConstruct_ExternRefs
from OCP.StepShape import StepShape_AdvancedFace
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
from OCP.gce import gce_MakeCirc
from OCP.gp import gp_Ax3, gp_Dir, gp_Lin, gp_Pnt, gp_Trsf, gp_Vec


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


_THREAD = re.compile(
    r'(?:(?:TAP(?:PED)?|THREAD(?:ED)?)\s+)?M([34568])'
    r'(?:\s*[X×]\s*(0?\.\d+|1(?:\.\d+)?))?(?:\s*-\s*[4-8][HG])?',
    re.IGNORECASE,
)


def _face_threads(reader):
    """Index explicit thread callouts once, by the actual transferred face.

    Matching on station or radius alone would leak one member's machining
    into other members or the blind hole on the opposite side.
    """
    process = reader.Reader().WS().TransferReader().TransientProcess()
    faces = TopTools_IndexedMapOfShape()
    labels = {}
    for i in range(1, process.NbMapped() + 1):
        entity = process.Mapped(i)
        if not isinstance(entity, StepShape_AdvancedFace) or not entity.Name():
            continue
        try:
            text = entity.Name().ToCString().strip()
        except UnicodeError:
            continue
        match = _THREAD.fullmatch(text)
        if not match:
            continue
        if match[2] and not 0 < float(match[2]) <= 1.25:
            continue
        face = STEPConstruct.FindShape_s(process, entity)
        if not face.IsNull() and face.ShapeType() == TopAbs_FACE:
            labels.setdefault(faces.Add(face), set()).add('M' + match[1])
    return lambda face: labels.get(faces.FindIndex(face), ())


class _Wall(NamedTuple):
    lo: float
    hi: float
    rlo: float
    rhi: float
    start: float
    sweep: float
    threads: tuple = ()


def _wall(face, surface, center, axes):
    """Measure a trimmed inner arc. All patches share the section coordinate frame."""
    u0, u1 = surface.FirstUParameter(), surface.LastUParameter()
    v0, v1 = surface.FirstVParameter(), surface.LastVParameter()
    kind = surface.GetType()
    spline = kind == GeomAbs_BSplineSurface
    swapped = spline and surface.UDegree() == 1

    def arc(t, h):
        u, v = (h, t) if swapped else (t, h)
        return surface.Value(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v)

    if spline:
        # Some STEP writers turn split cylinders into ruled rational splines.
        # First fit a circle, then check the entire patch against its cylinder.
        if (surface.UDegree() == 1) == (surface.VDegree() == 1):
            return
        fit = gce_MakeCirc(arc(0, .5), arc(.25, .5), arc(.5, .5))
        if not fit.IsDone():
            return
        primitive = fit.Value()
    else:
        primitive = surface.Cylinder() if kind == GeomAbs_Cylinder else surface.Cone()
    tolerance = 0.002 if spline else 1e-5
    k = next((i for i, a in enumerate(axes) if a.IsParallel(primitive.Axis().Direction(), tolerance)), None)
    if k is None:
        return
    axis = gp_Vec(axes[k])
    across = gp_Vec(axes[(k + 1) % 3])
    up = axis.Crossed(across)
    delta = gp_Vec(center, primitive.Location())
    offset = delta - axis * delta.Dot(axis)
    origin = center.Translated(offset)
    # Test the material normal rather than relying on STEP orientation flags.
    p, du, dv = gp_Pnt(), gp_Vec(), gp_Vec()
    surface.D1((u0 + u1) / 2, (v0 + v1) / 2, p, du, dv)
    radial = gp_Vec(origin, p)
    inward = (radial - axis * radial.Dot(axis)).Dot(du.Crossed(dv)) < 0
    if inward == (face.Orientation() == TopAbs_REVERSED):
        return

    def station(t, h):
        vec = gp_Vec(origin, arc(t, h))
        return vec.Dot(axis), vec.Crossed(axis).Magnitude()

    if spline:
        if any(abs(station(t / 8, h)[1] - primitive.Radius()) > 0.025
               for h in (0, .5, 1) for t in range(9)):
            return
    (lo, rlo), (hi, rhi) = sorted([station(.5, 0), station(.5, 1)])
    if hi - lo < 0.001:
        return
    angles = []
    for i in range(5):
        radial = gp_Vec(origin, arc(i / 4, .5))
        angles.append(math.atan2(radial.Dot(up), radial.Dot(across)))
    sweep = sum(math.remainder(b - a, math.tau) for a, b in zip(angles, angles[1:]))
    start = angles[0] if sweep >= 0 else angles[-1]
    wall = _Wall(lo, hi, rlo, rhi, start % math.tau, abs(sweep))
    # Axial centre bores may drift by a few microns on long spline runs.
    precision = 1 if k == 0 else 3
    key = k, round(offset.Dot(across), precision), round(offset.Dot(up), precision)
    return key, origin, wall


def _circular(walls):
    """Union of angular intervals, so repeated quarter-round fillets never become holes."""
    intervals = []
    for wall in walls:
        end = wall.start + wall.sweep
        intervals.append((wall.start, end))
        if end > math.tau:
            intervals.append((0, end - math.tau))
    reached = 0
    for a, b in sorted(intervals):
        if a > reached + 0.015:
            return False
        reached = max(reached, b)
    return reached >= math.tau - 0.015


def _hits(intersector, point, axis, half):
    intersector.Perform(gp_Lin(point, axis), -half - 1, half + 1)
    if not intersector.IsDone():
        return None
    return [intersector.WParameter(i + 1) for i in range(intersector.NbPnt())]


def _sealed_normals(intersector, center, axes, size):
    """Probe each nominal slot lane away from the ends. A drilled opening
    may interrupt a closed skin locally but a real slot runs along the rail."""
    sealed = []
    for k, cross in ((1, 2), (2, 1)):
        lanes = min(4, max(1, round(size[cross] / size[k])))
        half = size[k] / 2
        votes = {1: [], -1: []}
        for lane in range(lanes):
            offset = size[cross] * ((lane + .5) / lanes - .5)
            origin = center.Translated(gp_Vec(axes[cross]) * offset)
            counts = {1: 0, -1: 0}
            for fraction in (-.37, -.18, .03, .21, .39):
                p = origin.Translated(gp_Vec(axes[0]) * (size[0] * fraction))
                hits = _hits(intersector, p, axes[k], half)
                for sign in counts:
                    if hits and max(sign * t for t in hits) >= half - 0.15:
                        counts[sign] += 1
            for sign in votes:
                votes[sign].append(counts[sign] >= 3)
        for sign in votes:
            if all(votes[sign]):
                sealed.append(axes[k] if sign == 1 else axes[k].Reversed())
    return sealed


def _drill(walls, half, sign, through):
    # Distances are measured from the outside envelope, even on an open slot.
    cuts = sorted((half - w.hi, half - w.lo, w.rhi, w.rlo) if sign == 1
                  else (half + w.lo, half + w.hi, w.rlo, w.rhi) for w in walls)
    straight = {round(a, 3) for _, _, a, b in cuts if abs(a - b) <= 0.025}
    if not straight:
        return
    radius = min(straight)
    if radius <= 0 or len(straight) > 2:
        return
    depth = 2 * half if through else max(end for _, end, _, _ in cuts)
    if depth <= 0 or depth > 2 * half + .03:
        return
    result = {'diameter': round(radius * 2, 5), 'through': through, 'depth': round(depth, 5)}
    head = [(d, end, a, b) for d, end, a, b in cuts if max(a, b) > radius + .025]
    if head:
        # Accept a single entry shoulder or taper only. Opposing heads or
        # multiple interior steps cannot be reproduced by the designer.
        flange = max(a for _, _, a, _ in head)
        shoulder = max(end for _, end, _, _ in head)
        if (shoulder >= depth - .01 or any(d < shoulder - .02 and a <= radius + .025
                                          for d, _, a, _ in cuts)
                or any(abs(a - flange) > .025 or min(abs(b - radius), abs(b - flange)) > .025
                       for _, _, a, b in head)):
            return
        result.update(headDiameter=round(2 * flange, 5), headDepth=round(shoulder, 5),
                      headType='cone' if any(a - b > .025 for _, _, a, b in head) else 'flat')
    return result


def _bores(shape, surfaces, center, axes, size, warnings, probe_slots):
    groups = {}
    for face, surface, threads in surfaces:
        measured = _wall(face, surface, center, axes)
        if measured:
            key, origin, wall = measured
            if threads:
                wall = wall._replace(threads=tuple(threads))
            groups.setdefault(key, (origin, []))[1].append(wall)

    intersector = IntCurvesFace_ShapeIntersector()
    intersector.Load(shape, 1e-6)
    sealed = _sealed_normals(intersector, center, axes, size) if probe_slots else []
    groups = [(key[0], p, walls) for key, (p, walls) in groups.items() if _circular(walls)]
    if len(groups) > 256:
        warnings.append('孔候选过多，请核对原图纸。')
        return 0, [], sealed
    longitudinal = 0
    holes = []
    ambiguous = 0
    for k, point, walls in groups:
        axis = axes[k]
        half = size[k] / 2
        hits = _hits(intersector, point, axis, half)
        if hits is None:
            continue
        if k == 0:
            longitudinal += int(not hits)
            continue
        through = not hits
        if through:
            # Prefer the wide entry on a counterbore. On an equal diameter
            # through hole prefer the flush face over a recessed slot floor.
            lo = max((round(w.rlo, 3), round(-w.lo, 3)) for w in walls)
            hi = max((round(w.rhi, 3), round(w.hi, 3)) for w in walls)
            sign = 1 if hi >= lo else -1
            entries = [(sign, walls)]
        else:
            # Opposing blind drills may share a centreline. Only count walls
            # reachable from that side without crossing uncut material.
            entries = [
                (1, [w for w in walls if w.lo >= max(hits) - .025]),
                (-1, [w for w in walls if w.hi <= min(hits) + .025]),
            ]
        for sign, visible in entries:
            if not visible:
                continue
            drill = _drill(visible, half, sign, through)
            if drill:
                threads = {label for w in visible for label in w.threads
                           if abs(w.rlo * 2 - drill['diameter']) < .025
                           and abs(w.rhi * 2 - drill['diameter']) < .025}
                if threads:
                    thread = next(iter(threads))
                    nominal = int(thread[1:])
                    if len(threads) == 1 and nominal * .6 <= drill['diameter'] <= nominal + .025:
                        drill['threadSize'] = thread
                    else:
                        warnings.append('孔壁螺纹标注存在冲突，请手动核对攻丝规格。')
                holes.append((axis if sign == 1 else axis.Reversed(), point, drill))
            else:
                ambiguous += 1
    if ambiguous:
        warnings.append(f'有 {ambiguous} 处复杂孔形无法确认，请对照原图手动设置。')
    if len(holes) > 128:
        warnings.append('横孔候选过多，请核对原图纸。')
        holes = []
    return longitudinal, holes, sealed


def _measure(shape, face_threads=None):
    normals, surfaces = {}, []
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
        elif surface.GetType() in (GeomAbs_Cylinder, GeomAbs_Cone, GeomAbs_BSplineSurface):
            surfaces.append((face, surface, face_threads(face) if face_threads else ()))
        faces.Next()
    (size, center, axes), reliable = _section_box(shape, normals)
    BRepGProp.VolumeProperties_s(shape, props)
    volume = abs(props.Mass())
    if not math.isfinite(volume) or volume <= 0:
        raise ValueError('STEP 实体的体积无效，请检查封闭性。')
    rectangular = reliable and math.isclose(volume, math.prod(size), rel_tol=1e-7)
    warnings = [] if reliable else ['未找到可靠的正交基准面，尺寸仅为外包尺寸。']
    longitudinal, holes, sealed = _bores(shape, surfaces, center, axes, size, warnings,
                                         reliable and not rectangular)
    return size, center, axes, rectangular, warnings, longitudinal, holes, sealed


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
    size, center, axes, rectangular, warnings, longitudinal, holes, sealed = geometry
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
        'sealedNormals': [world(normal) for normal in sealed],
        'bores': [{'axis': world(axis), 'point': world(point), **drill}
                  for axis, point, drill in holes],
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

    face_threads = _face_threads(reader)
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
                measured[index] = _measure(definition, face_threads)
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
