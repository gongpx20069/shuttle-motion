import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

from serve import Room


class PhoneRoomTest(unittest.TestCase):
    def test_inactive_players_do_not_hit_and_two_qr_codes_keep_players_distinct(self):
        room = Room("https://192.168.1.2:8443")
        result = room.request("open", {"key": room.host})
        p1, p2 = [parse_qs(urlsplit(url).fragment)["key"][0] for url in result["urls"]]
        host = {"key": room.host, "room": result["room"]}
        with patch("serve.monotonic", return_value=10) as clock:
            self.assertEqual(room.request("phone", {"key": p1, "shot": "杀球"})["player"], 1)
            self.assertEqual(room.request("poll", host), {"ready": [True, False], "events": []})
            self.assertEqual(room.request("phone", {"key": p2})["player"], 2)
            room.request("phone", {"key": p2, "shot": "高远"})
            self.assertEqual(room.request("poll", host)["events"], [{"player": 1, "shot": "高远", "direction": 0}])
            clock.return_value += 4
            self.assertEqual(room.request("poll", host)["ready"], [False, False])

    def test_reopening_rejects_old_tokens_and_an_old_close_cannot_end_the_new_room(self):
        room = Room("https://localhost:8443")
        old = room.request("open", {"key": room.host})
        key = parse_qs(urlsplit(old["urls"][0]).fragment)["key"][0]
        new = room.request("open", {"key": room.host})
        with self.assertRaises(PermissionError):
            room.request("phone", {"key": key})
        with self.assertRaises(PermissionError):
            room.request("close", {"key": room.host, "room": old["room"]})
        self.assertEqual(room.request("poll", {"key": room.host, "room": new["room"]})["ready"], [False, False])
