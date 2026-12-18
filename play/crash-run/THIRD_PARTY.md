# 현재 도입한 라이브러리

| 라이브러리 | 버전 | 용도 | 라이선스·고지 |
| --- | --- | --- | --- |
| [Three.js](https://github.com/mrdoob/three.js) | 0.187.0 | WebGL 3D 렌더링, RoundedBoxGeometry | MIT, Copyright © 2010-2026 three.js authors. 전문: `node_modules/three/LICENSE` |
| [Playwright](https://github.com/microsoft/playwright) | 1.65.0 | 개발용 브라우저 실행 검사만 | Apache-2.0, 전문: `node_modules/playwright/LICENSE`, `node_modules/playwright-core/LICENSE`와 고지 |

`package-lock.json`에 정확한 버전·의존성 무결성 값을 고정했다. 설치는 `npm ci --ignore-scripts`. 배포물을 만들 때 해당 라이선스 전문·고지를 함께 포함해야 한다. 이번 작업은 배포하지 않았다.

현재 주행 차량·도로·나무·파편·노면 질감과 UI 차량·소품 PNG는 프로젝트 코드로 만들었고, 엔진·충돌음은 자체 합성했다. 외부 이미지·사운드 에셋은 도입하지 않았다. PNG 생성 방법은 `ASSETS.md`에 있다. 제목·버튼에는 아래 로컬 Jua 폰트를 사용한다. 기존 생성 시안 이미지는 디자인 참고용이며 주행 화면의 에셋으로 사용하지 않았다.

## 로컬 글꼴 — Jua

- 파일: `assets/fonts/Jua-Regular.ttf` (원본 TTF, 수정·서브셋 없음).
- 공식 출처: [google/fonts · ofl/jua](https://github.com/google/fonts/tree/cbe7e8d481ca94724c15fd4ed93694f2ccf500a7/ofl/jua). 2026-11-09 확보.
- 라이선스: SIL Open Font License 1.1, Copyright 2018 The Jua Project Authors. 전문: `assets/fonts/OFL-Jua.txt`.
- 이 폰트와 함께 배포할 때 저작권 고지와 라이선스 전문을 포함한다. 글꼴 파일 단독 판매는 허용하지 않는다. 폰트 자체의 라이선스는 OFL로 유지한다. 공식 원문: [OFL.txt](https://github.com/google/fonts/blob/cbe7e8d481ca94724c15fd4ed93694f2ccf500a7/ofl/jua/OFL.txt).
- 런타임 외부 CDN 요청 없이 프로젝트 안의 폰트를 로드한다. 본문은 시스템 한글 산세리프를 사용한다.
