"""Guards for the generated inventories.

The inventories are the evidence base for docs/design/critique.md, so the tests
assert the properties that documents rely on: the scripts run, their output is
deterministic, and the structural anchors the documents cite are present.
Counts are deliberately not asserted here — they change with upstream code and
the documents point at the generated artefacts instead.
"""

import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPTS = (
    ROOT / "scripts" / "distro-contract-inventory.py",
    ROOT / "scripts" / "distro-plugin-inventory.py",
)


def run(script: Path) -> subprocess.CompletedProcess:
    return subprocess.run(
        [sys.executable, str(script)],
        capture_output=True,
        text=True,
        cwd=ROOT,
        timeout=300,
    )


class InventoryTests(unittest.TestCase):
    def test_scripts_exit_zero(self) -> None:
        for script in SCRIPTS:
            with self.subTest(script=script.name):
                result = run(script)
                self.assertEqual(result.returncode, 0, result.stderr)

    def test_output_is_deterministic(self) -> None:
        for script in SCRIPTS:
            with self.subTest(script=script.name):
                first = run(script).stdout
                second = run(script).stdout
                self.assertEqual(first, second)

    def test_contract_inventory_anchors(self) -> None:
        out = run(SCRIPTS[0]).stdout
        self.assertIn("## 客户端槽位", out)
        self.assertIn("conversation.input.dock", out)
        self.assertIn("## 宿主服务", out)
        self.assertIn("## 事件", out)

    def test_package_inventory_anchors(self) -> None:
        out = run(SCRIPTS[1]).stdout
        self.assertIn("## 分组概览", out)
        self.assertIn("| acp |", out)
        self.assertIn("| client |", out)
        self.assertIn("| experimental |", out)


if __name__ == "__main__":
    unittest.main()
