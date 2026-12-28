"""Pluggable Indian broker adapter interfaces (BYO-key extension points).

DalalTerminal runs at zero cost using public/free data feeds by default.
To plug in live WebSocket ticks for personal use, implement ``BrokerFeedAdapter``
with your own credentials in ``.env`` (never commit real API keys to Git).
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import AsyncIterator


@dataclass(frozen=True)
class Tick:
    symbol: str
    ltp: float
    volume: int
    timestamp_iso: str


class BrokerFeedAdapter(ABC):
    """Abstract interface for optional Indian retail broker feeds."""

    provider_name: str

    @abstractmethod
    async def connect(self, api_key: str, api_secret: str) -> None:
        """Authenticate using user-supplied broker credentials."""

    @abstractmethod
    async def stream_ticks(self, symbols: list[str]) -> AsyncIterator[Tick]:
        """Yield normalized real-time ticks."""
        raise NotImplementedError


SUPPORTED_BROKER_STUBS: list[dict[str, str]] = [
    {"id": "shoonya", "name": "Shoonya (Finvasia)", "pricing_tier": "Free API & WebSocket", "status": "stub"},
    {"id": "angelone", "name": "Angel One SmartAPI", "pricing_tier": "Free API & WebSocket", "status": "stub"},
    {"id": "upstox", "name": "Upstox Developer API", "pricing_tier": "Free orders; tiered data", "status": "stub"},
    {"id": "dhan", "name": "DhanHQ API", "pricing_tier": "Free orders; paid data tier", "status": "stub"},
    {"id": "zerodha", "name": "Zerodha Kite Connect", "pricing_tier": "Personal free orders; paid data tier", "status": "stub"},
]
