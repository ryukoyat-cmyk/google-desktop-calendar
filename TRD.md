# Google Desktop Calendar — TRD

버전 1.0 | PRD.md F01~F12 대응 | 설계안(미실행)

## 1. 기술 및 아키텍처
Electron + React + TypeScript + FullCalendar, SQLite(예: better-sqlite3, Electron ABI 재빌드 필요), electron-builder(NSIS), Vitest/Playwright 및 Windows 수동 테스트. 버전은 구현 시 공식 문서 및 호환성 확인 후 lockfile 고정. FullCalendar 유료 기능은 사용하지 않는 것을 기본으로 한다.

```text
Renderer (React / FullCalendar)
  ↕ typed IPC via preload
Electron Main
  ├─ OAuth / Calendar API / Tasks API
  ├─ Sync engine / SQLite / secure token storage
  ├─ Notifications / tray / auto-launch
  └─ Windows desktop adapter (native helper)
```

Renderer는 DB, 토큰, 네트워크 자격 증명에 직접 접근하지 않는다. main에서 IPC 입력 스키마 검증. native helper는 최소 권한으로 동작하며 관리자 권한을 요구하지 않는다.

## 2. 바탕화면 POC (F03,F10,F12)
- 투명 BrowserWindow, 프레임 제거, taskbar 제외, 편집/잠금 모드 분리. 전체 창 click-through와 아이콘 접근성을 실제로 검증.
- Windows native adapter 후보: HWND와 Explorer의 Progman/WorkerW 계층을 이용한 배치. WorkerW 접근은 공식 지원이 보장되지 않는 구현 의존 방식이며 OS 업데이트에 취약하다. SetParent의 DPI/스타일 제약 검토. Electron 창 핸들 및 프로세스 간 DPI 호환 검증.
- POC에서 배경·아이콘·달력·일반 창의 Z-order, Win+D, Explorer 재시작, 화면 잠금, DPI 100/125/150%, 모니터 연결 해제, 마우스 및 키보드 입력을 확인한다.
- 실패 시 안전한 일반 위젯 모드로 복귀하고 상태 안내. 핵심 인수 기준 미달이면 사용자 승인 전 다음 단계의 완성 판정 금지.
- 모니터 식별자 및 상대 좌표 저장, display-added/removed/metrics-changed 대응, 화면 밖 위치 clamp. 모니터 ID 변경 시 기본 모니터로 이동.

## 3. OAuth 및 보안
Google Cloud 프로젝트에서 Calendar API, Tasks API 활성화, Desktop OAuth client 등록. 시스템 브라우저 + loopback redirect + PKCE(S256) + state 검증. 임베디드 로그인 금지. 필요한 범위: calendar.calendarlist.readonly, calendar.events, tasks (정확한 전체 URI 및 권한은 공식 문서 확인). 읽기 전용 캘린더 권한 준수. 테스트 사용자/게시 상태 및 Workspace 관리자 제한 확인. 테스트 상태에서 refresh token 만료 가능성 처리.
- refresh token은 Electron safeStorage의 Windows DPAPI 보호 또는 OS 자격 증명 저장소. access token 메모리 우선. Desktop OAuth client 정보는 기밀 서버 비밀로 간주하지 않으며 사용자 토큰과 구분.
- contextIsolation=true, sandbox=true, nodeIntegration=false, CSP, navigation/window-open 제한, 외부 URL allowlist. 원격 HTML 로딩 금지. IPC sender 검증, 입력 검증, SQL parameter binding.
- 로컬 DB는 기본적으로 OS 사용자 권한 보호이며 DB 자체 암호화는 별도 검토. 로그 개인정보 마스킹. 연결 해제 시 토큰 폐기 및 캐시 삭제 옵션. 미전송 변경은 확인 후 제거.

