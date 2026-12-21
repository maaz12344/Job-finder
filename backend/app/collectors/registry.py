from app.collectors.aggregators import (
    AdzunaConnector,
    ArbeitnowConnector,
    HimalayasConnector,
    RemotiveConnector,
)
from app.collectors.ashby import AshbyConnector
from app.collectors.base import JobSourceConnector
from app.collectors.career_page import CareerPageConnector
from app.collectors.greenhouse import GreenhouseConnector
from app.collectors.lever import LeverConnector

CONNECTOR_MAP: dict[str, type[JobSourceConnector]] = {
    "greenhouse": GreenhouseConnector,
    "lever": LeverConnector,
    "ashby": AshbyConnector,
    "career_page": CareerPageConnector,
    "remotive": RemotiveConnector,
    "arbeitnow": ArbeitnowConnector,
    "himalayas": HimalayasConnector,
    "adzuna": AdzunaConnector,
}


def get_connector(provider: str) -> JobSourceConnector:
    cls = CONNECTOR_MAP.get(provider.lower())
    if not cls:
        raise ValueError(f"Unsupported ATS/feed provider: {provider}")
    return cls()
