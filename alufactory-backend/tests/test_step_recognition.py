"""Exercise the native STEP reader with real parts and assembly instances."""
import json
import os
import re
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

try:
    from OCP.BRepAlgoAPI import BRepAlgoAPI_Cut
    from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeFace, BRepBuilderAPI_Transform, BRepBuilderAPI_NurbsConvert
    from OCP.BRepPrimAPI import BRepPrimAPI_MakeBox, BRepPrimAPI_MakeCylinder, BRepPrimAPI_MakeCone
    from OCP.IFSelect import IFSelect_RetDone
    from OCP.STEPCAFControl import STEPCAFControl_Writer
    from OCP.STEPControl import STEPControl_AsIs, STEPControl_Writer
    from OCP.TCollection import TCollection_ExtendedString
    from OCP.TDataStd import TDataStd_Name
    from OCP.TDocStd import TDocStd_Document
    from OCP.TopLoc import TopLoc_Location
    from OCP.XCAFDoc import XCAFDoc_DocumentTool
    from OCP.gp import gp_Ax1, gp_Ax2, gp_Dir, gp_Pln, gp_Pnt, gp_Trsf, gp_Vec
    from app.step_export import write_step
    from app.step_recognition import read_step
    OCP_AVAILABLE = True
except ModuleNotFoundError as exc:
    if not (exc.name or '').startswith('OCP'):
        raise
    OCP_AVAILABLE = False


