# 소개 사이트 배포 (charts.leeeo.app)

- 대상: leeeo 개인 VM의 정적 nginx. 다른 leeeo 정적 앱(size·country)과 같은 방식이다.
- 컨테이너 `leeeo-charts-web`, 공용 패치 이미지 `leeeo-nginx-base:20261111`, loopback `127.0.0.1:8818` → nginx 80.
- 공개 경로: Cloudflare Tunnel → 방문자 관문(visitors) → 이 컨테이너. 터널 규칙과 DNS 레코드는 `charts.leeeo.app` 하나만 추가한다.
- 설정 원본: 이 폴더의 `compose.yaml`, `nginx.conf`. 서버 주소·터널 식별값·비밀값은 이 저장소에 적지 않는다.

## 릴리스

1. `npm ci && npm run site`로 `site/dist`를 만든다. 올리는 것은 `site/dist`의 파일뿐이다.
2. 파일별 SHA-256 목록과 함께 서버의 `releases/<날짜>-<커밋>/html`에 풀고, 목록 대조가 통과해야 다음으로 간다.
3. 이 폴더의 `release.sh`를 VM에 올리고 `sh release.sh <릴리스명>`으로 활성화한다.
   러너는 공유 배포 잠금 안에서 manifest와 전체 출하물 신원 검사를 통과한 뒤 설정 파일과 이전 경로를
   릴리스 폴더에 보관하고 `html` 링크를 바꾼다. Docker bind mount 갱신을 위해 컨테이너를 다시 만들며,
   재생성 또는 loopback 확인 실패 시 이전 링크와 컨테이너를 복구한다.
4. 공개 주소에서 응답 헤더·CSP·없는 경로 404·POST 405와 390·1440 밝게·어둡게 콘솔 오류 0을 확인한다.

## CSP

`style-src-attr 'unsafe-inline'`만 허용한다. 렌더러가 색을 지정한 시리즈의 색(`style="--c:..."`)을
style 속성으로 쓰기 때문이다(0.8.0부터 도넛 가운데 글자 크기는 style 속성을 쓰지 않는다). 색 값은 검증기가 `#hex`, `var(--토큰)`, 색 이름만 받고, 글자는 모두 이스케이프한다.
`<style>` 블록과 인라인 스크립트는 계속 막는다.

## 0.9.0 release status (2026-11-15, TODO-77)

- Package `0.9.0` (`927d597`, tag `v0.9.0`) was published after typecheck, 273 tests and build passed.
  The 228 default example renders remain byte-identical. The earnings consumer deployed the opt-in stages layout.
- The site built successfully (57 examples, 133 files), its SHA-256 manifest matched on the VM, and the PC full-artifact
  identity release check passed. Activation stopped at the VM identity check: the script invoked system `python3`,
  whose image metadata check raised `ModuleNotFoundError: No module named 'PIL'`.
- No symlink swap or container recreation ran. The healthy `20261114-ieo-copy-cb2b594` site (0.8.2) remains active.
  No settings were changed and no deployment retry was attempted. Public root 200, missing path 404, POST 405,
  CSP, HSTS, nosniff and frame denial were verified. This is a blocked site version refresh, not a completed site release.
- The local Korean blog draft is in the earnings stage-comparison vault folder as `릴리스 블로그 초안 0.9.0.md`.
  It has not been saved to Naver or published; independent quality review did not run because the Claude provider
  was not authenticated. The draft and site refresh remain distinct from the completed package and earnings release.

### Identity runner environment (TODO-77)

- Run the VM identity check with `~/apps/social/venv/bin/python`, never system `python3`.
  The existing runner dependencies are pinned in the operations repository at
  `deploy/social/requirements.txt` and `deploy/social/requirements.lock` (`Pillow==13.0.0`).
  This venv already contains that exact version; the failure was interpreter selection.
- To rebuild that environment, use the operations repository's lock:
  `~/.local/bin/uv pip sync --python ~/apps/social/venv/bin/python ~/apps/social/app/deploy/social/requirements.lock`.
  Do not install unpinned packages into system Python or bypass the metadata/OCR receipts.
- The original failure is reproducible with
  `python3 ~/.local/bin/identity_check.py gate-static releases/20261115-stages-927d597/html --live-root html --app leeeo-charts-web`:
  `identity_core.metadata` importing `PIL.Image` raises `ModuleNotFoundError: No module named 'PIL'`.
- Recovery attempt: runner commit `40c9be8` passed the public pre-push identity gate (0 findings).
  Both the PC full-artifact check and the VM gate then passed with 0 findings for the identical 133-file release.
  `release.sh` saved `compose.before.yaml`, `nginx.before.conf` and `previous.txt` under
  `releases/20261115-stages-927d597/` before activation.
- Activation did not complete: immediately after Compose reported Started, the loopback probe failed with
  `curl: (56) Recv failure: Connection reset by peer`. The runner restored the previous symlink and recreated the
  previous container, then exited 1 with `ROLLED_BACK charts`. No second deployment was attempted.
  The reset's underlying cause has not been established; container startup readiness needs investigation
  before another release. The saved release directory is retained as evidence and must not be reused blindly.
- Restored production is `20261114-ieo-copy-cb2b594` (0.8.2), container healthy, configuration hashes unchanged.
  Public GET 200, missing path and `.env` 404, POST 405, CSP/HSTS/nosniff/DENY retained.
  Edge at 390 (DPR 3) and 1440 in both themes confirmed 0.8.2, no horizontal overflow or console errors.
  **Production 0.9.0 and its stages behavior remain unverified.** There is no dedicated stages gallery example
  in the 57-example build; the new opt-in API is covered by the package tests.

## 롤백

### Local readiness contract correction (not deployed)

- `release.sh` now passes `--wait --wait-timeout 60` to Compose for both activation and rollback.
  The existing healthcheck must pass before the one loopback HTTP probe runs. No HTTP retry loop was added.
- The real release runner was exercised locally with synthetic release directories and substituted Docker,
  identity-check and HTTP boundaries. Before the change, the delayed-readiness case returned 1 and rolled back.
  With the change, the same case returned 0 and selected the candidate. An unhealthy-candidate case still
  returned 1 and restored the old path. `bash -n` also passed.
- This confirms the runner's readiness-ordering defect in the controlled scenario. It does **not** establish
  why the earlier production connection reset occurred, or prove that production 0.9.0 now starts correctly.
  No VM commands, deployment retry, configuration changes, commit or push ran in this correction.
- Reproducer and output references are in
  `D:/Projects/leeeo-company/.tmp-resume/chart-readiness-proof/` and the existing Obsidian stage-comparison note.

- 이전 릴리스로: `html` 링크를 이전 `releases/...`로 바꾸고 컨테이너를 다시 만든다.
- 공개 중단: 터널 설정에서 `charts.leeeo.app` 규칙만 지우고 `ingress validate` 후 터널을 재시작한다. 방문자 관문의
  `hosts.json`·`hosts.conf`에서 같은 호스트 한 줄만 지운다. Cloudflare DNS에서 `charts` 레코드만 지운다.
  다른 호스트나 터널 자체는 건드리지 않는다. 마지막으로 `docker compose down`.
- 공유 파일 전체를 백업으로 되돌리는 것은 그 뒤 다른 변경이 없을 때만 한다.
