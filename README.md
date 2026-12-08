# SafeCue (오롯이닿다)

> [서울여자대학교 × 카카오 테크포임팩트 캡스톤디자인 x 오롯플래닛] SafeCue 프로젝트 Frontend

공연장의 **한국어 음성 안내**를 AI로 감지해, 청각장애인·외국인 관객에게 **픽토그램 · 쉬운 글 · 다국어 자막 · 진동 · 화면 점멸**로 전달하는 실시간 자막 공지 시스템입니다.

<br>

## 1. 문제 정의

### 해결하려는 문제
공연장의 주요 안내(인터미션, 공연 운영 변경, 비상 상황 등)는 대부분 **한국어 음성(육성·방송)** 으로만 전달됩니다. 이 때문에 음성 안내에 접근하기 어려운 관객은 정보를 제대로 받지 못합니다.

### 핵심 타겟
공연장의 한국어 음성 안내에 접근하기 어려운 관객
1. **청각장애인** (농·난청인)
2. **한국어 이해가 어려운 외국인 관객**

### 페인포인트
- 음성 공지를 놓친 관객은 불안한 상태로 **주변 사람의 행동을 눈치껏 따라 해야** 합니다.
- 안내자(스태프), 오퍼레이터, 관객 사이의 정보 전달이 끊겨 있어, 돌발 상황이나 재난이 생기면 **관객 안전이 위험해질 수 있습니다.**

### 솔루션 방향
완벽한 받아쓰기(STT 정확도)를 목표로 하지 않습니다.
대신 **부정확한 음성 데이터에서도 상황을 알아채고, 관객이 바로 알아볼 수 있는 시각·촉각 알림을 내보내는 데** 집중합니다.

<br>

## 2. 핵심 기능

> 💡 **기술 구현 기조**: 소음과 잔향이 많은 현장 오디오를 일반 마이크로 받더라도, 시스템이 상황을 알아채고 관객에게 **가장 확실한 형태의 알림**을 보내는 데 집중합니다.

| # | 기능 | 설명 |
|---|------|------|
| ① | **일반 마이크 수음 · 상황 인지** | 현장 소리를 그대로 받습니다. LLM이 발화의 **핵심 키워드와 상황 의도**를 빠르게 뽑아 오퍼레이터에게 공지를 추천합니다. |
| ② | **진동 · 화면 점멸 알림** | 관객이 화면을 보고 있지 않아도 알 수 있도록, 비상 공지에서는 **기기 진동과 화면 점멸**이 함께 동작합니다. |
| ③ | **표준 픽토그램** | 화재·정전·대피, 촬영 금지·취식 금지 같은 상황에 맞는 픽토그램을 텍스트보다 먼저 화면에 크게 보여줍니다. |
| ④ | **쉬운 글 · 다국어 요약 자막** | 스태프가 길게 안내해도, 관객 화면에는 **행동 지침 중심의 짧은 문장**으로 바꿔 보여줍니다. (한국어 쉬운 글 · English · 中文 · 日本語) |
| ⑤ | **지난 공지 목록** | 놓친 공지는 관객이 직접 목록을 열어 다시 확인할 수 있습니다. |
| ⑥ | **공지 정정 · 종료** | 잘못 보낸 공지를 고치거나, 상황이 끝나면 공지를 종료해 관객 화면에서 내립니다. |
| ⑦ | **행동 유도 위젯 (타이머 · 약도)** | 인터미션은 **카운트다운 타이머**, 화재 대피는 **비상구 픽토그램과 대피로 약도**로 관객이 해야 할 행동을 안내합니다. |

<br>

## 3. 서비스 구성

```
 ┌──────────────┐    마이크 오디오 (PCM16)     ┌──────────────┐
 │ operator-web │ ──────── WebSocket ────────▶ │              │
 │  (오퍼레이터)  │ ◀── STT 로그 · AI 추천 ───── │   Backend    │
 │              │ ─── 공지 송출 / 정정 / 종료 ─▶ │  (STT + LLM) │
 └──────────────┘          REST API           │              │
                                              └──────┬───────┘
                                                     │ SSE
                                                     ▼
                                              ┌──────────────┐
                                              │ audience-web │
                                              │   (관객 기기)  │
                                              └──────────────┘
```

