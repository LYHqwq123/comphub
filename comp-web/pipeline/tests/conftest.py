"""Allow pytest from the Android repo root; every test uses offline transports."""

from pathlib import Path
import socket
import sys

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))


@pytest.fixture(autouse=True)
def disable_network(monkeypatch):
    def blocked(*args, **kwargs):
        pytest.fail("Network access in an offline pipeline test")

    monkeypatch.setattr(socket, "getaddrinfo", blocked)
    monkeypatch.setattr(socket.socket, "connect", blocked)
    monkeypatch.setattr(socket.socket, "connect_ex", blocked)
