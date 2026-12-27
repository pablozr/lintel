import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import bench


class LabTest(unittest.TestCase):
    def test_exact_tree(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            model = root / "model"
            model.write_bytes(b"original")
            manifest = {"model": bench.digest(model)}
            bench.verify(root, manifest)
            model.write_bytes(b"tampered")
            with self.assertRaises(ValueError):
                bench.verify(root, manifest)
            model.write_bytes(b"original")
            (root / "extra.dll").touch()
            with self.assertRaises(ValueError):
                bench.verify(root, manifest)
            model.unlink()
            with self.assertRaises(ValueError):
                bench.verify(root, manifest)

    def test_no_manifest(self):
        with (
            patch.object(sys, "argv", ["bench.py", "gpu"]),
            patch("subprocess.run") as run,
        ):
            with self.assertRaises(SystemExit):
                bench.main()
            run.assert_not_called()

    def test_verification_failure_stops_before_electron(self):
        with (
            patch.object(sys, "argv", ["bench.py", "gpu", "--trusted-release", "release.json"]),
            patch.object(bench, "verify"),
            patch("subprocess.run", side_effect=RuntimeError) as run,
        ):
            with self.assertRaises(RuntimeError):
                bench.main()
            run.assert_called_once()
            self.assertEqual(run.call_args.args[0][1].name, "verify-pack.mjs")
            env = run.call_args.kwargs["env"]
            self.assertNotIn("GPU10WH", env)
            self.assertNotIn("pack", env["PATH"].lower())

    def test_glossary_uses_original_cpu_before_accessing_pack(self):
        with (
            patch.object(sys, "argv", ["bench.py", "gpu", "--vocabulario", "ERP,Trello"]),
            patch.dict("os.environ", {"GPU10WH": "1", "LEAD": "1"}),
            patch.object(bench, "verify"),
            patch.object(bench, "check_pack") as check_pack,
            patch("subprocess.run", side_effect=InterruptedError) as run,
        ):
            with self.assertRaises(InterruptedError):
                bench.main()
            check_pack.assert_not_called()
            cmd = run.call_args.args[0]
            self.assertEqual(cmd[cmd.index("--vocabulario") + 1], "ERP,Trello")
            env = run.call_args.kwargs["env"]
            self.assertEqual(env["GPU10WH"], "0")
            self.assertEqual(env["ASR_PROVIDER"], "cpu")
            self.assertEqual(env["ASR_BATCH"], "1")
            self.assertEqual(env["LINTEL_EMBED_PROVIDER"], "cpu")
            self.assertNotIn("LEAD", env)

    def test_rejects_different_checkpoints(self):
        def simulate(cmd, **kwargs):
            Path(cmd[-1]).write_text(json.dumps({"beforePool": {"equal": False}}))

        with (
            patch.object(sys, "argv", ["bench.py", "cpu"]),
            patch.object(bench, "verify"),
            patch("subprocess.run", side_effect=simulate),
        ):
            with self.assertRaisesRegex(RuntimeError, "checkpoints differ"):
                bench.main()

    def test_rejects_impossible_first_result(self):
        def simulate(cmd, **kwargs):
            cold = {"totalMs": 20, "equal": True, "completedAtMs": 1015}
            Path(cmd[-1]).write_text(json.dumps({"beforePool": cold}))

        with (
            patch.object(sys, "argv", ["bench.py", "cpu"]),
            patch.object(bench, "verify"),
            patch("time.time_ns", side_effect=[1_000_000_000, 1_050_000_000]),
            patch("time.perf_counter", side_effect=[0, 0.01, 0.05]),
            patch("subprocess.run", side_effect=simulate),
        ):
            with self.assertRaisesRegex(RuntimeError, "Inconsistent cold clock"):
                bench.main()

    def test_control(self):
        def simulate(cmd, env, **kwargs):
            self.assertEqual(env["GPU10WH"], "0")
            self.assertEqual(env["ASR_PROVIDER"], "cpu")
            self.assertEqual(env["ASR_BATCH"], "1")
            self.assertNotIn("LEAD", env)
            self.assertNotIn("--vocabulario", cmd)
            report = {
                "beforePool": {"totalMs": 2, "equal": True, "completedAtMs": 1040},
                "totalMs": 1,
                "quality": {m: {"mic": {m: 0}} for m in ("wer", "der")},
            }
            Path(cmd[-1]).write_text(json.dumps(report))

        with (
            patch.object(sys, "argv", ["bench.py", "cpu"]),
            patch.object(bench, "verify"),
            patch("time.time_ns", side_effect=[1_000_000_000, 1_050_000_000]),
            patch("time.perf_counter", side_effect=[0, 0.01, 0.05]),
            patch("builtins.print") as output,
            patch("subprocess.run", side_effect=simulate) as run,
        ):
            bench.main()
            run.assert_called_once()
            result = json.loads(output.call_args.args[0])
            self.assertEqual(result["firstResultMs"], 40)
            self.assertEqual(result["verificationMs"], 10)
            self.assertEqual(result["coldMs"], 2)