1. **operator-web**이 공연장 마이크 소리를 받아 서버로 실시간 전송합니다.
2. 서버는 STT와 LLM으로 상황을 감지해 **공지 추천**을 오퍼레이터에게 보냅니다.
3. 오퍼레이터가 추천을 확인·수정한 뒤 **송출**합니다. 템플릿이나 직접 작성으로도 보낼 수 있습니다.
4. **audience-web**은 SSE로 공지를 받아 전체 화면 팝업, 진동, 점멸로 관객에게 알립니다.

> 오퍼레이터가 최종 확인한 뒤 송출하므로, AI가 잘못 판단해도 관객에게 잘못된 공지가 바로 나가지 않습니다.

<br>

## 4. 화면별 기능

### 🎛️ operator-web (오퍼레이터 대시보드)
- **실시간 수음**: 마이크 선택, 입력 레벨 표시, 수음 시작·중지
- **실시간 STT 로그**: 받아쓴 문장 목록과 공지로 감지된 문장 강조
- **AI 공지 추천**: 감지 배너(비상 시 알림음), 추천 카드 최대 3개, 멘트 속 시간(예: “15분”) 자동 반영
- **수동 공지 작성**: 템플릿 목록·검색·추가·수정·삭제, 직접 작성, AI 쉬운 글 변환 및 번역
- **송출 미리보기**: 관객 화면에 보일 모습을 송출 전에 확인
- **현재 공지 관리**: 송출 중인 공지 정정·종료, 수신 기기 수 확인
- **연결 상태 관리**: 서버·마이크 연결 끊김 배너, 자동 재연결

### 📱 audience-web (관객 화면)
- **강제 공지 팝업**: 닫기 버튼 없이, 오퍼레이터가 종료해야만 내려갑니다.
- **비상 알림**: 화재·정전 공지는 10초 동안 진동(1초 진동 / 0.5초 쉼)과 화면 점멸
- **위젯**: 인터미션 남은 시간, 공연 지연 시작까지 남은 시간, 일시 중단 경과 시간
- **대피로 약도**: 화재 공지에서 픽토그램과 약도를 2초마다 번갈아 표시
- **관람 예절 순환**: 여러 화면을 5초마다 넘기며 각 화면에 맞는 픽토그램 표시
- **언어 선택**: 한국어 · English · 中文 · 日本語 (선택한 언어 유지)
- **지난 공지 목록**, **정정된 공지 표시**, **재연결 시 현재 공지 자동 동기화**
- 가로 전체 화면, PWA 매니페스트 지원

<br>

## 5. 기술 스택

| 구분 | 사용 기술 |
|------|-----------|
| Framework | React, Vite |
| Routing / State | React Router, Zustand (operator) |
| Styling | CSS Modules |
| 실시간 통신 | WebSocket (operator), Server-Sent Events (audience) |
| 오디오 | Web Audio API, AudioWorklet (16kHz mono PCM16) |
| 디바이스 API | Vibration API, Fullscreen API, Screen Orientation API |
| Lint | ESLint |

<br>

## 6. 프로젝트 구조

```
kakao_safecue/
├── operator-web/                 # 오퍼레이터 대시보드
│   ├── public/pcm-worklet.js     # 마이크 오디오 → PCM16 변환
│   └── src/
│       ├── api/                  # REST 요청 (공지·템플릿·AI·헬스체크)
│       ├── components/           # 화면 컴포넌트 (liveCapture, noticePanel, manualNotice …)
│       ├── hooks/                # useMicrophone, useOperatorSocket, useTemplates …
│       ├── pages/Dashboard.jsx   # 메인 대시보드
│       └── utils/                # 공지·픽토그램·시간 유틸
│
└── audience-web/                 # 관객 화면
    ├── public/manifest.webmanifest
    └── src/
        ├── api/                  # REST 요청 (현재 공지·지난 공지)
        ├── components/           # language, notice, noticeButton, noticeOverlay
        ├── hooks/                # useNoticeStream (SSE), useNow
        └── utils/                # 공지·픽토그램·시간 유틸
```

