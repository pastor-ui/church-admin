/**
 * 새 버전 자동으로 받기 (설치 단추로 만든 교회)
 *  - Vercel 은 저장소를 복사할 때 .github/workflows 폴더를 빼고 복사합니다. 그래서 담임목사가 단추로 한 번 켭니다.
 *  - 단추는 아래 내용이 미리 적힌 GitHub 의 새 파일 화면을 엽니다.
 *  - 한 번 만들어진 파일은 자동으로 고쳐지지 않으므로 여기에는 최소한만 두고,
 *    실제 처리는 배포용 저장소의 scripts/update-from-upstream.sh 최신본이 합니다.
 */
const WORKFLOW_PATH = ".github/workflows/update.yml";

/** 이 앱의 코드가 들어 있는 GitHub 저장소 (Vercel 이 빌드할 때 알려 줌) */
const REPO_OWNER = process.env.NEXT_PUBLIC_REPO_OWNER ?? "";
const REPO_NAME = process.env.NEXT_PUBLIC_REPO_NAME ?? "";
const REPO_BRANCH = process.env.NEXT_PUBLIC_REPO_BRANCH || "main";

function workflowFile(upstream: string, cron: string): string {
  return `# 매주 화요일 새벽(한국 시각)에 새 버전을 받습니다. 끄려면 이 파일을 지우세요.
name: 새 버전 받기
on:
  schedule:
    - cron: "${cron}"
  workflow_dispatch:
  push:
    paths: ["${WORKFLOW_PATH}"]
permissions:
  contents: write
concurrency: update
jobs:
  update:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    env:
      UPSTREAM: ${upstream}
      TOKEN: \${{ github.token }}
      OWNER_NAME: \${{ github.repository_owner }}
      OWNER_EMAIL: \${{ github.repository_owner_id }}+\${{ github.repository_owner }}@users.noreply.github.com
    steps:
      - run: |
          git clone -q "https://x-access-token:$TOKEN@github.com/$GITHUB_REPOSITORY.git" church
          cd church
          git fetch -q --no-tags "https://github.com/$UPSTREAM.git" main:refs/upstream/main
          git show refs/upstream/main:scripts/update-from-upstream.sh > "$RUNNER_TEMP/update.sh"
          bash "$RUNNER_TEMP/update.sh"
`;
}

function newFileUrl(repo: string, branch: string, upstream: string, cron: string): string {
  const query = `filename=${encodeURIComponent(WORKFLOW_PATH)}&value=${encodeURIComponent(workflowFile(upstream, cron))}`;
  return `https://github.com/${REPO_OWNER}/${repo}/new/${branch}?${query}`;
}

/** 자동으로 받기를 켜는 GitHub 화면 주소. 저장소를 알 수 없으면 null */
export const AUTO_UPDATE_URLS: { admin: string; yoram: string } | null =
  REPO_OWNER && REPO_NAME
    ? {
        admin: newFileUrl(REPO_NAME, REPO_BRANCH, "pastor-ui/church-admin", "17 18 * * 1"),
        // 요람은 교적 앱이 저장소 구조를 먼저 맞추도록 한 시간 뒤에 받습니다
        yoram: newFileUrl(
          REPO_NAME.replace("church-admin", "church-yoram"),
          "main",
          "pastor-ui/church-yoram",
          "17 19 * * 1",
        ),
      }
    : null;
