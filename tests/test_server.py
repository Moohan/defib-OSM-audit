"""Tests for the local server's query restrictions and privacy boundaries."""

from __future__ import annotations

import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest import mock

import server as app_server


def standard_query(include_legacy: bool = False) -> str:
    lines = [
        "[out:json][timeout:60];",
        "area(3600000000)->.searchArea;",
        "(",
        'nwr["emergency"="defibrillator"](area.searchArea);',
    ]
    if include_legacy:
        lines.extend([
            'nwr["emergency"="aed"](area.searchArea);',
            'nwr["medical"="aed"](area.searchArea);',
        ])
    lines.extend([");", "out center tags;"])
    return "\n".join(lines)


class OverpassQueryTests(unittest.TestCase):
    def test_accepts_the_current_tag_query(self) -> None:
        self.assertTrue(app_server.valid_overpass_query(standard_query()))

    def test_accepts_the_optional_legacy_tag_queries(self) -> None:
        self.assertTrue(app_server.valid_overpass_query(standard_query(include_legacy=True)))

    def test_rejects_arbitrary_or_expanded_queries(self) -> None:
        invalid_queries = [
            "",
            '[out:json]; nwr["emergency"="defibrillator"]; out;',
            standard_query().replace("timeout:60", "timeout:600"),
            standard_query().replace("3600000000", "not-an-area"),
            standard_query().replace(
                ");\nout center tags;",
                'nwr["amenity"="defibrillator"](area.searchArea);\n);\nout center tags;',
            ),
        ]
        for query in invalid_queries:
            with self.subTest(query=query):
                self.assertFalse(app_server.valid_overpass_query(query))


class SpatialHubKeyTests(unittest.TestCase):
    def test_reads_a_private_single_token_key(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            key_file = Path(directory) / "spatialhub_authkey.txt"
            key_file.write_text("private-test-key\n", encoding="utf-8")
            key_file.chmod(0o600)

            with mock.patch.object(app_server, "SPATIALHUB_AUTHKEY_FILE", key_file):
                self.assertEqual(app_server.read_spatialhub_authkey(), "private-test-key")

    def test_rejects_a_key_file_with_permissive_permissions(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            key_file = Path(directory) / "spatialhub_authkey.txt"
            key_file.write_text("private-test-key", encoding="utf-8")
            key_file.chmod(0o644)

            with mock.patch.object(app_server, "SPATIALHUB_AUTHKEY_FILE", key_file):
                self.assertEqual(app_server.read_spatialhub_authkey(), "")

    def test_rejects_missing_empty_multiline_and_oversized_keys(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            key_file = Path(directory) / "spatialhub_authkey.txt"

            with mock.patch.object(app_server, "SPATIALHUB_AUTHKEY_FILE", key_file):
                self.assertEqual(app_server.read_spatialhub_authkey(), "")

                for value in ("", "two words", "x" * 513):
                    with self.subTest(value_length=len(value)):
                        key_file.write_text(value, encoding="utf-8")
                        key_file.chmod(0o600)
                        self.assertEqual(app_server.read_spatialhub_authkey(), "")


class LocalServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), app_server.SurveyHandler)
        cls.httpd.daemon_threads = True
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()
        cls.base_url = f"http://127.0.0.1:{cls.httpd.server_port}"

    @classmethod
    def tearDownClass(cls) -> None:
        cls.httpd.shutdown()
        cls.httpd.server_close()
        cls.thread.join(timeout=2)

    def test_serves_the_application_entry_point(self) -> None:
        with urllib.request.urlopen(self.base_url + "/", timeout=5) as response:
            body = response.read().decode("utf-8")
            status = response.status

        self.assertEqual(status, 200)
        self.assertIn("Defib register", body)

    def test_serves_the_matching_module(self) -> None:
        with urllib.request.urlopen(self.base_url + "/matching.js", timeout=5) as response:
            body = response.read().decode("utf-8")
            status = response.status

        self.assertEqual(status, 200)
        self.assertIn("DefibMatching", body)

    def test_serves_the_survey_export_module(self) -> None:
        with urllib.request.urlopen(self.base_url + "/survey-export.js", timeout=5) as response:
            body = response.read().decode("utf-8")
            status = response.status

        self.assertEqual(status, 200)
        self.assertIn("DefibSurveyExport", body)

    def test_does_not_serve_server_or_private_project_files(self) -> None:
        private_paths = (
            "/server.py",
            "/README.md",
            "/spatialhub_authkey.txt",
            "/tests/test_server.py",
        )
        for path in private_paths:
            with self.subTest(path=path):
                with self.assertRaises(urllib.error.HTTPError) as error:
                    urllib.request.urlopen(self.base_url + path, timeout=5)
                self.assertEqual(error.exception.code, 404)

    def test_spatial_hub_status_never_returns_the_authkey(self) -> None:
        secret = "do-not-disclose-this-test-key"
        with mock.patch.object(app_server, "read_spatialhub_authkey", return_value=secret):
            with urllib.request.urlopen(
                self.base_url + "/api/spatialhub/status", timeout=5
            ) as response:
                body = response.read().decode("utf-8")

        payload = json.loads(body)
        self.assertTrue(payload["configured"])
        self.assertNotIn(secret, body)


if __name__ == "__main__":
    unittest.main()
