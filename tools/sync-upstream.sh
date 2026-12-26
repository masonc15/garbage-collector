#!/usr/bin/env bash
# Keep the Nightcap fork current with upstream garbo.
#
# Runs hourly on nuada (garbo-upstream-sync.timer, installed by kol-cloud-runner's
# bin/deploy.sh) in a clone used only for this. When loathers/main has commits the
# fork lacks, it merges them, releases the result as the next nightcap version
# once tests, the build and the typecheck pass, and pushes it to the fork. Then it
# publishes whatever the fork branch holds if nuada runs anything else.
#
# Each successful publish is emailed with the commits it brought in.
# Nothing that fails is pushed or published. A conflict is emailed once per
# fork commit and set of conflicting files, so new upstream commits that hit the
# same unresolved conflict stay quiet; other failures are emailed once per
# upstream commit; unchanged conflicts wait for review. Publishing while an account
# session holds a lease is retried quietly. Failures exit from inside functions,
# because `set -e` does not apply to a function called as a condition.
set -euo pipefail

UPSTREAM=${GARBO_UPSTREAM_URL:-https://github.com/loathers/garbage-collector.git}
BRANCH=fix/low-resource-farming
KOL_DIR=${KOL_DIR:-$HOME/docker/kol}
STATE_DIR=${XDG_STATE_HOME:-$HOME/.local/state}/garbo-upstream-sync
SYNC_VERSION=1.3.0
NO_NOTIFY=0
NO_PUSH=0
RETRY_BLOCKED=0
for option in "$@"; do
    case "$option" in
        --no-notify) NO_NOTIFY=1 ;;
        --no-push) NO_PUSH=1 ;;
        --retry-blocked) RETRY_BLOCKED=1 ;;
        *) echo 'usage: sync-upstream.sh [--no-notify] [--no-push] [--retry-blocked]' >&2; exit 2 ;;
    esac
done

log() { printf '%s %s\n' "$(date '+%F %T')" "$*"; }
yarn() { node .yarn/releases/yarn-3.6.4.cjs "$@"; }

notify() { # $1=key sent once, $2=subject, stdin=body
    if [ "$NO_NOTIFY" = 1 ]; then cat >/dev/null; return 0; fi
    local sent=$STATE_DIR/notified to from
    if grep -qxF "$1" "$sent" 2>/dev/null; then
        cat >/dev/null
        return 0
    fi
    to=$(sed -n 's/^EMAIL_TO=//p' "$KOL_DIR/.env")
    from=$(sed -n 's/^EMAIL_FROM=//p' "$KOL_DIR/.env")
    { printf 'To: %s\nFrom: %s\nSubject: %s\n\n' "$to" "$from" "$2"; cat; } | msmtp -t \
        && printf '%s\n' "$1" >>"$sent"
}

block_merge() {
    printf '%s\n%s\n' "$merge_key" "$1" >"$STATE_DIR/blocked.tmp"
    mv "$STATE_DIR/blocked.tmp" "$STATE_DIR/blocked"
}

deployed_version() {
    python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))["version"])' \
        "$KOL_DIR/state/managed-scripts/garbo/current/release.json"
}

deployed_commit() { # empty if the release predates the record
    python3 -c 'import json, sys; print(json.load(open(sys.argv[1])).get("commit", ""))' \
        "$KOL_DIR/state/managed-scripts/garbo/current/data/nightcap-garbo-release.json" 2>/dev/null || true
}

published_report() { # $1=new version, $2=old version, $3=old commit
    local upstream fork
    printf '%s\n' "garbo $1 is published to every nuada account, replacing $2." \
        "The Mac installs it within the hour once KoLmafia is idle." ""
    if [ -n "$3" ] && git cat-file -e "$3^{commit}" 2>/dev/null; then
        upstream=$(git log --no-merges --format='  %h %s' "$3..upstream/main")
        fork=$(git log --no-merges --format='  %h %s' "$3..HEAD" ^upstream/main)
        printf '%s\n' "Upstream commits ($(printf '%s' "$upstream" | grep -c .)):" "${upstream:-  none}" "" \
            "Nightcap commits:" "${fork:-  none}"
    else
        echo "The previous release recorded no commit, so there is no change list."
    fi
}

