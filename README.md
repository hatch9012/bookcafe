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