@unittest.skipUnless(OCP_AVAILABLE, 'cadquery-ocp (OCP) is not installed')
class StepRecognitionTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = str(Path(directory.name) / 'model.stp')

    def write(self, *shapes):
        writer = STEPControl_Writer()
        for shape in shapes:
            self.assertEqual(writer.Transfer(shape, STEPControl_AsIs), IFSelect_RetDone)
        self.assertEqual(writer.Write(self.path), IFSelect_RetDone)

    def assembly(self, linked=False):
        doc = TDocStd_Document(TCollection_ExtendedString('XmlXCAF'))
        tool = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main())
        root = tool.NewShape()
        sub = tool.NewShape()
        rail = tool.AddShape(BRepPrimAPI_MakeBox(800, 40, 20).Shape(), False)
        TDataStd_Name.Set_s(rail, TCollection_ExtendedString('shared-2040'))
        tr = gp_Trsf()
        tr.SetTranslation(gp_Vec(0, 30, 50))
        tool.AddComponent(sub, rail, TopLoc_Location(tr))
        for offset in [0, 100]:
            tr.SetTranslation(gp_Vec(offset, 0, offset))
            tool.AddComponent(root, sub, TopLoc_Location(tr))
        tool.UpdateAssemblies()
        writer = STEPCAFControl_Writer()
        if linked:
            self.assertTrue(writer.Transfer(doc, STEPControl_AsIs, 'external-'))
        else:
            self.assertTrue(writer.Transfer(doc, STEPControl_AsIs))
        self.assertEqual(writer.Write(self.path), IFSelect_RetDone)

    def test_repeated_nested_assembly_preserves_occurrences(self):
        self.assembly()
        parts = read_step(self.path)['parts']
        self.assertCountEqual([p['center'] for p in parts], [[400, 50, 60], [500, 50, 160]])
        for part in parts:
            self.assertEqual(part['size'], [800, 40, 20])
            self.assertEqual(part['name'], 'shared-2040')
            self.assertTrue(part['rectangular'])
        with patch('app.step_recognition.MAX_PARTS', 1), self.assertRaisesRegex(ValueError, '分批'):
            read_step(self.path)

    def test_linked_files_rejected_even_when_present(self):
        self.assembly(linked=True)
        with self.assertRaisesRegex(ValueError, '外部文件'):
            read_step(self.path)

    def test_rotated_solid_without_assembly_frame(self):
        rotation = gp_Trsf()
        rotation.SetRotation(gp_Ax1(gp_Pnt(), gp_Dir(1, 2, 3)), 0.78)
        rotation.SetTranslationPart(gp_Vec(-30, 50, 19))
        rail = BRepPrimAPI_MakeBox(gp_Pnt(-250, -20, -10), 500, 40, 20).Shape()
        self.write(BRepBuilderAPI_Transform(rail, rotation, True).Shape())
        part, = read_step(self.path)['parts']
        self.assertEqual(part['size'], [500, 40, 20])
        for value, expected in zip(part['center'], [-30, 50, 19]):
            self.assertAlmostEqual(value, expected)
        for measured, original in zip(part['axes'], [(1, 0, 0), (0, 1, 0), (0, 0, 1)]):
            self.assertTrue(gp_Dir(*measured).IsParallel(gp_Dir(*original).Transformed(rotation), 1e-6))

    def test_metres_are_converted_to_millimetres(self):
        self.write(BRepPrimAPI_MakeBox(0.55, 0.04, 0.02).Shape())
        path = Path(self.path)
        path.write_text(path.read_text().replace('SI_UNIT(.MILLI.,.METRE.)', 'SI_UNIT($,.METRE.)'))
        part, = read_step(self.path)['parts']
        self.assertEqual(part['size'], [550, 40, 20])
        self.assertEqual(part['center'], [275, 20, 10])

    def test_machined_member_round_trip(self):
        axes = [[0, 0, 1], [1, 0, 0], [0, 1, 0]]
        write_step(self.path, [{
            'name': 'MKL:P:2020', 'center': [40, 50, 60], 'axes': axes,
            'color': [0.8, 0.7, 0.6], 'length': 500,
            'outline': [[-10, -10], [10, -10], [10, 10], [-10, 10]],
            'holes': [{'y': 0, 'z': 0, 'radius': 2.6}],
            'drills': [{'start': [240, -11, 0], 'direction': [0, 1, 0], 'radius': 3, 'depth': 22}],
        }])
        part, = read_step(self.path)['parts']
        json.dumps(part, allow_nan=False)
        self.assertEqual(part['name'], 'MKL:P:2020')
        self.assertEqual(part['color'], [0.8, 0.7, 0.6])
        self.assertEqual(part['center'], [40, 50, 60])
        self.assertEqual(part['basis'], axes)
        self.assertEqual(part['axes'], axes)
        self.assertFalse(part['rectangular'])
        self.assertEqual(part['longitudinalBores'], 1)
        self.assertEqual(part['bores'], [{'axis': [1, 0, 0], 'point': [40, 50, 300], 'diameter': 6,
                                          'depth': 20, 'through': True}])

    def test_blind_from_both_sides_and_offset_spline_hole(self):
        rail = BRepPrimAPI_MakeBox(200, 40, 20).Shape()
        for x, y, z, dz, radius, depth in [(20, 10, 21, -1, 3, 6), (20, 10, -1, 1, 4, 9),
                                          (150, 30, 21, -1, 2, 22)]:
            axis = gp_Ax2(gp_Pnt(x, y, z), gp_Dir(0, 0, dz))
            cutter = BRepPrimAPI_MakeCylinder(axis, radius, depth).Shape()
            if x == 150:
                cutter = BRepBuilderAPI_NurbsConvert(cutter).Shape()
            rail = BRepAlgoAPI_Cut(rail, cutter).Shape()
        self.write(rail)
        part, = read_step(self.path)['parts']
        self.assertCountEqual(part['bores'], [
            {'axis': [0, 0, 1], 'point': [20, 10, 10], 'diameter': 6, 'through': False, 'depth': 5},
            {'axis': [0, 0, -1], 'point': [20, 10, 10], 'diameter': 8, 'through': False, 'depth': 8},
            {'axis': [0, 0, 1], 'point': [150, 30, 10], 'diameter': 4, 'through': True, 'depth': 20},
        ])

    def test_explicit_thread_label_is_bound_to_one_cylindrical_face(self):
        write_step(self.path, [{
            'name': 'M6', 'center': [0, 0, 0], 'length': 220, 'color': [.5, .5, .5],
            'axes': [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
            'outline': [[-10, -10], [10, -10], [10, 10], [-10, 10]],
            'drills': [{'start': [20, sign * 10, 0], 'direction': [0, -sign, 0], 'radius': 2.5, 'depth': 6}
                       for sign in (1, -1)],
        }])
        path = Path(self.path)
        original = path.read_text()
        refs = re.findall(r'#(\d+) = CYLINDRICAL_SURFACE\(', original)
        self.assertEqual(len(refs), 2)
        # Name just one ADVANCED_FACE in the actual STEP file. The other
        # blind hole shares its diameter, centreline, depth and part name.
        face = re.search(r"ADVANCED_FACE\('',\([^)]*\),#" + refs[0] + r",\.F\.\);", original)[0]
        for label, expected in [('M6', 'M6'), ('M6x1-6H', 'M6'), ('', None), ('M60', None),
                                ('M6 clearance', None), ('M6x20', None), ('M6x0.0', None), ('M3', None)]:
            with self.subTest(label=label):
                path.write_text(original.replace(face, face.replace("''", f"'{label}'")))
                part, = read_step(self.path)['parts']
                self.assertEqual(len(part['bores']), 2)
                self.assertCountEqual([b.get('threadSize') for b in part['bores']], [expected, None])

    def test_supported_metric_thread_sizes(self):
        rail = BRepPrimAPI_MakeBox(240, 30, 30).Shape()
        sizes = [3, 4, 5, 6, 8]
        for i, size in enumerate(sizes):
            axis = gp_Ax2(gp_Pnt(20 + i * 45, 15, -1), gp_Dir(0, 0, 1))
            cutter = BRepPrimAPI_MakeCylinder(axis, size / 2, 32).Shape()
            rail = BRepAlgoAPI_Cut(rail, cutter).Shape()
        self.write(rail)
        path = Path(self.path)
        text = path.read_text()
        for ref, radius in re.findall(r"#(\d+) = CYLINDRICAL_SURFACE\('',#\d+,([\d.]+)\);", text):
            face = re.search(r"ADVANCED_FACE\('',\([^)]*\),#" + ref + r",\.F\.\);", text)[0]
            text = text.replace(face, face.replace("''", f"'M{int(float(radius) * 2)}'"))
        path.write_text(text)
        part, = read_step(self.path)['parts']
        self.assertCountEqual([(b['diameter'], b.get('threadSize')) for b in part['bores']],
                              [(size, f'M{size}') for size in sizes])

    def test_conflicting_thread_labels_on_interrupted_wall(self):
        rail = BRepPrimAPI_MakeBox(220, 30, 30).Shape()
        rail = BRepAlgoAPI_Cut(rail, BRepPrimAPI_MakeBox(gp_Pnt(-1, 8, 10), 222, 14, 10).Shape()).Shape()
        axis = gp_Ax2(gp_Pnt(60, 15, -1), gp_Dir(0, 0, 1))
        self.write(BRepAlgoAPI_Cut(rail, BRepPrimAPI_MakeCylinder(axis, 2.5, 32).Shape()).Shape())
        path = Path(self.path)
        text = path.read_text()
        refs = re.findall(r'#(\d+) = CYLINDRICAL_SURFACE\(', text)
        self.assertEqual(len(refs), 2)
        for ref, name in zip(refs, ['M5', 'M6']):
            face = re.search(r"ADVANCED_FACE\('',\([^)]*\),#" + ref + r",\.F\.\);", text)[0]
            text = text.replace(face, face.replace("''", f"'{name}'"))
        path.write_text(text)
        part, = read_step(self.path)['parts']
        bore, = part['bores']
        self.assertNotIn('threadSize', bore)
        self.assertTrue(part['warnings'])

    def test_flat_and_conical_heads_and_unsupported_steps(self):
        rail = BRepPrimAPI_MakeBox(240, 30, 30).Shape()
        for x, z, direction in [(30, 31, -1), (90, -1, 1), (190, 31, -1)]:
            axis = gp_Ax2(gp_Pnt(x, 15, z), gp_Dir(0, 0, direction))
            rail = BRepAlgoAPI_Cut(rail, BRepPrimAPI_MakeCylinder(axis, 3, 32).Shape()).Shape()
            recess = BRepPrimAPI_MakeCone(axis, 7, 3, 4) if x == 90 else BRepPrimAPI_MakeCylinder(axis, 6, 6)
            rail = BRepAlgoAPI_Cut(rail, recess.Shape()).Shape()
            if x == 190:
                rail = BRepAlgoAPI_Cut(rail, BRepPrimAPI_MakeCylinder(axis, 5, 9).Shape()).Shape()
        self.write(rail)
        part, = read_step(self.path)['parts']
        self.assertTrue(part['warnings'])
        self.assertCountEqual(part['bores'], [
            {'axis': [0, 0, 1], 'point': [30, 15, 15], 'diameter': 6, 'through': True, 'depth': 30,
             'headType': 'flat', 'headDiameter': 12, 'headDepth': 5},
            {'axis': [0, 0, -1], 'point': [90, 15, 15], 'diameter': 6, 'through': True, 'depth': 30,
             'headType': 'cone', 'headDiameter': 12, 'headDepth': 3},
        ])

    def test_recessed_slot_and_interrupted_blind_wall(self):
        rail = BRepPrimAPI_MakeBox(400, 30, 30).Shape()
        for start, dimensions in [((-1, 10, -1), (402, 10, 10)), ((-1, 21, 10), (402, 10, 10)),
                                  ((-1, 10, 21), (402, 10, 7))]:
            rail = BRepAlgoAPI_Cut(rail, BRepPrimAPI_MakeBox(gp_Pnt(*start), *dimensions).Shape()).Shape()
        for x, z, direction in [(30, 31, -1), (195, -1, 1)]:
            axis = gp_Ax2(gp_Pnt(x, 15, z), gp_Dir(0, 0, direction))
            rail = BRepAlgoAPI_Cut(rail, BRepPrimAPI_MakeCylinder(axis, 4, 11.2).Shape()).Shape()
        self.write(rail)
        part, = read_step(self.path)['parts']
        self.assertCountEqual(part['sealedNormals'], [[0, -1, 0], [0, 0, 1]])
        self.assertCountEqual(part['bores'], [
            {'axis': [0, 0, 1], 'point': [30, 15, 15], 'diameter': 8, 'through': False, 'depth': 10.2},
            {'axis': [0, 0, -1], 'point': [195, 15, 15], 'diameter': 8, 'through': False, 'depth': 10.2},
        ])

    @unittest.skipUnless(os.environ.get('DESIGNER_STEP_SAMPLE_DIR'), 'external STEP fixtures not configured')
    def test_customer_split_cylinders(self):
        folder = Path(os.environ['DESIGNER_STEP_SAMPLE_DIR'])
        for name, counts, through, flat in [('一', [8, 3], 1, 1), ('两', [4, 10, 10, 4], 4, 4),
                                            ('三', [5, 5, 7, 7, 6], 3, 0), ('四', [17, 17], 6, 4)]:
            parts = read_step(str(folder / f'{name}面开孔.stp'))['parts']
            self.assertCountEqual([len(p['bores']) for p in parts], counts)
            drills = [b for p in parts for b in p['bores']]
            self.assertEqual(sum(b['through'] for b in drills), through)
            self.assertEqual(sum('headType' in b for b in drills), flat)
            for part in parts:
                self.assertEqual(part['longitudinalBores'], 1)
                self.assertCountEqual(part['sealedNormals'], [[-1, 0, 0], [0, 0, 1]])
                self.assertEqual(len({tuple(b['axis']) for b in part['bores']}), ' 一两三四'.index(name))
                self.assertFalse(part['warnings'])
            for bore in drills:
                self.assertAlmostEqual(bore['depth'], 30 if bore['through'] else 10.2)
                if 'headType' in bore:
                    self.assertEqual((bore['diameter'], bore['headType'], bore['headDiameter'], bore['headDepth']),
                                     (8.5, 'flat', 12, 9.2))

    def test_unknown_section_and_surface_warnings(self):
        face = BRepBuilderAPI_MakeFace(gp_Pln(gp_Pnt(), gp_Dir(0, 0, 1)), 0, 20, 0, 20).Face()
        self.write(BRepPrimAPI_MakeCylinder(10, 500).Shape(), face)
        result = read_step(self.path)
        part, = result['parts']
        self.assertTrue(result['warnings'])
        self.assertTrue(part['warnings'])
        self.assertFalse(part['rectangular'])
        self.assertEqual(part['longitudinalBores'], 0)
        self.write(face)
        with self.assertRaisesRegex(ValueError, '封闭实体'):
            read_step(self.path)

    def test_invalid_input(self):
        Path(self.path).write_bytes(b'not a STEP file')
        with self.assertRaises(ValueError):
            read_step(self.path)
