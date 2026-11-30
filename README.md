# 드라이브인 코리아

전국 자동차극장을 네이버 지도에서 찾는 서비스입니다. 전체 화면 지도에서 극장명·지역·영화 제목을 검색하고, 칩으로 오늘 회차와 차량·발권·음식 조건을 좁힐 수 있습니다. 핀을 고르면 PC의 좌측 패널이나 모바일 바텀시트에 상세가 열립니다. 휴대폰은 시트 손잡이를 누르거나 위아래로 밀어 높이를 조절합니다. 각 극장은 자바스크립트 없이 열 수 있는 개별 페이지를 갖습니다.

## 방문 판단과 수정 제보

기본 지도는 휴업·폐업을 제외합니다. 상세 필터에서 다시 포함할 수 있습니다. 오늘 회차가 확인된 극장을 포함하는 숫자 핀에는 녹색 표시가 붙고 접근성 이름에는 확인 수가 포함됩니다. 숫자 핀을 열면 같은 위치의 극장도 이름으로 고를 수 있습니다. 상세를 닫거나 뒤로가기를 누르면 원래 지도 범위와 목록으로 복귀합니다.

회차는 한국 시각을 기준으로 이미 시작한 회차를 건너뜁니다. 좌석이나 입장 가능 여부는 운영사에서 확인합니다. 상세의 고정 버튼은 네이버지도 웹과 극장별 예매·홈페이지로 연결합니다. 광주는 운영사가 확인한 주차장 이름, 나머지 극장은 등록 주소로 네이버지도를 엽니다.

상세 하단의 ‘정보 수정 제보’는 극장 이름을 채운 GitHub 이슈 작성 화면을 엽니다. 운영자는 출처·확인일과 요금·차량 조건·진입구 등 변경 항목을 대조한 뒤 카탈로그에 반영합니다. 매일 Actions 수집 요약에서 회차 확인·상영 없음·미공지·확인 필요 수와 이전 수집 후 재확인이 필요한 극장을 확인합니다. 빈 검색 복구와 극장 간 비교는 브라우저 회귀 검사로 점검합니다.

## 로컬 실행

Node.js 22 이상에서 `npm run dev`를 실행하고 http://127.0.0.1:4173 을 엽니다. 서비스 빌드에는 패키지 설치가 필요하지 않습니다. `npm test`로 날짜와 필터를 검사하고 `npm run build`로 `dist/`를 생성합니다. 브라우저 검사는 `playwright`와 Chromium이 설치된 환경에서 `npm run test:browser`로 실행합니다. 외부에 설치된 Playwright는 `PLAYWRIGHT_MODULE`, Chrome 실행 파일은 `CHROME_BIN`으로 지정할 수 있습니다.

## 출처와 갱신

