import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
README = (ROOT / "README.md").read_text(encoding="utf-8")


class ReadmeTests(unittest.TestCase):
    def test_title_and_scope(self):
        self.assertIn("Lab 06", README)
        self.assertIn("FET Bias", README)
        self.assertIn("Q-Point", README)

    def test_mentions_all_cases_and_devices(self):
        for case in ["EE01","EE02","EE03","EE04","EE05","EE06","EE07","EE08","EE09"]:
            self.assertIn(case, README)
        for term in ["JFET", "d-MOSFET", "e-MOSFET", "Shockley", "Square-law", "Drain-to-Gate Feedback"]:
            self.assertIn(term, README)

    def test_has_run_and_repo_info(self):
        self.assertIn("python web/server.py", README)
        self.assertIn("B6610555_Lab6", README)
        self.assertIn("http://127.0.0.1:8000", README)

    def test_mentions_warning_and_graphs(self):
        for term in ["Cutoff", "Saturation", "Transfer", "Load Line", "V_GS", "V_DS"]:
            self.assertIn(term, README)


if __name__ == "__main__":
    unittest.main()