## 4. API 설계
| 기능 | Google API 메서드 |
|---|---|
| 캘린더 목록 | calendarList.list |
| 일정 동기화 | events.list (pagination, syncToken) |
| 일정 CRUD | events.insert/get/patch/delete |
| 반복 일정 | events.instances, instance 또는 master patch |
| 할 일 목록 | tasklists.list |
| 할 일 | tasks.list/insert/patch/delete |

Google Calendar API v3 및 Tasks API v1. Calendar 이벤트 날짜/시간은 date 또는 dateTime/timeZone 원형 보존. 종일 종료일은 exclusive. Tasks due는 날짜 의미로 취급하며 시간 입력을 지원하지 않는다. Tasks API의 반복/할당 작업 등 제한은 실제 응답 및 공식 문서로 확인하고 미지원 필드 보존.

## 5. 동기화 및 오프라인 (F01,F02,F06,F07)
- 최초 캘린더별 전체 동기화(페이지 모두 처리), 이후 동일한 허용 파라미터 조합과 nextSyncToken으로 증분 조회. 월 화면은 로컬에서 필터. syncToken과 timeMin/timeMax 등 비호환 파라미터 혼용 금지. HTTP 410이면 원격 캐시 재구축하되 outbox 보존.
- Tasks는 목록별 페이지 조회 및 주기적 전체 대조(삭제/완료/숨김 처리 포함). Calendar와 Tasks의 동기화 방식을 혼용하지 않는다.
- 기본 온라인 polling 60초, Tasks 120초(설계 기본값), 시작/복귀/수동 갱신 시 즉시 조회. 지수 백오프+jitter, Retry-After 준수, 동시 동기화 방지. 401 갱신 후 재시도, 403 권한/쿼터 구분, 429/5xx 재시도.
- 로컬 수정과 outbox 기록은 하나의 DB 트랜잭션. 순서 보장, 재시작 복구, pending/synced/conflict/error 상태. 원격 ID와 로컬 ID 매핑. Calendar 생성은 API 규칙에 맞는 클라이언트 생성 ID를 사용해 재시도 중복 방지. Tasks 생성은 서버 ID 반환 유실 시 자동 무한 재시도 금지, 사용자 확인 및 대조.
- Calendar 수정은 ETag 조건부 요청 지원 검증 후 적용; 충돌 시 서버/로컬 비교. Tasks는 지원되는 조건부 요청 여부 검증, 미지원 시 수정 전 최신 조회 및 비교(원자적 충돌 방지 보장 불가). 삭제 충돌도 사용자 선택. 지원하지 않는 원격 필드는 patch로 보존.
- 반복 일정은 원본 RRULE/예외 보존. 이번 일정은 instance, 전체는 master 변경. 미래 일정만 변경은 초기 제외. 로컬 반복 표시에는 검증된 recurrence 라이브러리 사용, 예외 및 DST 테스트.

## 6. SQLite 모델
| 테이블 | 주요 필드 |
|---|---|
| calendars | id PK, name, color, access_role, selected, sync_token |
| events | local_id PK, calendar_id FK, remote_id, etag, start/end, all_day, timezone, raw_json, status |
| tasklists | id PK, title, selected |
| tasks | local_id PK, list_id FK, remote_id, etag, due_date, completed, raw_json, status |
| outbox | op_id PK, entity_type, local_id, operation, payload, base_version, attempts, next_retry, status |
| settings | key PK, value_json |
| holidays | date, name, source, fetched_at, composite PK |
| notification_log | occurrence_key PK, fired_at |

원격 ID는 캘린더/목록 범위 내 unique. 인덱스: 이벤트 날짜, 작업 기한, outbox 상태/재시도. WAL 및 foreign_keys 활성화, 스키마 migration 트랜잭션, 업데이트 전 백업 및 복원 검증. 토큰은 SQLite에 저장하지 않는다.