- `theater-data/catalog.json`에 주소, WGS84 위치, 입장 조건, 운영 상태, 확인일과 출처를 기록합니다. 위치의 초기 대조 자료는 행정안전부 영화상영관 인허가 자료를 재게시한 [전국 자동차극장 목록](https://movie.guidejung.com/drive)입니다. 등록 자료만 있는 항목은 운영 확인 필요로 유지합니다. [전국영화상영관표준데이터](https://www.data.go.kr/data/15107749/standard.do)
- 개장·휴업 상태는 운영사 공지로 별도 확인합니다. [광주자동차극장](https://gwangjudit.co.kr/movies), [자유로자동차극장](https://www.carmovie.co.kr/screening-information), [용봉산자동차극장](https://cinecar.com/info), [CGV 영도](https://cgv.co.kr/cnm/bzplcCgv/0367001), [함평군 엑스포공원](https://www.hampyeong.go.kr/expopark/)
- `npm run refresh`는 등록한 상영 공지 URL을 읽고 원문을 로컬 `work/YYYY-MM-DD/`에 보관합니다. 날짜 범위와 요일이 맞는 광주 운영사 공지, 공식 웹페이지의 현재 날짜·요일과 응답 날짜가 일치하는 용봉산 당일 운행표, 시간대가 포함된 구조화된 영화 상영 이벤트를 해석합니다. 자유 형식 공지는 로컬 Codex가 반환한 실제 날짜·영화명·시간 근거를 재검증합니다. 이미지 공지, 로그인형 예매창, 유효기간이 불분명한 요일표는 원문 링크를 제공합니다.
- 표시 가능한 일일 상태는 상영 확인, 상영 없음, 미공지, 확인 필요입니다. KST 날짜가 달라지면 현재 목록에서 회차가 만료됩니다. 자바스크립트가 꺼진 정적 HTML에서는 주소·입장 조건과 공식 확인 링크를 제공합니다. 날짜별 정보는 관람일 확인 후 표시합니다. 같은 날 재수집 실패 시 기존 확인 시각과 재확인 실패를 표시합니다. 검증된 결과는 `latest.json`과 날짜별 `archive/`에 함께 커밋합니다.
- 기상청 단기예보를 극장 격자에서 수집합니다. 발표 시각과 당일 19시부터 다음 날 0시까지의 기온·강수확률을 저장합니다. 기상청 키 또는 응답이 없으면 MET Norway의 공개 Locationforecast로 당일 기온과 향후 한 시간 강수량을 보완합니다. 각 자료에 제공기관과 발표 시각을 표시하며 두 공급원이 모두 실패하면 날씨누리 링크를 제공합니다. [MET Norway Locationforecast](https://api.met.no/weatherapi/locationforecast/2.0/documentation) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) [기상청 단기예보](https://www.data.go.kr/data/15084084/openapi.do)
- 네이버 지도를 불러올 수 없을 때 사용하는 전국 위치도의 해안선은 Natural Earth 1:50m 공공 도메인 자료입니다. [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/)

## GitHub Pages 운영

배포 대상은 `kdkrkwhr/drive-in-korea`입니다. GitHub Settings → Pages에서 `Deploy from a branch`, `gh-pages` 브랜치의 루트를 사용합니다. `Publish cinema map`이 검증한 `dist/`를 이 브랜치에 반영하고 Pages 빌드를 요청한 뒤 공개 결과를 대조합니다. 일일 수집 작업은 UTC 22시(다음 날 한국시간 오전 7시)에 예약됩니다. GitHub 대기열 또는 러너 오프라인 시 실제 시작 시각은 늦어질 수 있습니다. 수동 재실행은 Actions → Refresh schedules and evening forecasts → Run workflow에서 할 수 있습니다.

| 저장소 설정 | 사용처 |
| --- | --- |
| Variable `NAVER_MAPS_KEY` | NAVER Cloud Maps Web Dynamic Map의 공개 클라이언트 키 ID. 서비스 URL에 실제 Pages 호스트 또는 사용자 도메인을 등록합니다. 키를 비워 두면 내장 전국 지도가 동작합니다. |
| Secret `KMA_SERVICE_KEY` | 공공데이터포털에서 발급한 일반(Decoding) 서비스 인증키. 수집 작업에만 전달됩니다. |
| Variable `DAILY_RUNNER` | 등록한 self-hosted 러너의 전용 라벨(예: `drive-in-collector`). 러너 서비스 계정에서 Node, Git, GitHub CLI, 인증된 Codex CLI를 실행할 수 있어야 합니다. 비어 있을 때에는 GitHub 호스팅 러너가 규칙 기반 수집을 수행합니다. |
| Variable `CODEX_BIN` | 러너에서 PATH로 실행할 수 없는 경우의 Codex 실행 파일 경로. Windows에서는 네이티브 `codex.exe` 경로를 사용할 수 있습니다. |
| Variable `SITE_URL` | 후속 사용자 도메인을 포함한 공개 사이트의 절대 루트 URL. 미설정 시 프로젝트 Pages 주소를 사용합니다. |

상영자료를 수정한 뒤에는 `npm run refresh`와 `npm test`를 실행합니다. 배포 전에는 build 작업에서 스키마를 다시 검증합니다. 일일 작업의 쓰기 권한은 수집 결과의 커밋에, Pages 배포 권한은 배포 작업에 둡니다. 첫 주는 서로 다른 공지 방식의 5곳을 선정해 `archive/`와 원문을 대조하고, 날짜별 확인 극장 수와 잘못 표시한 건수를 기록합니다.

## 나중에 도메인을 연결할 때

GitHub Pages 설정에서 소유한 도메인을 추가하고 안내된 DNS 레코드를 설정합니다. `SITE_URL`을 새 HTTPS 주소로 지정하고 네이버 지도 허용 주소에도 같은 호스트를 등록한 다음 `Publish cinema map`을 다시 실행합니다. 지도·스크립트·극장 링크는 상대경로이며 canonical, robots.txt, sitemap.xml은 빌드 시 새 주소를 사용합니다. [GitHub 사용자 도메인 설정](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)
