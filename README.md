# Google Desktop Calendar · v0.4.1

Windows 11 x64용 개인 데스크톱 캘린더 시험판입니다. Google 공식 제품은 아닙니다.

## 기능

- Google Calendar 복수 캘린더의 일정 조회, 등록, 수정, 이동, 삭제
- Google Tasks 조회, 등록, 수정, 완료·미완료, 삭제 및 기한 없는 작업
- Google 계정 최초 로그인, 자동 토큰 갱신, 로그아웃, 계정 변경
- Calendar와 Tasks 개별 동기화 성공 여부 및 대기 변경 표시
- 월간 달력, 음력, 공휴일, 다중 모니터, 알림, 자동 실행, 트레이
- Noto Sans KR Variable, 배경 불투명도 10~100%, 바탕화면 전용 모드 (Explorer 연결 실패 시 숨김)

## 개발자 최초 설정 (한 번)

**일반 사용자는 이 절차를 하지 않습니다.** 로그인 지원 배포본을 설치하고 Google 계정으로 로그인 버튼을 누르면 됩니다.

Google Cloud 프로젝트의 Google Calendar API와 Google Tasks API를 활성화합니다.
Google Auth Platform에서 앱을 구성하고 Desktop app 유형의 OAuth 클라이언트를 만들며 Audience의 게시 상태를 Production으로 전환합니다. 개인 사용 목적에 맞는 검증 정책과 미검증 앱 경고를 확인하세요. Production은 7일 테스트 제한을 없애지만 영구 인증을 보장하지 않습니다.
다운로드한 Desktop OAuth JSON을 **로컬에서만** `src/oauth.local.json`으로 저장합니다. 기존 v0.3 계정에 암호화 저장된 설정도 재사용할 수 있습니다. 새 공개 소스에는 실제 클라이언트 정보가 없습니다.
로컬에서만 배포 폴더에 포함되는 파일입니다. public CI는 실제 자격증명 없이 자가진단만 실행합니다. 공개 배포 아티팩트에 이 파일을 올리지 마세요.

## 빌드 및 실행

Windows x64, Node.js 24 기준.

```sh
npm ci --ignore-scripts
npm audit
npm test
node node_modules/electron/install.js
npm run package:win
```

빌드 결과 `dist/GoogleDesktopCalendar` 전체를 새 폴더에서 실행합니다. 먼저 `Check-Windows.cmd`로 암호화, SQLite, UI, 트레이, 모니터를 진단하세요. 그 후 `GoogleDesktopCalendar.exe` 실행.
개발자가 OAuth 설정을 구성한 빌드에서는 사용자가 **Google 계정으로 로그인** 버튼을 누르고 브라우저에서 Calendar/Tasks 권한에 동의하면 됩니다. 별도 사용자 API 입력 화면은 없습니다. 공개 CI 아티팩트는 등록 정보가 없는 검증용 빌드이며 로그인 버튼이 비활성화됩니다. 기존에 등록 정보를 가진 PC에서는 이를 암호화 저장소에서 재사용하며, 로그아웃해도 앱 등록 정보는 남습니다.
권한 또는 네트워크 오류는 서비스별로 표시됩니다. 자동 조회 60초 및 수동 동기화를 지원합니다. 로그아웃은 원격 권한 폐기를 요청하고 로컬 캐시와 대기 변경을 확인 후 삭제합니다. 원격 일정을 삭제하지 않습니다. 권한 폐기 실패 시 https://myaccount.google.com/connections 에서 확인하세요.

## 보안·제약

- PKCE, state, 루프백 시스템 브라우저 OAuth, 암호화된 SQLite 상태 저장 및 계정 경계 유지.
- 연결 중단 시 변경 대기열 유지. 실제 Google 저장본 ETag 대조 후 변경. Tasks의 조건부 갱신 원자성은 실제 API 검증이 필요합니다.
- 기존 v0.3 저장소 사용. v0.2 평문 파일은 자동 이전하지 않습니다. 미전송 작업과 이전 버전 파일은 먼저 확인하세요.
- Calendar 조회 범위는 전년도부터 다음 해까지이며 전체 페이지 조회 방식입니다. Tasks 기한 시각 및 반복 설정은 지원하지 않습니다. 시간 지정 일정 생성, 반복 일정 전체 편집, DST 특수 상황, 공식 음력·공휴일 검증은 후속 과제입니다.
- 제목 가리기 및 잠금 시 숨김 유지. 동일 로그인 세션의 악성 프로그램, 모든 화면 공유 도구에 대한 보호를 보장하지 않습니다.
- 기존 Electron 45.8.2 구조 및 한국어·영어 리소스 유지. 글꼴은 잠금 파일에 고정된 Fontsource 패키지에서 생성합니다. OFL 라이선스 포함. Tauri 전환, 서명, 실제 Windows 및 Google OAuth/동기화 인수 테스트 미완료.
- 개발 명세 PRD.md, TRD.md, AGENTS.md는 목표와 현재 변경사항을 함께 기록합니다.

## 테스트

`npm test` — 가상 API 및 오프라인 데이터 모의 회귀 테스트. 실제 Google 계정 또는 Windows 실기기 테스트가 아닙니다.
실행 결과는 TEST.txt를 참조하세요. GitHub Actions의 Windows 자가진단 워크플로는 main 브랜치 Push 또는 수동 실행으로 작동합니다.

## 라이선스

별도 프로젝트 라이선스 미지정. Noto Sans KR은 해당 글꼴의 SIL Open Font License를 따릅니다.


## v0.4.1 바탕화면 전용 창

- 시작과 표시 요청에서 창을 숨긴 채 Windows Explorer의 바탕화면 계층에 연결합니다. Win32 자식 창 스타일, 비최상위 상태, 부모 핸들 및 배치를 확인한 후 비활성 표시를 허용합니다.
- Windows 11의 Progman 하위 아이콘 창 구조와 기존 WorkerW 구조를 고려합니다. Explorer 내부 동작에 의존하므로 OS 빌드별 실제 검증이 필요합니다. 실패하면 달력을 숨기며 일반 위젯 모드로 전환하지 않습니다. 트레이에서 다시 연결할 수 있습니다.
- 모니터 변경 시 숨긴 상태에서 위치를 다시 연결하고, 사용자 숨김 요청 이후 늦게 도착한 연결 결과는 무시합니다.
- Windows CI는 합성 네이티브 창으로 부모/자식 스타일 및 비최상위 불변식을 시험합니다. Explorer 실제 바탕화면 계층, Win+D, 탐색기 재시작, 실제 창 가림은 개인 PC에서 추가 인수 시험이 필요합니다.
