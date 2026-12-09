"""선택 기능: Claude API 로 조례·공고 원문에서 지원 요건을 구조화 추출.

- ANTHROPIC_API_KEY 가 있을 때만 동작한다. 없으면 정규식 추출만 사용.
- 원문에 근거가 없는 항목은 null 로 반환하도록 지시하고, 결과에는 항상 근거 인용문을 포함한다.
- 결과는 '검토 필요' 상태로만 저장되며 사람이 확인해야 최적화에 반영된다.
"""

import json

from ..config import settings

SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "properties": {
        "anchor": {"type": ["string", "null"], "enum": ["birth", "pregnancy", "application", None]},
        "min_months_before_anchor": {"type": ["integer", "null"]},
        "who": {"type": ["string", "null"], "enum": ["mother", "either", "both", None]},
        "real_residence_required": {"type": ["boolean", "null"]},
        "post_fulfillment_allowed": {"type": ["boolean", "null"]},
        "post_fulfillment_deadline_months": {"type": ["integer", "null"]},
        "application_deadline_months": {"type": ["integer", "null"]},
        "stop_on_move": {"type": ["boolean", "null"]},
        "clawback_if_moved_within_months": {"type": ["integer", "null"]},
        "child_born_from": {"type": ["string", "null"]},
        "amount_by_order": {
            "type": ["object", "null"],
            "additionalProperties": False,
            "properties": {"1": {"type": ["integer", "null"]}, "2": {"type": ["integer", "null"]}, "3+": {"type": ["integer", "null"]}},
            "required": ["1", "2", "3+"],
        },
        "installments": {
            "type": ["array", "null"],
            "items": {"type": "object", "additionalProperties": False,
                      "properties": {"offset_months": {"type": "integer"}, "amount": {"type": "integer"}},
                      "required": ["offset_months", "amount"]},
        },
        "evidence": {"type": "array", "items": {"type": "object", "additionalProperties": False,
                                                 "properties": {"field": {"type": "string"}, "quote": {"type": "string"}},
                                                 "required": ["field", "quote"]}},
    },
    "required": ["anchor", "min_months_before_anchor", "who", "real_residence_required", "post_fulfillment_allowed",
                 "post_fulfillment_deadline_months", "application_deadline_months", "stop_on_move",
                 "clawback_if_moved_within_months", "child_born_from", "amount_by_order", "installments", "evidence"],
}

SYSTEM = (
    "당신은 대한민국 지방자치단체 조례·시행규칙·공고문에서 출산·양육 지원금의 지급 요건을 추출하는 분석가입니다. "
    "원문에 명시된 내용만 추출하고, 명시되지 않았거나 해석이 필요한 항목은 반드시 null 로 두십시오. 추정하지 마십시오. "
    "기간은 개월 단위 정수로 환산하고(1년=12개월), 금액은 원 단위 정수로 쓰십시오. "
    "값을 채운 항목마다 evidence 에 원문 문장을 그대로 인용하십시오."
)


def claude_extract(text: str, title: str = "") -> dict | None:
    if not settings.has_claude:
        return None
    import anthropic

    client = anthropic.Anthropic(api_key=settings.anthropic_api_key)
    try:
        resp = client.beta.messages.create(
            model=settings.claude_model,
            max_tokens=16000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            output_config={"effort": "medium", "format": {"type": "json_schema", "schema": SCHEMA}},
            system=SYSTEM,
            messages=[{"role": "user", "content": f"문서 제목: {title}\n\n원문:\n{text[:150_000]}"}],
        )
    except anthropic.RateLimitError:
        return {"error": "Claude API 요청 한도 초과"}
    except anthropic.APIStatusError as e:
        return {"error": f"Claude API 오류 {e.status_code}"}
    except anthropic.APIConnectionError:
        return {"error": "Claude API 연결 실패"}
    if resp.stop_reason == "refusal":
        return {"error": "모델이 요청을 처리하지 않음(refusal)"}
    body = "".join(b.text for b in resp.content if getattr(b, "type", "") == "text")
    try:
        data = json.loads(body)
    except json.JSONDecodeError:
        return {"error": "구조화 응답 파싱 실패"}
    data["method"] = f"claude:{resp.model}"
    return data