## 7. 한국 음력·공휴일 (F08,F09)
한국 음력/윤달은 한국천문연구원 등 검증 가능한 기준 데이터와 대조한 로컬 라이브러리 또는 데이터셋 사용. 지원 연도 명시, 범위 밖 추정 금지. 공휴일은 공공데이터포털 특일 정보 등 공식 데이터 후보를 검토하고 이용 조건·인증·갱신 가능성 확인. API 키가 필요한 경우 사용자 제공 키 또는 적법한 사전 데이터 배포 방식 검토. 임시공휴일 및 대체공휴일은 갱신 가능하도록 분리 저장. 외부 서비스 장애 시 마지막 갱신일 표시.

## 8. Windows 통합 (F04,F05,F11)
Electron Tray 및 single-instance lock, app.setLoginItemSettings 또는 설치 방식에 맞는 시작 등록. 설정 해제/제거 시 등록 정리. Windows 알림은 설치된 앱의 AppUserModelID 및 바로가기 설정 검증. 일정 occurrence별 알림 dedup, 절전 복귀 시 재계산, 종료 중 알림 보장하지 않음. 기본 알림 10분 전(사용자 변경 가능), Google 자체 알림과 중복 가능 안내.

## 9. 테스트 및 배포
- 단위: 날짜/시간대/DST/종일/윤달, recurrence, outbox, 충돌, 백오프, IPC validation.
- 통합: mock API 401/403/410/429/5xx, 페이지 처리, 오프라인 재시작, 중복 생성, DB migration.
- E2E: PRD F01~F12, 실제 테스트 Google 계정에서 웹/앱 양방향 확인. Windows 11 실제 장비에서 Win+D, Explorer 재시작, DPI/다중 모니터, 알림, 설치/제거 확인.
- 패키지: NSIS x64 우선, ARM64는 별도 검증 후 지원. 코드 서명 여부 명시, 미서명 SmartScreen 경고 가능. 자동 업데이트는 초기 범위 외. 빌드 산출물 해시 및 테스트 결과 기록.

## 10. 구현 전 확인할 공식 문서
- https://developers.google.com/workspace/calendar/api/guides/sync
- https://developers.google.com/workspace/calendar/api/v3/reference
- https://developers.google.com/workspace/tasks/reference/rest
- https://developers.google.com/identity/protocols/oauth2/native-app
- https://www.electronjs.org/docs/latest/tutorial/security
- https://www.electronjs.org/docs/latest/api/safe-storage
- https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setparent
- https://www.data.go.kr/

위 링크는 구현 시 검증할 공식 문서 위치이며 이 설계 단계에서 최신 내용이나 실제 API 동작을 실시간 검증하지 않았다.

## v0.4.0 구현 변경
- src/oauth-config.cjs에서 공개 소스에 없는 Desktop OAuth JSON을 읽는다. 실제 Production 게시 상태는 Google Cloud에서 별도 설정해야 하며 앱은 이를 자체 인증할 수 없다.
- src/sync.cjs에서 페이지 조회, 원격 데이터 스냅샷 및 쓰기 검증을 분리한다. 60초 polling과 수동 조회를 유지한다. 증분 syncToken 방식은 후속 과제로 남긴다.
- src/fonts는 잠금 파일로 고정된 Fontsource 패키지에서 생성하며 SIL OFL 라이선스를 포함한다.
- Electron 포터블 배포, SQLite 암호화 BLOB, 기존 Windows 자가진단 유지. 모든 플랫폼 통합 검증은 실제 실행 후 기록한다.


## v0.4.1 변경 우선사항
- 바탕화면 전용 모드. Explorer 계층에 연결 성공한 경우에만 표시하고 실패 시 숨김 유지. 일반 위젯 및 최상위 창 모드 제거.
- OAuth 앱 등록은 개발자 최초 1회. 일반 사용자에게 API 설정을 요청하지 않으며 로그인 지원 배포본에서 Google 계정 버튼을 제공한다. 로그아웃 시 계정 토큰은 폐기하되 앱 등록 정보는 암호화 저장한다.
