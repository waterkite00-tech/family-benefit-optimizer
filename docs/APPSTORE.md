# 앱스토어 출시 가이드 (Windows · Mac 없이)

구조: **계산·개인정보는 폰 안에서**(TypeScript 엔진 + Capacitor iOS 앱), **위젯·결제는 Swift**, **빌드는 GitHub Actions의 무료 macOS 러너**, **정책 데이터는 GitHub Pages**에서 배포.

```
backend (관리자 PC)                 GitHub                          iPhone
 정책 수집·검증 ──export_dataset──▶ site/data/dataset.json ─(GET)─▶ 앱(기기 내 계산·저장)
                                  Actions(macOS) ─ 빌드/업로드 ─▶ TestFlight / App Store
```

## 0. 비용
| 항목 | 비용 |
|---|---|
| GitHub 계정·Actions·Pages | 무료(공개 저장소 macOS 러너 무제한, 비공개는 월 무료 한도 내) |
| 개인 아이폰 테스트(AltStore + 무료 Apple ID) | 무료 — 7일마다 재서명, 위젯 확장은 무료 계정 제한으로 실패할 수 있음 |
| **Apple Developer Program** | **연 129,000원 — 앱스토어 출시에 필수, 대체 수단 없음** |
| Apple 수수료 | 소규모 사업자 프로그램 가입 시 15% |

## 1. 지금 바로(무료)
1. GitHub 가입 → 새 저장소 생성 → 이 폴더 전체 업로드(`.env`, `backend/.venv`, `node_modules` 는 `.gitignore` 로 제외됨)
2. Actions 탭 → `ios` 워크플로가 자동 실행 → **시뮬레이터 빌드 성공 여부 확인**
   - Swift 코드(위젯·결제·브리지)는 Windows 에서 컴파일하지 못했으므로 **첫 빌드에서 오류가 날 수 있음** → 로그를 붙여주시면 수정
3. 성공하면 Artifacts 의 `FamilyBenefit-unsigned.ipa` 를 내려받아 Windows 용 AltStore(AltServer)로 내 아이폰에 설치

## 2. 출시 전 반드시 할 일
### 2-1. 정책 데이터 검증 (가장 중요)
- 현재 지자체 정책은 **전부 가상(TEST_FICTIONAL)**, 국가 정책은 **샘플(확인 필요)** 입니다.
- 관리자 PC 에서 서버 모드로 실행 → API 키로 실제 수집 → 정책 화면에서 원문 확인 후 **‘원문 확인 완료’(VERIFIED)**
- 출시용 데이터: `python -m scripts.export_dataset ../frontend/public/data/dataset.json --release`
  (가상 정책 제외, **VERIFIED 정책만 계산에 포함**) — 워크플로 수동 실행 시 `release_data` 체크로도 가능
- 엔진 상수(기준중위소득, 육아휴직·단축급여 상한, 아동수당 연령 등)를 고시값으로 갱신:
  `backend/app/engine/constants.py`, `frontend/lib/engine/constants.ts`, `frontend/lib/engine/workplace.ts` 의 `SHORT`
  → 수정 후 `npx tsx tests/parity.ts …` 로 두 엔진 결과 일치 확인

### 2-2. 식별자·문구 교체
- 번들 ID `com.familybenefit.optimizer`, App Group `group.com.familybenefit.optimizer`, 상품 ID `com.familybenefit.optimizer.premium`
  → 본인 고유 값으로 바꾸려면 `capacitor.config.ts`, `ios/App/project.yml`, `Plugins/AppGroup.swift`, `FBOWidget/FBOWidget.swift`, `lib/native.ts` 를 함께 수정
- `app/privacy/page.tsx`, `site/index.html` 의 `[개발자/사업자명] [이메일] [시행일]` 채우기 → `site/privacy.html` 재생성

### 2-3. Apple 개발자 등록
- 개인 또는 조직(사업자). **임신·건강 정보를 다루는 앱은 심사 가이드라인 5.1.1(ix)에 따라 개인보다 조직 명의 제출을 요구받을 수 있음** → 사업자등록 + D-U-N-S 번호(무료, 발급 1~2주) 후 조직 등록 권장
- 국내 판매 수익: 사업자등록·부가세·종합소득세 신고 여부는 세무사 확인 권장

### 2-4. Apple Developer / App Store Connect 설정
1. Identifiers: App ID 2개(앱, `.widget`) + **App Group** 생성 후 두 App ID 에 연결
2. App Store Connect → 새 앱(번들 ID 선택), 카테고리 **라이프스타일**(또는 금융), 연령 등급 4+
3. 인앱 구입 → **비소모성** 상품, 위 상품 ID, 가격 설정(예: 9,900원), 심사용 스크린샷
4. **앱 개인정보 보호(영양 성분표)**: ‘데이터를 수집하지 않음’ — 앱이 실제로 외부 전송을 하지 않음(테스트로 확인됨)
5. 개인정보 처리방침 URL·지원 URL: `https://<계정>.github.io/<저장소>/privacy.html`, `…/support.html`
6. 저장소 Settings → Secrets: `DEVELOPMENT_TEAM`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8_BASE64`(App Store Connect API 키 .p8 을 base64)
   Variables: `DATASET_URL` = `https://<계정>.github.io/<저장소>/data/dataset.json` (저장소 생성 시 설정됨)
7. Actions → `ios` 수동 실행(upload ✔, release_data ✔) → TestFlight 에서 확인 → 심사 제출

### 2-5. 심사 대비 메모(App Review 노트에 기재)
- 정부 공식 앱이 아님을 첫 실행·지원 페이지에 명시, 정책마다 출처 링크 제공
- 계산은 기기 내 처리, 서버 전송 없음, 회원가입 없음, ‘모든 데이터 삭제’ 제공
- 인앱 구매: 무료 기능(체크리스트·산모 상태·위젯·현 거주지 혜택)만으로도 앱이 작동, 프리미엄은 지역 시나리오·휴직 대안
- ‘구매 복원’ 버튼 제공(설정·혜택 화면)
- 단순 웹 포장이 아닌 근거: 오프라인 동작, 홈 화면·잠금화면 위젯, 위젯에서 할 일 완료, StoreKit 결제
- 스크린샷: 6.9인치(1320×2868) 필수 — 시뮬레이터 또는 실기기에서 촬영

## 3. 무료/프리미엄 구분(현재 구현)
| 무료 | 프리미엄(비소모성 1회 구매) |
|---|---|
| 현 거주지 기준 혜택 계산, 일자별 체크리스트, 산모 상태·이력, 직장 제도 추천, 홈/잠금화면 위젯 | 후보 지역 전입 시기·유지 기간 전수 탐색, 지역별 전입 마감, 육아휴직 조합 대안 |

## 4. 확인되지 않은 부분(정직한 한계)
- Swift 파일(`ios/App/Plugins/*.swift`, `ios/App/FBOWidget/FBOWidget.swift`)과 `project.yml` 은 **macOS 에서 한 번도 컴파일되지 않음**
- StoreKit 결제·위젯 상호작용은 실기기 테스트 필요(샌드박스 계정)
- 웹 부분(기기 모드)은 Chrome 에서 E2E 테스트 완료: 외부 전송 0건
