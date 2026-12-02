import hashlib
import unittest
from unittest.mock import MagicMock, patch
import ssl
import urllib.error
from ci_ubuntu_postgres_dependency import authenticate_index, download


class UbuntuDependencyTests(unittest.TestCase):
    def source(self, changed=""):
        packages = ("Package: liburing2\nArchitecture: amd64\nVersion: 2.5-1build1\nFilename: pool/main/libu/liburing/liburing2_2.5-1build1_amd64.deb\nSize: 42\nSHA256: " + "a" * 64 + "\n" + changed).encode()
        release = "Origin: Ubuntu\nCodename: noble\nSHA256:\n " + hashlib.sha256(packages).hexdigest() + " " + str(len(packages)) + " main/binary-amd64/Packages\n"
        return release, packages

    def test_authenticated_index_selects_only_the_bounded_native_dependency(self):
        release, packages = self.source()
        release += "SHA512:\n " + "c" * 128 + " 42 main/binary-amd64/Packages\n"
        self.assertEqual(authenticate_index(release, packages)["Version"], "2.5-1build1")

    def test_tampered_index_bytes_fail_the_signed_release_hash(self):
        release, packages = self.source()
        with self.assertRaisesRegex(RuntimeError, "UBUNTU_INDEX_HASH"):
            authenticate_index(release, packages.replace(b"Size: 42", b"Size: 43"))

    def test_wrong_distribution_or_index_path_is_not_accepted(self):
        release, packages = self.source()
        for wrong in [release.replace("noble", "jammy"), release.replace("main/binary-amd64/Packages", "universe/binary-amd64/Packages")]:
            with self.assertRaises(RuntimeError):
                authenticate_index(wrong, packages)

    def test_repeated_package_fields_cannot_escape_the_verified_download_path(self):
        release, packages = self.source("Filename: ../../untrusted.deb\n")
        with self.assertRaisesRegex(RuntimeError, "UBUNTU_DEPENDENCY_BOUNDS"):
            authenticate_index(release, packages)

    def test_transient_transport_retry_keeps_the_exact_source_and_read_bound(self):
        url = "https://example.invalid/InRelease"
        response = MagicMock(url=url, status=200)
        response.__enter__.return_value = response
        response.read.return_value = b"signed metadata"
        with patch("ci_ubuntu_postgres_dependency.urllib.request.urlopen", side_effect=[urllib.error.URLError("network unreachable"), response]) as opened, patch("ci_ubuntu_postgres_dependency.time.sleep") as slept:
            self.assertEqual(download(url, 100), b"signed metadata")
            self.assertEqual([call.args[0] for call in opened.call_args_list], [url, url])
            response.read.assert_called_once_with(101)
            slept.assert_called_once_with(1)

    def test_transport_retries_are_bounded_and_never_treat_failure_as_downloaded_data(self):
        with patch("ci_ubuntu_postgres_dependency.urllib.request.urlopen", side_effect=urllib.error.URLError("offline")) as opened, patch("ci_ubuntu_postgres_dependency.time.sleep") as slept:
            with self.assertRaises(urllib.error.URLError):
                download("https://example.invalid/InRelease", 100)
            self.assertEqual(opened.call_count, 3)
            self.assertEqual([call.args[0] for call in slept.call_args_list], [1, 2])

    def test_identity_size_and_tls_failures_do_not_retry_or_change_trust(self):
        url = "https://example.invalid/InRelease"
        for observed_url, data, message in [("https://other.invalid/InRelease", b"ok", "IDENTITY"), (url, b"too long", "BOUNDS")]:
            response = MagicMock(url=observed_url, status=200)
            response.__enter__.return_value = response
            response.read.return_value = data
            with patch("ci_ubuntu_postgres_dependency.urllib.request.urlopen", return_value=response) as opened, patch("ci_ubuntu_postgres_dependency.time.sleep") as slept:
                with self.assertRaisesRegex(RuntimeError, message):
                    download(url, 2)
                opened.assert_called_once()
                slept.assert_not_called()
        with patch("ci_ubuntu_postgres_dependency.urllib.request.urlopen", side_effect=urllib.error.URLError(ssl.SSLCertVerificationError("untrusted"))) as opened, patch("ci_ubuntu_postgres_dependency.time.sleep") as slept:
            with self.assertRaises(urllib.error.URLError):
                download(url, 100)
            opened.assert_called_once()
            slept.assert_not_called()


if __name__ == "__main__":
    unittest.main()
