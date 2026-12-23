# 공개 npm 발행

2026-12-22 대표가 공개 npm 발행을 승인했다. 공개 npm의 `leeeo` 계정과 `@leeeo` 스코프는
다른 사람이 쓰는 것으로 보여, 공개 패키지 이름은 스코프 없는 `leeeo-charts`로 한다.
2026-12-23 공개 npm 계정 `leeeo-app`으로 0.9.1을 처음 발행했다. 사설 레지스트리의 `@leeeo/charts`는 그대로 쓴다.

## 직접 발행과 Trusted Publishing

PC에서 발행하려면 계정의 2단계 인증이 켜져 있어야 하고, 발행할 때 브라우저에서 보안 키로 승인한다.
켜졌는지는 npmjs.com 계정 화면에서 확인한다. `npm profile get`은 등록이 끝나지 않아도 켜진 것으로 나올 수 있다.
첫 발행 직후에는 `0.0.0-stage`만 보일 수 있으니, 정식 버전이 나오는지 조회한다.

Trusted Publisher는 등록한 뒤 2일 안에 첫 자동 발행에 성공해야 한다. 그래서 다음 버전을
올릴 때 등록한다. npmjs.com의 `leeeo-charts` Settings → Trusted publishers에 GitHub owner `leeeo`, repository `charts`,
workflow `publish-npm.yml`, environment `npm`을 등록한다.

워크플로는 준비 브랜치 `chore/public-npm-prep-20261113`에서 가져와 보완했다.
GitHub 저장소 변수 `NPM_PUBLISH_ENABLED=true`일 때만 동작한다. 현재는 꺼져 있다.
Node 24와 npm 11.5.1 이상, GitHub 호스팅 러너, `id-token: write`를 사용하며
토큰 대체 경로는 없다. `--provenance`는 GitHub Actions에서만 붙는다.

## 공개와 사설 경로

검사와 빌드를 마친 뒤 공개용을 발행한다. 스크립트가 임시 사본에서 이름만 `leeeo-charts`로 바꾸며
저장소 파일은 바꾸지 않는다. `-- --dry-run`을 붙이면 올리지 않고 확인한다.

```sh
npm run typecheck && npm test && npm run build
npm run publish:public
```

사설 레지스트리는 항상 같은 버전을 유지한다. 먼저 `npm pack`으로 묶음을 만든다. `LEEEO_PRIVATE_REGISTRY`에 기존
사설 레지스트리 주소를 실행 환경에서 넣고 그 tgz를 게시한다.

```sh
npm run publish:private -- ./leeeo-charts-0.9.1.tgz
```

주소와 인증값은 저장소에 넣지 않는다. 사설 발행은 공개 npm 주소를 거부한다.
패키지 `publishConfig.access`는 `public`이며 registry는 발행 명령에서 명시한다.
기존 앱의 scope 매핑이나 Verdaccio uplink 설정은 바꾸지 않는다.

공개 조회:

```sh
npm view leeeo-charts --registry=https://registry.npmjs.org
```

릴리스마다 `blog/WEEKLY-BLOG.md`에 따라 네이버 초안을 작성하는 일은 블로그 담당자의 후속 작업이다.

공식 기준: https://docs.npmjs.com/trusted-publishers/
