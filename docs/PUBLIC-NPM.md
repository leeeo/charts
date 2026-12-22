# 공개 npm 발행

2026-12-22 대표가 공개 npm 발행을 승인했다. `@leeeo` 조직은 존재하며 공개 조회에서
`leeeo`가 owner다. `@leeeo/charts`는 공개 조회 404이고 이 PC의 공개 npm 로그인은
`ENEEDAUTH`다. 익명 404만으로 비공개 이름 충돌이나 게시 권한을 보장하지는 않는다.

## 첫 발행과 Trusted Publishing

첫 패키지가 생기기 전에는 패키지 설정의 Trusted Publisher를 등록할 수 없다.
대표가 npm 계정으로 첫 발행을 마친 뒤 npmjs.com의 `@leeeo/charts` Settings →
Trusted publishers에 GitHub owner `leeeo`, repository `charts`,
workflow `publish-npm.yml`, environment `npm`을 등록한다.

워크플로는 준비 브랜치 `chore/public-npm-prep-20261113`에서 가져와 보완했다.
GitHub 저장소 변수 `NPM_PUBLISH_ENABLED=true`일 때만 동작한다. 현재는 꺼져 있다.
Node 24와 npm 11.5.1 이상, GitHub 호스팅 러너, `id-token: write`를 사용하며
토큰 대체 경로는 없다. `--provenance`를 사용한다.

## 공개와 사설 경로

먼저 검사한 묶음을 `npm pack`으로 만든다.

```sh
npm run publish:public -- ./leeeo-charts-0.9.1.tgz
```

사설 레지스트리는 항상 같은 버전을 유지한다. `LEEEO_PRIVATE_REGISTRY`에 기존
사설 레지스트리 주소를 실행 환경에서 넣고 같은 tgz를 게시한다.

```sh
npm run publish:private -- ./leeeo-charts-0.9.1.tgz
```

주소와 인증값은 저장소에 넣지 않는다. 사설 발행은 공개 npm 주소를 거부한다.
패키지 `publishConfig.access`는 `public`이며 registry는 발행 명령에서 명시한다.
기존 앱의 scope 매핑이나 Verdaccio uplink 설정은 바꾸지 않는다.

공개 조회는 반드시 scope 설정을 함께 지정한다.

```sh
npm view @leeeo/charts --@leeeo:registry=https://registry.npmjs.org --userconfig=NUL
```

릴리스마다 `blog/WEEKLY-BLOG.md`에 따라 네이버 초안을 작성하는 일은 블로그 담당자의 후속 작업이다.

공식 기준: https://docs.npmjs.com/trusted-publishers/
