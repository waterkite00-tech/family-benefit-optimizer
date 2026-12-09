from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # 로컬 확인용 기본값은 SQLite. Docker Compose 에서는 PostgreSQL URL 이 주입된다.
    database_url: str = "sqlite:///./fbo.db"

    # 공공데이터포털(data.go.kr) 일반 인증키(Decoding 키 권장)
    data_go_kr_service_key: str = ""
    # 법제처 국가법령정보 공동활용 OC(사용자 ID)
    law_go_kr_oc: str = ""
    # 선택: Claude 기반 정책 원문 분석
    anthropic_api_key: str = ""
    claude_model: str = "claude-opus-5-5"

    scheduler_enabled: bool = True
    collect_cron_hour: int = 3
    timezone: str = "Asia/Seoul"

    http_user_agent: str = "FamilyBenefitOptimizer/1.0 (public policy research; respects robots.txt)"
    request_interval_sec: float = 1.0
    http_timeout_sec: float = 30.0

    cors_origins: str = "http://localhost:3000"
    seed_on_startup: bool = True

    @property
    def has_data_go_kr(self) -> bool:
        return bool(self.data_go_kr_service_key.strip())

    @property
    def has_law_go_kr(self) -> bool:
        return bool(self.law_go_kr_oc.strip())

    @property
    def has_claude(self) -> bool:
        return bool(self.anthropic_api_key.strip())


settings = Settings()