merge_upstream() {
    local upstream count subject version next conflicts fork_head
    upstream=$(git rev-parse --short=8 upstream/main)
    fork_head=$(git rev-parse --short=8 HEAD)
    count=$(git rev-list --count HEAD..upstream/main)
    subject=$(git log -1 --format=%s upstream/main)
    log "merging $count upstream commits through $upstream ($subject)"
    if ! git -c merge.conflictStyle=diff3 merge -q --no-ff --no-edit -m "merge upstream main" upstream/main; then
        conflicts=$(git diff --name-only --diff-filter=U)
        if [ -z "$conflicts" ] || [ ! -f "$(git rev-parse --git-path MERGE_HEAD)" ]; then
            log "merge failed without a resolvable conflict"
            exit 1
        fi
        # Use the helper from the source checkout, not the incoming tree.
        python3 "$SYNC_REPO/tools/resolve-imports.py"
        conflicts=$(git diff --name-only --diff-filter=U)
        if [ -n "$conflicts" ] && [ "$conflicts" != yarn.lock ]; then
            if [ -f "$(git rev-parse --git-path MERGE_HEAD)" ]; then git merge --abort; fi
            log "conflicts: $conflicts"
            if [ -n "$conflicts" ]; then block_merge "conflicts: $conflicts"; fi
            printf '%s\n' "Merging loathers/main (through $upstream, $count commits) into $BRANCH conflicts in:" \
                "" "$conflicts" "" "The fork stays on its current release; nothing was published." \
                "Resolve the merge by hand on the Mac, push $BRANCH, and the next hourly sync releases it." \
                | notify "conflict-$fork_head-$(printf '%s' "$conflicts" | git hash-object --stdin | cut -c1-8)" \
                    "garbo upstream sync: merge conflict"
            exit 1
        fi
        # Two dependency changes: take upstream's lockfile and let yarn re-add ours.
        if [ "$conflicts" = yarn.lock ]; then
            git checkout -q --theirs yarn.lock
            git add yarn.lock
        fi
        git commit -q --no-edit
    fi
    if ! yarn install >"$STATE_DIR/build.log" 2>&1; then
        tail -n 60 "$STATE_DIR/build.log" | notify "install-$upstream" "garbo upstream sync: yarn install failed"
        exit 1
    fi
    version=$(node -p 'require("./packages/garbo/package.json").version')
    next=$(node -p 'const [, a, n] = process.argv[1].match(/^(.*nightcap\.)(\d+)$/); a + (+n + 1)' "$version")
    VERSION=$next UPSTREAM_SHA=$upstream COUNT=$count node <<'NODE'
const fs = require("fs");
const { VERSION, UPSTREAM_SHA, COUNT } = process.env;
const pkg = "packages/garbo/package.json";
fs.writeFileSync(pkg, fs.readFileSync(pkg, "utf8").replace(/"version": "[^"]+"/, `"version": "${VERSION}"`));
const date = new Date().toISOString().slice(0, 10);
const entry = `## ${VERSION} - ${date}\n\n- Bring in ${COUNT} upstream commit${COUNT === "1" ? "" : "s"} through loathers/garbage-collector@${UPSTREAM_SHA}.\n- No Nightcap change.\n\n`;
const log = fs.readFileSync("CHANGELOG.md", "utf8");
fs.writeFileSync("CHANGELOG.md", log.replace(/^# Changelog\n\n/, `# Changelog\n\n${entry}`));
NODE
    git add -A packages/garbo/package.json CHANGELOG.md yarn.lock .yarn/cache
    git commit -q -m "release nightcap.${next##*nightcap.}"
    if ! tools/deploy-nightcap.sh --build-only >"$STATE_DIR/build.log" 2>&1; then
        log "build failed; see $STATE_DIR/build.log"
        block_merge "validation failed; see $STATE_DIR/build.log"
        tail -n 60 "$STATE_DIR/build.log" | sed 's/\x1b\[[0-9;]*m//g' \
            | notify "build-$upstream" "garbo upstream sync: tests or build failed"
        exit 1
    fi
    rm -f "$STATE_DIR/blocked"
    if [ "$NO_PUSH" = 1 ]; then
        git update-ref refs/garbo-upstream-sync/verified HEAD
        log "verified $next; --no-push leaves remote and deployment unchanged"
        return 0
    fi
    git push -q fork "HEAD:refs/heads/$BRANCH"
    log "pushed $next"
}

main() {
    mkdir -p "$STATE_DIR"
    exec 9>"$STATE_DIR/lock"
    flock -n 9 || { log "another sync is running"; return 0; }
    cd "$(dirname "$0")/.."
    local repo worktree merge_key
    repo=$(git rev-parse --show-toplevel)
    worktree=$repo/.worktrees/upstream-sync
    if ! git diff --quiet HEAD; then
        log "local changes present; refusing to discard them"
        return 1
    fi
    if [ -f "$(git rev-parse --git-path MERGE_HEAD)" ]; then
        log "local merge in progress; finish it before syncing"
        return 1
    fi

    git fetch -q fork "$BRANCH"
    git fetch -q "$UPSTREAM" +main:refs/remotes/upstream/main
    if ! git merge-base --is-ancestor HEAD "fork/$BRANCH"; then
        log "unpublished local commits; publish or reconcile them before syncing"
        return 1
    fi
    if [ "$(git symbolic-ref --quiet --short HEAD || true)" != "$BRANCH" ]; then
        log "source checkout must be on $BRANCH; leaving it unchanged"
        return 1
    fi
    # Bring deployed tools forward without overwriting edits or untracked files.
    git merge --ff-only --quiet "fork/$BRANCH"
    merge_key=$(git rev-parse "fork/$BRANCH"):$(git rev-parse upstream/main)
    if [ "$RETRY_BLOCKED" != 1 ] && [ -f "$STATE_DIR/blocked" ] \
        && [ "$(head -n 1 "$STATE_DIR/blocked")" = "$merge_key" ]; then
        log "unchanged blocked merge; review $STATE_DIR/blocked or use --retry-blocked"
        return 1
    fi
    if [ -e "$worktree" ]; then
        log "existing sync worktree $worktree; inspect it before retrying"
        return 1
    fi
    mkdir -p "$repo/.worktrees"
    git worktree add -q --detach "$worktree" "fork/$BRANCH"
    export GARBO_BRANCH=$BRANCH
    # Only remove this run's disposable worktree, never the source checkout.
    SYNC_REPO=$repo
    SYNC_WORKTREE=$worktree
    trap 'cd "$SYNC_REPO"; git worktree remove --force "$SYNC_WORKTREE" || true' EXIT
    cd "$worktree"
    if ! git merge-base --is-ancestor upstream/main HEAD; then
        merge_upstream
    fi
    rm -f "$STATE_DIR/blocked"
    if [ "$NO_PUSH" = 1 ]; then
        log "sync $SYNC_VERSION verified; pushes and publication disabled"
        return 0
    fi
    # Keep the fork's main the same as upstream's (GitHub's "Sync fork").
    git push -q fork upstream/main:refs/heads/main || log "could not update the fork's main"

    local version deployed old_commit
    version=$(node -p 'require("./packages/garbo/package.json").version')
    deployed=$(deployed_version)
    old_commit=$(deployed_commit)
    if [ "$version" = "$deployed" ]; then
        log "up to date: $version"
        return 0
    fi
    log "publishing $version (nuada runs $deployed)"
    if GARBO_HOST=local tools/deploy-nightcap.sh >"$STATE_DIR/publish.log" 2>&1; then
        log "published $version"
        published_report "$version" "$deployed" "$old_commit" \
            | notify "published-$version" "garbo upstream sync: published $version"
    elif grep -q "account lease is active" "$STATE_DIR/publish.log"; then
        log "an account session is active; publishing next hour"
    else
        log "publish failed; see $STATE_DIR/publish.log"
        tail -n 60 "$STATE_DIR/publish.log" | sed 's/\x1b\[[0-9;]*m//g' \
            | notify "publish-$version" "garbo upstream sync: publishing $version failed"
        return 1
    fi
}

# One line, read whole before it runs: the reset above can rewrite this file.
{ main "$@"; exit $?; }
