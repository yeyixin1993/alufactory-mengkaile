"""Exercise the native STEP reader with real parts and assembly instances."""
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeFace, BRepBuilderAPI_Transform
from OCP.BRepPrimAPI import BRepPrimAPI_MakeBox, BRepPrimAPI_MakeCylinder
from OCP.IFSelect import IFSelect_RetDone
from OCP.STEPCAFControl import STEPCAFControl_Writer
from OCP.STEPControl import STEPControl_AsIs, STEPControl_Writer
from OCP.TCollection import TCollection_ExtendedString
from OCP.TDataStd import TDataStd_Name
from OCP.TDocStd import TDocStd_Document
from OCP.TopLoc import TopLoc_Location
from OCP.XCAFDoc import XCAFDoc_DocumentTool
from OCP.gp import gp_Ax1, gp_Dir, gp_Pln, gp_Pnt, gp_Trsf, gp_Vec

from app.step_export import write_step
from app.step_recognition import read_step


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
        self.assertEqual(part['bores'], [{'axis': [1, 0, 0], 'point': [40, 50, 300], 'diameter': 6}])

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
