# 마음의 서재 · AI 북카페

React, TypeScript, Vite 기반 모바일 웹 체험판 v0.3.0. 기획 원본과 기능별 구현 범위는 [docs](docs/README.md)에 정리했다.

## 실행과 배포

Node 22.12 이상에서 `npm ci`, `npm run dev` 순으로 실행한다. 개발 주소는 Vite가 출력하는 호스트의 `/bookcafe/site/`다. `npm run build`는 타입 검사 후 site/와 루트 index.html을 생성한다. 소스와 정적 빌드를 함께 커밋하면 GitHub Pages가 main 루트에서 제공한다. 공유 URL은 해시 라우트를 사용한다. [테스트 서비스](https://hatch9012.github.io/bookcafe/)

## 구성

- client/src/domain은 기능·카페·원화 ID, 대화 정책·버전, 모의 세션·서재·체험 계정과 이벤트를 관리한다.
- client/src/features는 카페 선택, 입장, 대화, 원고 편집, 책장과 독서를 연결한다. 합성 Test Lab은 개발 서버의 #lab에서만 열린다.
- client/public/catalog는 전달받은 원화의 비율을 보존해 내보낸 모바일 WebP다. 기존 Phase 1 분리 레이어 렌더러와 디자인 원본은 scene/과 design/에 있다.
- 이전 #read/0, #read/1과 기기에 저장한 메모·모션 설정을 이어 쓴다.
- 체험 프로필은 기기별 식별자와 탭별 입장 상태를 쓴다. 대화는 탭 메모리, 초안과 책 및 방명록은 로컬 저장소에 남는다. 실제 개인정보나 이용자 사연을 입력하는 운영 환경으로 사용할 수 없다.

## 검수

`npx playwright install chromium webkit` 후 `npm run build`, `npm run test:mobile`로 빌드 결과를 검사한다. CAFE_URL로 공개 주소를 지정하면 같은 회귀 검사를 배포본에서 실행한다. 화면 캡처는 test-results/에 생성된다. localStorage를 조작하는 테스트는 전용 브라우저 컨텍스트에서 합성 데이터만 사용한다. 개별 도메인 검사는 공개 주소와 관계없이 로컬 소스를 검증한다.

[대화 엔진의 항목별 구현 현황 및 다중 턴 검수](docs/qa/v0.2.1/dialogue-audit.md)

[실모델 검수실·비용 정책·운영원가 산정](docs/qa/v0.3.0/README.md)

## Windows 개발 서버의 키 등록

`npm run key:register`로 마스킹된 로컬 등록창을 연다. 저장하면 새 서버 프로세스에서 키 인식과 유료 경로 비활성을 확인한다. 재확인은 `npm run key:verify`로 수행한다. `npm run dev`는 현재 Windows 사용자의 DPAPI로 보호한 레지스트리 값(HKCU의 Software/BookCafe/bookcafe-dev)을 읽어 개발 서버 프로세스에 전달한다. 등록창은 키의 발급 상태나 계정 잔액을 조회하지 않는다. 운영체제 전체 환경 변수를 수정할 필요가 없다.

서버가 SQLite에서 UTC 월 1달러, 초기 누적 5달러, 단계 최대 0.50달러 및 운영자가 승인한 더 낮은 금액을 함께 검사한다. 모델별 3 RPM은 모든 검수자·단계를 통틀어 직전 60초의 예약 기록으로 제한한다. 키를 다른 도구에서 사용한 금액은 북카페 장부가 알 수 없으므로 계정 측 한도도 유지한다. 서버 재시작과 키 등록은 유료 실행 승인과 별개다.
