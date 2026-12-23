#!/usr/bin/env bash
# 배포용 저장소의 새 버전을 교회의 저장소에 반영합니다.
#  - "새 버전 자동으로 받기"를 켠 교회의 GitHub 가 매주 이 파일의 최신본을 내려받아 실행합니다.
#    (교적 앱의 src/lib/auto-update.ts 참고. 실행 전에 새 버전을 refs/upstream/main 으로 받아 둡니다)
#  - 지금 코드가 배포용 저장소의 어느 버전과 똑같을 때만 반영합니다. 직접 고친 코드는 덮어쓰지 않습니다.
#  - 교회 저장소의 .github 폴더는 그대로 둡니다. (자동으로 받기 설정이 들어 있고, GitHub 가 자동 변경을 막습니다)
set -euo pipefail

# 버전을 비교할 때 보는 프로그램 파일
PROGRAM_PATHS=(src supabase scripts public package.json next.config.ts)

newest=refs/upstream/main

same_program() { git diff --quiet "$1" HEAD -- "${PROGRAM_PATHS[@]}"; }

if git diff --quiet "$newest" HEAD -- . ':(exclude).github'; then
  echo "이미 최신 버전입니다."
  exit 0
fi

current=""
for version in $(git rev-list "$newest"); do
  if same_program "$version"; then
    current="$version"
    break
  fi
done
if [ -z "$current" ]; then
  echo "::warning::프로그램 코드를 직접 고친 저장소라서 자동으로 받지 않았습니다."
  exit 0
fi

branch="$(git symbolic-ref --short HEAD)"
git read-tree -u --reset "$newest"
git rm -rq --cached --ignore-unmatch .github
rm -rf .github
git checkout -q HEAD -- .github

git -c user.name="$OWNER_NAME" -c user.email="$OWNER_EMAIL" \
  commit -q -m "새 버전 받기: $(git log -1 --format=%s "$newest")"
git push -q origin "HEAD:$branch"
echo "$(git log -1 --format=%h "$newest") 버전을 받았습니다. Vercel 이 이어서 배포합니다."
