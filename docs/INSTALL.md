# 설치 안내

공개 npm에서는 `npm install leeeo-charts`로 설치하고, import 이름도 `leeeo-charts`를 씁니다. leeeo 내부 앱은 같은 코드를 내부 레지스트리(Verdaccio)에서 `@leeeo/charts`로 받습니다. 공개 npm의 `@leeeo` 스코프는 이 프로젝트의 것이 아니니, 내부 레지스트리 설정 없이 `@leeeo/charts`를 설치하지 마세요.

## 1. leeeo 내부 앱: 사설 레지스트리

내부 네트워크에 연결한 뒤 사용자 `~/.npmrc`에 `@leeeo` 스코프만 내부 레지스트리로 연결합니다. 주소는 팀 내부 설정에서 확인하고 자리표시자를 바꾸세요. 인증이 필요한 환경은 팀의 인증 설정을 따르고 토큰을 저장소에 넣지 마세요.

```ini
@leeeo:registry=<팀 내부 Verdaccio 레지스트리 URL>
```

```bash
# 사용하는 앱에서
npm install @leeeo/charts@0.9.0
```

## 2. 누구나: 공개 소스에서 묶음 파일 만들기

Node.js 20 이상과 npm이 필요합니다.

```bash
# 앱과 같은 상위 폴더에서
git clone --branch v0.9.0 --depth 1 https://github.com/leeeo/charts.git
cd charts
npm ci
npm run build
npm pack  # leeeo-charts-0.9.0.tgz 생성
```

```bash
# 사용하는 앱에서
npm install ../charts/leeeo-charts-0.9.0.tgz
```

설치 후 [README의 빠른 시작](https://github.com/leeeo/charts#빠른-시작)에서 Node·브라우저·React 예제를 확인하세요. `npm pack`은 빌드를 실행하지 않습니다. 내용을 고쳤다면 다시 빌드한 뒤 묶으세요.

## 3. 빌드 도구 없는 정적 앱

위와 같이 빌드한 뒤 **`dist/` 전체**를 앱 안(예: `vendor/leeeo-charts/`)으로 복사하세요. `dom.js`는 `charts/` 등 다른 파일도 상대 경로로 읽으므로 디렉터리 구조를 그대로 유지하고, 복사한 버전을 앱 쪽에 기록하세요.

아래를 `index.html`로 저장하고 정적 HTTP 서버로 여세요(`file://`로 직접 열지 않음).

```html
<!doctype html>
<html lang="ko">
<meta charset="utf-8">
<title>차트 빠른 시작</title>
<link rel="stylesheet" href="./vendor/leeeo-charts/chart.css">
<div id="chart"></div>
<script type="module">
  import { mountChart } from './vendor/leeeo-charts/dom.js';

  const spec = {
    type: 'line',
    title: '일간 방문자',
    labels: ['11/03', '11/04', '11/05'],
    series: [{ id: 'web', name: '웹', values: [320, null, 310] }],
  };
  mountChart(document.querySelector('#chart'), spec);
</script>
</html>
```

다른 차트를 시작하려면 [공개 데모 갤러리](https://charts.leeeo.app/#gallery)에서 원하는 예제의 스펙 JSON을 복사해 `spec`을 바꾸세요. 데모는 저장소나 내부 레지스트리보다 이전 버전을 표시할 수 있습니다. JSON 원본은 [예제 파일](https://github.com/leeeo/charts/blob/v0.9.0/examples/specs.ts)에서도 확인할 수 있습니다.
