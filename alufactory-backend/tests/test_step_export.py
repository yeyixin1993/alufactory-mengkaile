"""Verify actual B-reps with an independent STEPControl read of each export."""
import math
import tempfile
import unittest
from pathlib import Path

try:
    from OCP.BRepBndLib import BRepBndLib
    from OCP.BRepCheck import BRepCheck_Analyzer
    from OCP.BRepGProp import BRepGProp
    from OCP.Bnd import Bnd_Box
    from OCP.GProp import GProp_GProps
    from OCP.IFSelect import IFSelect_RetDone
    from OCP.STEPControl import STEPControl_Reader
    from OCP.TopAbs import TopAbs_SOLID
    from OCP.TopExp import TopExp_Explorer
    from app.step_export import write_step
    OCP_AVAILABLE = True
except ModuleNotFoundError as exc:
    if not (exc.name or '').startswith('OCP'):
        raise
    OCP_AVAILABLE = False


def part(**values):
    return {
        'name': 'MK-2020',
        'center': [0, 0, 0],
        'axes': [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
        'color': [0.35, 0.65, 0.92],
        'length': 500,
        'outline': [[-10, -10], [10, -10], [10, 10], [-10, 10]],
        **values,
    }


@unittest.skipUnless(OCP_AVAILABLE, 'cadquery-ocp (OCP) is not installed')
class StepExportTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = str(Path(directory.name) / 'assembly.stp')

    def solids(self, parts):
        write_step(self.path, parts)
        reader = STEPControl_Reader()
        self.assertEqual(reader.ReadFile(self.path), IFSelect_RetDone)
        self.assertTrue(reader.TransferRoots())
        iterator = TopExp_Explorer(reader.OneShape(), TopAbs_SOLID)
        result = []
        while iterator.More():
            solid = iterator.Current()
            self.assertTrue(BRepCheck_Analyzer(solid).IsValid())
            bounds = Bnd_Box()
            BRepBndLib.AddOptimal_s(solid, bounds, False, False)
            props = GProp_GProps()
            BRepGProp.VolumeProperties_s(solid, props)
            result.append((tuple(round(n, 5) for n in bounds.Get()), props.Mass()))
            iterator.Next()
        self.assertEqual(len(result), len(parts))
        return result

    def test_instances_are_distinct_and_local_axes_are_columns(self):
        members = [
            part(),
            part(name='UPRIGHT', center=[40, 50, 60], axes=[[0, 0, 1], [1, 0, 0], [0, 1, 0]]),
        ]
        solids = self.solids(members)
        self.assertCountEqual([bounds for bounds, volume in solids], [
            (-250, -10, -10, 250, 10, 10),
            (30, 40, -190, 50, 60, 310),
        ])
        document = Path(self.path).read_text('ascii')
        self.assertIn('MK-2020', document)
        self.assertIn('UPRIGHT', document)
        self.assertIn('NEXT_ASSEMBLY_USAGE_OCCURRENCE', document)
        self.assertIn('COLOUR_RGB', document)

    def test_open_groove_cutout_axial_bore_and_side_drill_are_physical(self):
        member = part(
            outline=[[-10, -10], [-10, 10], [10, 10], [10, 1], [7, 1],
                     [7, -1], [10, -1], [10, -10], [-10, -10]],
            cutouts=[[[5, -6], [6, -6], [6, -4], [5, -4]]],
            holes=[{'y': 0, 'z': 0, 'radius': 2.6}],
            drills=[{'start': [240, -11, 6], 'direction': [0, 1, 0], 'radius': 2, 'depth': 22}],
        )
        [(bounds, volume)] = self.solids([member])
        self.assertEqual(bounds, (-250, -10, -10, 250, 10, 10))
        expected = (400 - 6 - 2 - math.pi * 2.6 ** 2) * 500 - math.pi * 2 ** 2 * 20
        self.assertAlmostEqual(volume, expected, places=4)

    def test_perforated_panel_with_other_components_is_a_single_positioned_solid(self):
        panel = part(
            name='MK-PEG', length=2, axes=[[0, 0, 1], [1, 0, 0], [0, 1, 0]], center=[0, 0, 100],
            outline=[[-150, -200], [150, -200], [150, 200], [-150, 200]],
            roundedCuts=[
                {'y': -105 + 30 * i, 'z': -160 + 35 * j, 'width': 5, 'height': 15, 'radius': 2.5}
                for i in range(8) for j in range(9)
            ] + [
                {'y': 0, 'z': 160, 'width': 10, 'height': 10, 'radius': 1},
                {'y': 40, 'z': 160, 'width': 15, 'height': 5, 'radius': 2.5},
            ],
            holes=[{'y': -140, 'z': 0, 'radius': 3}],
        )
        solids = dict(self.solids([part(), panel]))
        self.assertAlmostEqual(solids[(-250, -10, -10, 250, 10, 10)], 500 * 20 * 20)
        removed = 73 * (5 * 10 + math.pi * 2.5 ** 2) + (96 + math.pi) + math.pi * 3 ** 2
        self.assertAlmostEqual(solids[(-150, -200, 99, 150, 200, 101)], 2 * (300 * 400 - removed), places=4)
        self.assertIn('MK-PEG', Path(self.path).read_text('ascii'))

    def test_large_round_array_and_bounds_checks(self):
        holes = [{'y': i * 25 - 487.5, 'z': j * 25 - 1237.5, 'radius': 3}
                 for i in range(40) for j in range(100)]
        panel = part(length=1, outline=[[-500, -1250], [500, -1250], [500, 1250], [-500, 1250]], holes=holes)
        write_step(self.path, [panel])
        self.assertEqual(Path(self.path).read_text('ascii').count('CYLINDRICAL_SURFACE'), len(holes))
        for extra in (holes[0], {'y': 497, 'z': 0, 'radius': 3}):
            with self.assertRaises(ValueError):
                write_step(self.path, [dict(panel, holes=holes + [extra])])

    def test_rejects_invalid_input_before_writing_a_partial_assembly(self):
        bad = [
            {'center': [0, math.nan, 0]}, {'length': math.inf}, {'length': True},
            {'axes': [[1, 0, 0], [1, 0, 0], [0, 0, 1]]},
            {'axes': [[1, 0, 0], [0, 1, 0], [0, 0, -1]]},
            {'outline': [[1, 1], [2, 2], [3, 3]]},
            {'holes': [{'y': 20, 'z': 0, 'radius': 2}]},
            {'cutouts': [[[3, 3], [11, 5], [3, 5]]]},
            {'roundedCuts': [{'y': 0, 'z': 0, 'width': 5, 'height': 15, 'radius': 3}]},
            {'drills': [{'start': [999, -11, 0], 'direction': [0, 1, 0], 'radius': 2, 'depth': 22}]},
        ]
        for changes in bad:
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                write_step(self.path, [part(), part(**changes)])
            self.assertFalse(Path(self.path).exists())
        for parts in ([], [part()] * 501):
            with self.assertRaises(ValueError):
                write_step(self.path, parts)
