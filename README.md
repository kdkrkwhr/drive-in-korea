# 드라이브인 코리아

전국 자동차극장을 네이버 지도에서 찾는 서비스입니다. [전국 자동차극장 지도 열기](https://kdkrkwhr.github.io/drive-in-korea/)

[![전국 자동차극장 서비스의 실제 화면](./docs/images/readme-preview.png)](https://kdkrkwhr.github.io/drive-in-korea/)

## 시간표가 지도와 공유 링크에 실리는 과정

```mermaid
flowchart TD
    master["극장 명부<br/>theaters-master.json"] --> collect["극장별 일일 수집"]
    operators["운영사 편성 · 영화진흥위원회 · 날씨 자료"] --> collect
    collect --> latest["검증한 회차·예보<br/>latest.json"]
    latest --> build["정적 사이트 빌드"]
    master --> build
    nearby["드라이브 스루 영업시간·주행 경로"] --> build
    build --> map["지도 · 관람일별 전체 표"]
    build --> share["극장 고유 페이지 · 회차별 공유 페이지"]
```

## 지도 사용법

첫 화면은 서울시청을 중심으로 서울과 근교를 보여 줍니다. 지도 우측의 ‘전국’ 버튼을 누르면 제주까지 한눈에 볼 수 있습니다. 극장명·지역·영화 제목을 검색하고, 칩으로 오늘 회차와 차량·발권·음식 조건을 좁힐 수 있습니다. 핀을 고르면 PC의 좌측 패널이나 모바일 바텀시트에 상세가 열립니다. 휴대폰은 시트 손잡이를 누르거나 위아래로 밀어 높이를 조절합니다. 각 극장은 자바스크립트 없이 열 수 있는 개별 페이지를 갖습니다.

극장 공유 버튼은 극장 고유 주소를, 시간표의 회차별 공유 버튼은 관람일·영화·시작 시간이 적힌 주소를 보냅니다. 카카오톡·SNS는 그 주소에서 빌드 시점의 한국 날짜에 해당하는 시간표와 포스터를 읽고, 링크를 누르면 지도 상세가 열립니다. 한국 시각 자정에 미리보기를 다시 빌드하고, 오전 수집이 끝나면 다시 배포합니다. 회차별 주소는 편성이 바뀐 뒤에도 최신 확인 상태를 안내합니다. 이전 배포의 `theater-data/invitation-history.json`을 다음 빌드에 전달해 이미 보낸 주소를 유지합니다.

## 방문 판단과 수정 제보

‘전체 표 보기’에서 시간표·요금·입장 조건·저녁 날씨를 비교하고, 극장명을 누르면 지도에서 해당 극장이 열립니다. 한글 UI에는 사이트가 직접 제공하는 Pretendard 1.3.9의 공식 웹 서브셋을 사용합니다. [서체 라이선스](assets/fonts/Pretendard-LICENSE.txt)

오늘 회차가 확인된 극장을 포함하는 숫자 핀에는 녹색 표시가 붙고 접근성 이름에는 확인 수가 포함됩니다. 숫자 핀을 열면 같은 위치의 극장도 이름으로 고를 수 있습니다. 상세를 닫거나 뒤로가기를 누르면 원래 지도 범위와 목록으로 복귀합니다.

회차는 한국 시각을 기준으로 이미 시작한 회차를 건너뜁니다. 좌석이나 입장 가능 여부는 운영사에서 확인합니다. 상세의 고정 버튼은 네이버지도 웹과 극장별 예매·홈페이지로 연결합니다. 광주는 운영사가 확인한 주차장 이름, 나머지 극장은 등록 주소로 네이버지도를 엽니다.

상세 하단의 ‘정보 수정 제보’는 극장 이름을 채운 GitHub 이슈 작성 화면을 엽니다. 운영자는 출처·확인일과 요금·차량 조건·진입구 등 변경 항목을 대조한 뒤 카탈로그에 반영합니다. 매일 Actions 수집 요약에서 회차 확인·상영 없음·미공지·확인 필요 수와 이전 수집 후 재확인이 필요한 극장을 확인합니다. 빈 검색 복구와 극장 간 비교는 브라우저 회귀 검사로 점검합니다.

## 로컬 실행

Node.js 22 이상에서 `npm run dev`를 실행하고 http://127.0.0.1:4173 을 엽니다. 서비스 빌드에는 패키지 설치가 필요하지 않습니다. `npm test`로 날짜와 필터를 검사하고 `npm run build`로 `dist/`를 생성합니다. 브라우저 검사는 `playwright`와 Chromium이 설치된 환경에서 `npm run test:browser`로 실행합니다. 외부에 설치된 Playwright는 `PLAYWRIGHT_MODULE`, Chrome 실행 파일은 `CHROME_BIN`으로 지정할 수 있습니다.

## 일주일 상영시간표

지도와 전체 표의 관람일 선택기에서 한국시간 오늘부터 7일 중 하루를 고릅니다. 검색, 상영 필터, 핀과 상세 화면이 같은 날짜를 사용하며 `?view=table&date=YYYY-MM-DD`로 공유할 수 있습니다. 극장 상세의 **일주일 시간표**에는 일별 회차가 함께 표시됩니다. 날짜별 예매 회차와 적용 기간이 명시된 공지만 미래 편성에 반영합니다. 날씨는 당일 저녁 예보를 제공합니다.

## 출처와 갱신

- 영구 데이터 원본은 [theaters-master.json](theater-data/theaters-master.json)입니다. 각 극장의 `licenseRecords`에는 지자체 코드와 관리번호, 사업장명, 주소, 인허가 상태와 수정일이 있습니다. 운영사의 최근 편성·영업 안내를 별도로 확인하고 `checked`, `statusNote`, `source`, `references`에 검수 근거를 남깁니다. 최근 영업을 확인할 수 없는 극장은 기본 지도와 표에서 제외합니다. ‘필터 → 영업 미확인 극장 포함’을 켜면 근거와 함께 조회할 수 있습니다. 날짜별 회차가 확인되면 해당 날짜에는 기본 목록에 표시합니다. [영화상영관 원자료](https://file.localdata.go.kr/file/movie_theaters/info) · [영화상영업 원자료](https://file.localdata.go.kr/file/film_screenings/info)
- 공개 목록에는 운영 중이거나 운영 여부 확인이 필요한 극장을 싣습니다. 영업 종료·폐관·장기휴관이 확인되면 마스터, 공개 스냅숏과 극장 페이지에서 삭제합니다.
- `fmFrequency`는 공지된 고정 MHz, `radio`는 입장권·당일 안내 등 청취 방법입니다. `capacity`는 차량 대수, `seatTip`은 입장·주차 안내, `facilities`는 매점(snacks)·배달 수령(delivery)·화장실(restrooms)입니다. 확인할 수 없는 값은 null입니다. `bookingUrl`에는 실제 예매처 또는 운영사 홈페이지가 들어갑니다.
- 스냅숏 v2의 각 회차는 `rating`(국내 관람등급), `runtime`(분), `posterUrl`(HTTPS 주소)을 가집니다. 매일 극장 편성표를 읽은 뒤 영화진흥위원회의 공개 영화 목록에서 제목을 대조합니다. 동명작은 극장 자료에 나온 개봉일이 한 작품과 일치할 때만 연결합니다. KOBIS 상세를 확인한 회차에는 영화별 출처를 `metadataSource`에 저장합니다. 조회 실패 시 극장 자료와 당일 같은 회차에서 이미 확인한 정보를 사용하며, 확인할 수 없는 항목은 null로 둡니다. [KOBIS 영화정보검색](https://www.kobis.or.kr/kobis/business/mast/mvie/searchMovieList.do)
- 운영사가 연도를 생략한 장흥 주간표와 외부 영화 상세의 작품 동일성은 [기간이 지정된 검수 기록](theater-data/verified-notices.json)으로 확인합니다. 과거 v1 아카이브도 읽을 수 있습니다.
- 개장·휴업 상태는 운영사 공지로 별도 확인합니다. [광주자동차극장](https://gwangjudit.co.kr/movies), [자유로자동차극장](https://www.carmovie.co.kr/screening-information), [용봉산자동차극장](https://cinecar.com/info), [CGV 영도](https://cgv.co.kr/cnm/bzplcCgv/0367001)
- `npm run refresh`는 극장의 원문 HTML 또는 시간표 JSON을 `work/YYYY-MM-DD/`에 보관합니다. 등록 극장마다 한국시간 관람일의 영화진흥위원회 지점 편성을 조회합니다. 지점 코드가 없는 곳은 매일 시군구 목록에서 극장명과 등록 상호를 대조합니다. 운영사와 통합전산망 회차가 충돌하면 해당 작품의 운영사 시간을 우선합니다. 통합전산망에만 있는 영화와 일치하는 편성의 추가 회차를 보완하고 회차에 실린 영화 코드로 작품 정보를 연결합니다. 오송·울산은 예매처의 극장 코드와 상영일, 평택호·자유로는 현재 편성과 요일, 강릉은 주간표의 날짜 범위와 작품 개봉일을 대조합니다. 광주·용봉산·장흥의 날짜별 공지와 구조화된 상영 이벤트도 수집합니다. 자유 형식 공지는 로컬 Codex가 반환한 날짜·영화명·시간을 원문과 대조합니다.
- 제주의 이미지 공지는 날짜·요일, 회차 행, 운영사가 게시한 상영작명이 일치할 때 표시합니다. 변경된 이미지를 자동으로 읽으려면 self-hosted 러너의 PATH에 Tesseract와 한국어·영어 언어 파일이 필요합니다. 판독할 수 없으면 날짜별 공지를 연결합니다. 포천처럼 적용일이 없는 공식 시간표는 상세 화면에 참고용으로 표시합니다. 오늘 상영 필터와 전체 비교표는 한국시간 관람일이 확인된 회차만 집계합니다. 비교표는 `?view=table`로 열 수 있으며 지도와 검색 조건을 공유합니다.
- 운영 상태와 일일 편성은 독립적으로 표시합니다. 상영일이 없는 공식 시간표에는 날짜 미표기를 표시하며, 예매처에 선택일이 없는 경우와 수집 연결 실패도 구분합니다. KST 날짜가 달라지면 현재 목록에서 회차가 만료됩니다. 자바스크립트가 꺼진 정적 HTML에서는 주소·입장 조건과 공식 확인 링크를 제공합니다. 날짜별 정보는 관람일 확인 후 표시합니다. 같은 날 재수집 실패 시 기존 확인 시각과 재확인 실패를 표시합니다. 검증된 결과는 `latest.json`과 날짜별 `archive/`에 함께 커밋합니다.
- 기상청 단기예보를 극장 격자에서 수집합니다. 발표 시각과 당일 19시부터 다음 날 0시까지의 기온·강수확률을 저장합니다. 기상청 키 또는 응답이 없으면 MET Norway의 공개 Locationforecast로 당일 기온과 향후 한 시간 강수량을 보완합니다. 각 자료에 제공기관과 발표 시각을 표시하며 두 공급원이 모두 실패하면 날씨누리 링크를 제공합니다. [MET Norway Locationforecast](https://api.met.no/weatherapi/locationforecast/2.0/documentation) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) [기상청 단기예보](https://www.data.go.kr/data/15084084/openapi.do)
- 네이버 지도 타일이 도착할 때까지 전국 위치도에 주요 도로, 하천, 시도 경계, 도시 이름을 표시합니다. 핀 범례에서 두 지도 배경을 전환하거나 네이버 지도에 다시 연결할 수 있습니다. 해안선은 Natural Earth 1:50m, 나머지 지형지물은 1:10m 자료입니다. 원본 ZIP을 준비한 후 `python scripts/build-regional-atlas.py <자료 디렉터리>`로 배포용 지형지물을 갱신할 수 있습니다. [도로](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/roads/) · [하천](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-rivers-lake-centerlines/) · [행정 경계](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/) · [도시](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/) · [이용 조건](https://www.naturalearthdata.com/about/terms-of-use/)

지도 지형지물과 한글 글꼴의 생성 결과는 CI에서 `python verify/visual-assets.py`로 검사합니다. 이 검사의 Python 패키지 버전은 `.github/workflows/check.yml`에 기록합니다.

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

## 인근 드라이브 스루

매일 수집 작업에서 `npm run refresh:drive-thru`가 공식 매장 목록을 조회해 직선 반경 5km 후보를 갱신합니다. 스타벅스는 선택한 날짜의 DT 전용 시간을, 맥도날드는 맥드라이브 제공 지점의 매장 영업시간과 공지를 표시합니다. 날짜별 시간이 만료되면 미확인으로 표시하고, 매장 목록 조회에 실패하면 마지막 스냅샷의 확인일을 유지합니다. [스타벅스 매장찾기](https://www.starbucks.co.kr/store/store_map.do) · [맥도날드 매장찾기](https://www.mcdonalds.co.kr/kor/store/main)

매장부터 극장 주차장 또는 대표 좌표까지의 자동차 경로를 저장하고 새로 추가되거나 좌표가 바뀐 구간만 계산합니다. 상세 패널은 선택일 휴점 매장을 제외하고 예상 주행시간순으로 최대 3곳을 보여줍니다. 경로가 없는 후보는 뒤에 배치해 직선거리를 표시합니다. [FOSSGIS OSRM](https://routing.openstreetmap.de/about.html) · [© OpenStreetMap 기여자](https://www.openstreetmap.org/copyright)

극장을 선택하면 커피 컵(스타벅스)과 버거(맥도날드) 핀이 지도에 나타납니다. 상세 패널에서 ‘주변 지도 보기’를 누르면 극장과 매장이 한 화면에 들어옵니다. 핀을 누르면 매장 영업시간과 극장까지의 예상 주행시간을 확인하고 네이버지도로 이동할 수 있습니다.

파란 실선은 매장에서 극장까지 도로를 따라가는 예상 주행 경로입니다. 핀을 누르면 해당 경로가 강조됩니다. 점선은 도로 경로의 양 끝과 매장·극장 핀 사이의 위치 차이를 표시합니다. 수집기가 OSRM에서 거리, 시간, 경로 좌표를 함께 받아 정적 데이터에 저장하므로 방문자 브라우저가 경로 API를 호출할 필요가 없습니다.

## 나중에 도메인을 연결할 때

GitHub Pages 설정에서 소유한 도메인을 추가하고 안내된 DNS 레코드를 설정합니다. `SITE_URL`을 새 HTTPS 주소로 지정하고 네이버 지도 허용 주소에도 같은 호스트를 등록한 다음 `Publish cinema map`을 다시 실행합니다. 지도·스크립트·극장 링크는 상대경로이며 canonical, robots.txt, sitemap.xml은 빌드 시 새 주소를 사용합니다. [GitHub 사용자 도메인 설정](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)
