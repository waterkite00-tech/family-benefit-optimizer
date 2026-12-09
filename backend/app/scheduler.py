import logging

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger

from .config import settings
from .db import SessionLocal

log = logging.getLogger("fbo.scheduler")
_scheduler: BackgroundScheduler | None = None


def _job() -> None:
    from .collectors.runner import collect_all

    db = SessionLocal()
    try:
        for run in collect_all(db):
            log.info("collect %s → %s (%s)", run.source, run.status, run.message or "")
    finally:
        db.close()


def start() -> BackgroundScheduler | None:
    global _scheduler
    if not settings.scheduler_enabled or _scheduler:
        return _scheduler
    _scheduler = BackgroundScheduler(timezone=settings.timezone)
    _scheduler.add_job(_job, CronTrigger(hour=settings.collect_cron_hour, minute=0, timezone=settings.timezone), id="daily_collect", replace_existing=True)
    _scheduler.start()
    return _scheduler


def stop() -> None:
    global _scheduler
    if _scheduler:
        _scheduler.shutdown(wait=False)
        _scheduler = None
