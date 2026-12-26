"""Offline tests for the local server's safety and request handling."""
from __future__ import annotations

import json
import tempfile
import threading
import time
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import server


class FakeResponse:
    def __init__(self, body: bytes):
        self.body = body

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_value, traceback):
        return False

    def read(self):
        return self.body


class SpatialHubAuthKeyTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp_dir.cleanup)
        self.key_file = Path(self.temp_dir.name) / "spatialhub_authkey.txt"
        self.path_patch = patch.object(server, "SPATIALHUB_AUTHKEY_FILE", self.key_file)
        self.path_patch.start()
        self.addCleanup(self.path_patch.stop)

    def write_key(self, value: str, mode: int = 0o600):
        self.key_file.write_text(value, encoding="utf-8")
        self.key_file.chmod(mode)

    def test_missing_key_is_not_configured(self):
        self.assertEqual(server.read_spatialhub_authkey(), "")

    def test_secure_key_is_read(self):
        self.write_key("test-account-key")
        self.assertEqual(server.read_spatialhub_authkey(), "test-account-key")

    def test_group_or_world_readable_key_is_rejected(self):
        self.write_key("test-account-key", 0o644)
        self.assertEqual(server.read_spatialhub_authkey(), "")

    def test_blank_or_whitespace_key_is_rejected(self):
        for value in ("", "   ", "line one\nline two"):
            with self.subTest(value=value):
                self.write_key(value)
                self.assertEqual(server.read_spatialhub_authkey(), "")

    def test_oversized_key_is_rejected(self):
        self.write_key("x" * 513)
        self.assertEqual(server.read_spatialhub_authkey(), "")


class OverpassQueryValidationTests(unittest.TestCase):
    STANDARD_QUERY = (
        "[out:json][timeout:60];\n"
        "area(3600151164)->.searchArea;\n"
        "(\n"
        '  nwr["emergency"="defibrillator"](area.searchArea);\n'
        ");\n"
        "out center tags;"
    )

    LEGACY_QUERY = (
        "[out:json][timeout:60];\n"
        "area(3600151164)->.searchArea;\n"
        "(\n"
        '  nwr["emergency"="defibrillator"](area.searchArea);\n'
        '  nwr["emergency"="aed"](area.searchArea);\n'
        '  nwr["medical"="aed"](area.searchArea);\n'
        ");\n"
        "out center tags;"
    )

    def test_accepts_standard_application_query(self):
        self.assertTrue(server.valid_overpass_query(self.STANDARD_QUERY))

    def test_accepts_optional_legacy_tags(self):
        self.assertTrue(server.valid_overpass_query(self.LEGACY_QUERY))

    def test_rejects_other_tags_or_extra_statements(self):
        query = self.STANDARD_QUERY.replace(
            'nwr["emergency"="defibrillator"]',
            'nwr["amenity"="anything"]; nwr["emergency"="defibrillator"]',
        )
        self.assertFalse(server.valid_overpass_query(query))

    def test_rejects_unexpected_timeout(self):
        self.assertFalse(server.valid_overpass_query(self.STANDARD_QUERY.replace("timeout:60", "timeout:120")))

    def test_rejects_empty_or_non_query_input(self):
        for query in ("", "hello", "[out:json]; node(1); out;"):
            with self.subTest(query=query):
                self.assertFalse(server.valid_overpass_query(query))


class UpstreamCacheTests(unittest.TestCase):
    def setUp(self):
        with server._cache_lock:
            server._cache.clear()
            server._last_request["nominatim"] = time.monotonic() - 10

    def tearDown(self):
        with server._cache_lock:
            server._cache.clear()

    def test_successful_response_is_cached(self):
        response = FakeResponse(b'{"result":"ok"}')
        with patch.object(server, "urlopen", return_value=response) as open_url:
            first, first_was_cached = server.cached_upstream(
                "nominatim", "test-area", 3600, "https://example.invalid/search"
            )
            second, second_was_cached = server.cached_upstream(
                "nominatim", "test-area", 3600, "https://example.invalid/search"
            )

        self.assertEqual(first, b'{"result":"ok"}')
        self.assertEqual(second, first)
        self.assertFalse(first_was_cached)
        self.assertTrue(second_was_cached)
        open_url.assert_called_once()


class LocalHttpEndpointTests(unittest.TestCase):
    def setUp(self):
        self.authkey_patch = patch.object(server, "read_spatialhub_authkey", return_value="do-not-disclose-this-key")
        self.authkey_patch.start()
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.SurveyHandler)
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()
        host, port = self.httpd.server_address
        self.base_url = f"http://{host}:{port}"

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        self.thread.join(timeout=2)
        self.authkey_patch.stop()

    def test_status_reports_configuration_without_disclosing_key(self):
        with urlopen(f"{self.base_url}/api/spatialhub/status", timeout=3) as response:
            body = response.read().decode("utf-8")
            payload = json.loads(body)

        self.assertTrue(payload["configured"])
        self.assertNotIn("do-not-disclose-this-key", body)

    def test_server_does_not_serve_its_python_source(self):
        with self.assertRaises(HTTPError) as error:
            urlopen(f"{self.base_url}/server.py", timeout=3)
        self.assertEqual(error.exception.code, 404)

    def test_invalid_overpass_query_is_rejected_before_proxying(self):
        request = Request(
            f"{self.base_url}/api/overpass",
            data=b"data=not-a-valid-query",
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            method="POST",
        )
        with self.assertRaises(HTTPError) as error:
            urlopen(request, timeout=3)
        self.assertEqual(error.exception.code, 400)


if __name__ == "__main__":
    unittest.main()
