"""Centralized sanitized logging configuration for AVENOR backend operational events."""

from __future__ import annotations

import logging

AVENOR_LOGGER_NAME = "avenor"
AVENOR_HANDLER_NAME = "avenor_console"
AVENOR_LOG_FORMAT = "%(asctime)s %(levelname)s [%(name)s] %(message)s"


def _root_has_external_stream_handler() -> bool:
    """Return True when root logging already has a non-pytest console StreamHandler."""
    root = logging.getLogger()
    return any(
        isinstance(handler, logging.StreamHandler)
        and handler.get_name() != AVENOR_HANDLER_NAME
        and not type(handler).__module__.startswith("_pytest")
        for handler in root.handlers
    )


def configure_avenor_logging(level: int = logging.INFO) -> logging.Logger:
    """Configure the 'avenor' logger hierarchy for sanitized INFO operational events.

    Keeps propagation enabled so pytest log capture and external root handlers continue to
    receive records, while ensuring Uvicorn runs emit INFO diagnostics even though Uvicorn's
    default LOGGING_CONFIG does not attach a handler to the root logger.
    """
    avenor_logger = logging.getLogger(AVENOR_LOGGER_NAME)
    avenor_logger.setLevel(level)
    avenor_logger.propagate = True

    has_avenor_handler = any(
        handler.get_name() == AVENOR_HANDLER_NAME for handler in avenor_logger.handlers
    )
    if not has_avenor_handler and not _root_has_external_stream_handler():
        handler = logging.StreamHandler()
        handler.set_name(AVENOR_HANDLER_NAME)
        handler.setLevel(level)
        handler.setFormatter(logging.Formatter(AVENOR_LOG_FORMAT))
        avenor_logger.addHandler(handler)

    return avenor_logger
