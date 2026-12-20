# Google Desktop Calendar

Windows 11 바탕화면에서 Google Calendar와 Google Tasks를 관리하기 위한 DesktopCal 스타일의 개인용 캘린더입니다. Google 공식 제품이 아닙니다.

> v0.3.1 시험판 기준 안내입니다. Windows 실기기 및 실제 Google 계정 연동은 아직 검증되지 않았습니다.

## 주요 기능

- 월간 달력, 복수 캘린더, 일정 등록·수정·삭제 및 드래그 이동
- Google Tasks, 음력, 대한민국 공휴일 표시 (일부 제약 및 검증 필요)
- 투명도, 위치, 크기 조절, 자동 실행, 시스템 트레이, 다중 모니터
- 오프라인 캐시 및 변경 대기열, 일정 알림
- 실험적 Windows 바탕화면 고정 및 일반 위젯 모드

## 실행 방법

Windows x64용 포터블 배포본 전체를 새 폴더에 압축 해제합니다. `Check-Windows.cmd`로 자가진단을 수행한 후 `GoogleDesktopCalendar.exe`를 실행합니다. 실행 파일은 개발자 서명이 없으며 Windows 보호 설정을 우회하지 마세요. 배포본은 저장소 소스와 별도로 제공됩니다.

## Google 계정 연결

1. [Google Cloud Console](https://console.cloud.google.com/)에서 프로젝트를 생성합니다.
2. Calendar API와 Tasks API를 활성화합니다.
3. OAuth 동의 화면 및 테스트 사용자를 설정하고 데스크톱 앱 유형의 OAuth 클라이언트를 생성합니다.
4. 앱 설정에서 클라이언트 ID와 클라이언트 보안 비밀번호를 입력하고 시스템 브라우저에서 인증합니다. 인증정보를 GitHub에 커밋하지 마세요.

## 소스 빌드

Windows x64 및 Node.js 24 기준입니다. 소스 등록 후 다음 명령을 실행합니다.

```sh
npm ci --ignore-scripts
npm audit
npm test
node node_modules/electron/install.js
npm start
npm run package:win
```

빌드 결과: `dist/GoogleDesktopCalendar`.

## 기술 스택

Electron 45.8.2, JavaScript, HTML/CSS, SQLite, Google OAuth 2.0 및 Calendar/Tasks API, PowerShell/Win32. 별도 서버는 필요하지 않습니다.

## 보안 및 개인정보

Electron safeStorage로 인증정보와 로컬 상태를 보호하고, 계정 검증 및 변경 대기열을 적용합니다. 일정 제목 가리기, 잠금 시 숨김, 알림 내용 최소화를 지원합니다. 동일 Windows 사용자 권한의 악성 프로그램이나 모든 화면 공유 도구로부터 보호되는 것은 아닙니다. 구버전 평문 데이터는 자동 이전하지 않습니다. 계정 연결 해제 전 미전송 일정을 확인하세요.

## 개발 현황

v0.3.1은 한국어·영어 리소스만 포함하는 Electron 경량판입니다. 기존 배포본 기준 자동화 테스트 17개 통과, Windows x64 파일 형식 및 압축 무결성 확인이 보고되었습니다. Windows 실제 실행, 바탕화면 고정 안정성, Google 동기화, 음력·공휴일 정확성, 코드 서명은 추가 검증이 필요합니다. Tauri 전환은 아직 이루어지지 않았습니다.

## 개발 문서

소스 등록 시 PRD.md, TRD.md, AGENTS.md를 함께 관리합니다. 이 문서들은 목표 설계이며 현재 구현 범위와 다를 수 있습니다.

## 라이선스

별도 라이선스는 아직 지정되지 않았습니다. 공개 저장소라는 사실만으로 재배포 또는 수정 권한이 부여되는 것은 아닙니다.