<br>

## 7. 시작하기

### 요구 사항
- Node.js 20 이상 (Vite 8 기준)

### 설치 및 실행

```bash
# 오퍼레이터 화면 (기본 http://localhost:5173)
cd operator-web
npm install
npm run dev

# 관객 화면 (http://localhost:5174, 같은 네트워크의 휴대폰에서도 접속 가능)
cd audience-web
npm install
npm run dev
```

### 환경 변수

최상위 폴더(kakao_safecue)에 `.env` 파일을 만들고 백엔드 주소를 넣습니다.

```env
VITE_API_BASE_URL=https://your-api-server.example
```

- REST: `${VITE_API_BASE_URL}/api/...`
- WebSocket (operator): `${VITE_API_BASE_URL}/api/ws/operator` (`http`→`ws`, `https`→`wss` 자동 변환)
- SSE (audience): `${VITE_API_BASE_URL}/api/stream/notices`

> ⚠️ 오퍼레이터 화면의 마이크는 **localhost 또는 https** 에서만 사용할 수 있습니다.

### 목업 모드 (백엔드 없이 개발)

`VITE_API_BASE_URL`이 비어 있으면 목업 모드로 동작합니다. 개발 서버에서 브라우저 콘솔로 상황을 재현할 수 있습니다.

**operator-web**
```js
window.__mock.detect('FIRE')   // STT 문장 + AI 추천 발생 (FIRE, POWER_OUT, INTERMISSION, PAUSE, DELAY, ETIQUETTE)
window.__mock.say('안내 문장')  // STT 로그 추가
window.__mock.audience(132)    // 수신 기기 수 표시
window.__mock.aiFail()         // AI 추천 실패
window.__mock.serverDown(true) // 서버 연결 끊김
```

**audience-web**
```js
window.__mock.show('FIRE')                       // 공지 송출
window.__mock.correct({ text_easy: '정정 문구' })   // 공지 정정
window.__mock.end()                              // 공지 종료
```

### 빌드

```bash
npm run build    # dist/ 생성
npm run preview  # 빌드 결과 미리보기
npm run lint
```

<br>

## 8. 사용하는 API

| Method | Endpoint | 설명 | 사용처 |
|--------|----------|------|--------|
| `WS` | `/api/ws/operator` | 오디오 전송, STT 로그·AI 추천·수신 기기 수 수신 | operator |
| `GET` | `/api/stream/notices` | 공지 실시간 구독 (SSE: `notice_update`, `heartbeat`) | audience |
| `GET` | `/api/notices/active` | 현재 송출 중인 공지 | 공통 |
| `GET` | `/api/notices/past` | 지난 공지 목록 | audience |
| `POST` | `/api/notices` | 공지 송출 | operator |
| `PATCH` | `/api/notices/{id}` | 공지 정정 | operator |
| `POST` | `/api/notices/{id}/end` | 공지 종료 | operator |
| `GET/POST/PATCH/DELETE` | `/api/templates` | 공지 템플릿 관리 | operator |
| `GET` | `/api/intents`, `/api/pictograms` | 상황 유형·픽토그램 목록 | operator |
| `POST` | `/api/ai/easy-text` | 쉬운 글 변환 | operator |
| `POST` | `/api/ai/translate` | 다국어 번역 (en, zh, ja) | operator |
| `GET` | `/api/health` | 서버 상태 확인 | operator |

### 상황 유형 (intent)

| 코드 | 의미 | 비상 알림 | 위젯 |
|------|------|:---:|------|
| `FIRE` | 화재 | ✅ | 대피로 약도 |
| `POWER_OUT` | 정전 | ✅ | - |
| `INTERMISSION` | 인터미션 | | 남은 시간 타이머 |
| `DELAY` | 공연 지연 | | 시작까지 남은 시간 |
| `PAUSE` | 일시 중단 | | 경과 시간 |
| `ETIQUETTE` | 관람 예절 | | 화면 순환 |
| `INFO` | 일반 안내 | | - |

> `trigger_haptic`이 켜진 공지도 비상 알림(진동·점멸)으로 처리됩니다.
