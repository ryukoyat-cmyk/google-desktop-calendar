# AGENTS.md — Google Desktop Calendar

## 1. 목표와 우선순위
PRD.md의 F01~F12를 Windows 11 설치형 앱으로 구현한다. TRD.md는 기술 기준이다. 충돌 시 사용자 확정 요구사항 > PRD > TRD > 본 지침 순으로 해석하고 충돌을 기록한다. 요구사항을 임의 삭제하거나 PWA로 대체하지 않는다.

## 2. 작업 방식
- 먼저 저장소, PRD, TRD, 기존 코드 및 환경을 확인한다. 기존 사용자 변경을 덮어쓰지 않는다.
- 각 단계 시작 전 계획, 완료 후 변경 파일/테스트/미해결 문제를 기록한다. 실행하지 않은 테스트를 통과로 표시하지 않는다.
- 라이브러리 설치 전 공식 문서, 라이선스, Electron/Windows 호환성 확인. lockfile 커밋. 실제 비밀값을 요구하거나 저장소에 넣지 않는다.
- Google Cloud 콘솔 설정, OAuth 동의, 실제 계정 로그인, 서명 인증서 등 사용자 조치가 필요하면 정확한 절차를 안내하고 대기한다. 승인 없이 유료 리소스 생성 금지.

## 3. 권장 구조
```text
src/main/             # app lifecycle, IPC, tray, auth
src/main/sync/        # Calendar/Tasks adapters, outbox
src/main/storage/     # SQLite, migrations, repositories
src/main/windows/     # desktop adapter, display, notifications
src/preload/          # typed bridge
src/renderer/         # React UI, calendar, settings
src/shared/           # schemas, types, date utilities
native/               # Windows helper and build scripts
resources/            # licensed assets
tests/               # unit, integration, e2e
docs/                # POC, ADR, acceptance results
```

## 4. 구현 순서 및 게이트
| 단계 | 구현 | 완료 조건 |
|---|---|---|
| P0 | Win32/Electron 바탕화면 POC | F12 및 DPI/모니터/입력 테스트 증빙, 실패 시 대안 승인 요청 |
| P1 | 앱 기반, 월간 UI, 설정, tray | mock 데이터로 월 이동·편집·잠금·위치 복원 |
| P2 | OAuth, 복수 캘린더, 일정 CRUD/drag | 실제 테스트 계정 양방향 확인, 읽기 전용 차단 |
| P3 | SQLite, 증분 동기화, outbox | 오프라인 재시작·충돌·중복 방지 테스트 |
| P4 | Tasks, 음력, 공휴일 | F07~F09 및 공식 데이터 대조 |
| P5 | 자동 실행, 모니터, 알림, 통합 | F03~F05/F10/F11 실제 Windows 테스트 |
| P6 | 패키징, 회귀 테스트, 문서 | F01~F12 결과표, 설치/제거 검증, EXE 산출 |

P0가 실제 Windows에서 검증되지 않으면 이를 명시하고 바탕화면 통합 완료를 주장하지 않는다. Linux/macOS 개발 환경에서는 mock 및 플랫폼 독립 테스트만 가능하다.

## 5. 코딩 규칙
TypeScript strict, 명확한 타입, 작은 모듈, 비동기 I/O, 사용자 메시지 한국어. 날짜 처리는 공통 모듈 사용, 종일 종료일 exclusive 및 Tasks 날짜 의미 보존. IPC는 명시적 allowlist와 스키마 검증. UI는 DesktopCal 스타일, Wanted Sans 라이선스 확인, 투명도와 가독성 분리. 읽기 전용 캘린더 및 미지원 API 기능은 UI에서 제한.

## 6. 보안 및 데이터 보호
TRD 보안 정책 준수. renderer에 토큰 노출 금지, OS 보안 저장소 사용, 임베디드 OAuth 금지. .env.example에는 placeholder만 사용. 토큰/일정/개인정보 로그 금지. DB migration 및 outbox 보존. 실제 사용자 일정 삭제/수정 테스트 금지: 전용 테스트 계정 및 캘린더 사용. 외부 전송/텔레메트리 기본 금지.

## 7. 검증 명령 계약
package.json에 다음 스크립트를 구현하고 문서화한다(현재 존재한다고 가정하지 않는다).
```bash
npm ci
npm run lint
npm run typecheck
npm run test
npm run test:integration
npm run test:e2e
npm run build
npm run package:win
```
Windows native helper 및 SQLite ABI 빌드 전제 조건은 README에 명시. 실제 Windows 테스트는 docs/acceptance.md에 OS 빌드, 모니터/DPI, 테스트 조건, 결과, 재현 방법 기록.

## 8. 완료 정의
- PRD F01~F12 각각 구현 위치, 테스트, 결과 연결.
- 보안/데이터 손실 관련 치명적 결함 없음. 실패·미실행 테스트와 제한 사항 명시.
- README에 설치, Google Cloud 설정, 실행, 계정 연결 해제, 문제 해결 안내.
- EXE 경로, 버전, SHA-256, 서명 상태 기록. 자동 업데이트 및 복수 계정 등 범위 외 기능은 임의 추가하지 않는다.
- 사용자 요구사항 변경 시 PRD/TRD/AGENTS를 함께 수정하고 변경 이유 기록.

## v0.4.0 적용 우선사항
- Noto Sans KR Variable을 UI 기본 글꼴로 유지한다. npm run fonts로 로컬 생성.
- production OAuth는 배포 담당자 설정이다. 실제 클라이언트 설정·토큰과 데이터베이스는 공개 Git에 커밋하지 않는다.
- 두 서비스의 조회 성공과 쓰기 대기열 상태를 구분해서 보고한다. 실계정 인증 없이 모의 테스트로 검증한 경우 명확히 표시한다.


## v0.4.1 변경 우선사항
- 바탕화면 전용 모드. Explorer 계층에 연결 성공한 경우에만 표시하고 실패 시 숨김 유지. 일반 위젯 및 최상위 창 모드 제거.
- OAuth 앱 등록은 개발자 최초 1회. 일반 사용자에게 API 설정을 요청하지 않으며 로그인 지원 배포본에서 Google 계정 버튼을 제공한다. 로그아웃 시 계정 토큰은 폐기하되 앱 등록 정보는 암호화 저장한다.
