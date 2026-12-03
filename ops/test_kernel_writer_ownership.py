"""Linux UAPI decoding and strict container+UID ownership policy. No host IO."""
import socket
import struct
from types import SimpleNamespace
import unittest
from unittest.mock import patch
import serrian_prebuilt_update as updater


def record(family=2, uid=1000, group=321):
    data = bytearray(72)
    data[0], data[1] = family, 1
    struct.pack_into("!HH", data, 4, 40001, 5432)
    if family == 2:
        data[8:12] = socket.inet_pton(socket.AF_INET, "127.0.0.1")
        data[24:28] = socket.inet_pton(socket.AF_INET, "127.0.0.1")
    else:
        data[8:24] = socket.inet_pton(socket.AF_INET6, "::ffff:127.0.0.1")
        data[24:40] = socket.inet_pton(socket.AF_INET6, "::ffff:127.0.0.1")
    struct.pack_into("=I", data, 64, uid)
    return bytes(data) + struct.pack("=HHQ", 12, 21, group)


class KernelOwnershipTests(unittest.TestCase):
    def test_actual_wire_layout_ipv4_and_mapped_ipv6_are_equivalent(self):
        expected = {"local": ("127.0.0.1", 40001), "remote": ("127.0.0.1", 5432), "uid": 1000, "cgroup": 321}
        self.assertEqual(updater.socket_record(record()), expected)
        self.assertEqual(updater.socket_record(record(10)), expected)

    def test_missing_ambiguous_truncated_and_malformed_kernel_identity_refuse(self):
        data = record()
        invalid = [data[:71], data[:72], data + data[72:], data[:72] + struct.pack("=HH", 3, 21), record(group=0), data[:-1], bytes([99]) + data[1:]]
        for value in invalid:
            with self.subTest(length=len(value)), self.assertRaises(updater.Stopped):
                updater.socket_record(value)
        closing = bytearray(data)
        closing[1] = 6
        self.assertIsNone(updater.socket_record(closing))

    def test_only_exact_website_cgroup_uid_and_database_endpoint_can_be_allowed(self):
        host = {"container": {"Id": "a" * 64, "State": {"Running": True}}, "report": {"database": {"host": "127.0.0.1", "port": 5432}}}
        observed = {"Id": "a" * 64, "Image": "sha256:" + "b" * 64}
        own = updater.socket_record(record())
        rows = [own, {**own, "uid": 0, "local": ("127.0.0.1", 40002)}, {**own, "cgroup": 999, "local": ("127.0.0.1", 40003)}, {**own, "remote": ("127.0.0.2", 5432), "local": ("127.0.0.1", 40004)}, {**own, "remote": ("127.0.0.1", 5433), "local": ("127.0.0.1", 40005)}]
        op = SimpleNamespace(inspect=lambda _: observed)
        with patch.object(updater, "website_cgroup", return_value=(321, 1000, 222)), patch.object(updater, "kernel_sockets", return_value=rows):
            self.assertEqual(updater.website_socket_clients(op, host), {("127.0.0.1", 40001)})
        with patch.object(updater, "website_cgroup", side_effect=[(321, 1000, 222), (999, 1000, 333)]), patch.object(updater, "kernel_sockets", return_value=rows), self.assertRaises(updater.Stopped):
            updater.website_socket_clients(op, host)

    def test_unavailable_observation_never_uses_a_name_uid_only_or_privileged_fallback(self):
        host = {"container": {"Id": "a" * 64, "State": {"Running": True}}, "report": {"database": {"host": "127.0.0.1", "port": 5432}}}
        op = SimpleNamespace(inspect=lambda _: {"Id": "a" * 64})
        with patch.object(updater, "website_cgroup", side_effect=PermissionError("private host path")), patch.object(updater, "proc_socket_clients") as fallback:
            with self.assertRaises(updater.Stopped) as caught:
                updater.website_socket_clients(op, host)
            self.assertNotIn("private host path", str(caught.exception))
            fallback.assert_not_called()


if __name__ == "__main__":
    unittest.main()
