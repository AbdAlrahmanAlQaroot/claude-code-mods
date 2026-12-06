# rules-guard

A Claude Code plugin that blocks risky or against-policy actions before they run, and tells Claude what to do instead.

It hooks Bash, Write, Edit and MCP tool calls. When a rule trips, the call is denied with a short message that names the rule, the problem, the exact place, and the fix.

## Rules

On by default:

- `protected-push`: no `git push` to a protected branch, including bare pushes from one and `--all` / `--mirror`.
- `force-push`: no plain `--force` or `+refspec` pushes. `--force-with-lease` is allowed.
- `ai-attribution`: no `Co-Authored-By` trailers or "generated with" lines for Claude or Anthropic in commits, PR text or files.
- `prod-access`: no `kubectl` or `aws` call whose context, profile or cluster matches the prod pattern. Local commands such as `kubectl config` and `aws sso` still pass.

Off by default:

- `code-comments`: blocks Write/Edit changes that add comments to source files in a git repo. Directives such as `@ts-ignore` and shebangs are ignored.
- `test-files`: blocks commits that include test files, except in the repo roots you list.
- `pr-test-plan`: blocks PR descriptions with a "Test plan" heading.
- `pr-format`: blocks PR descriptions over 20 lines or with prose paragraphs. Release PRs titled `RELEASE` are exempt.
- `slack-send`: blocks MCP tools that send, schedule or post Slack messages. Drafts and reads pass.
- `liquibase-author`: blocks Liquibase changesets whose author is not the one you set. Off while the author is empty.
- `vpn-down`: blocks `kubectl` while your VPN check command fails. Off while the command is empty.

If the guard itself errors while checking a risky command, the call is held and Claude is told to retry once.

## Install

Add the marketplace that lists this plugin, then install it:

```
/plugin marketplace add AbdAlrahmanAlQaroot/claude-code-mods
/plugin install rules-guard@claude-code-mods
```

To try it from a local checkout, point a marketplace at the folder:

```json
{
  "name": "local",
  "owner": { "name": "you" },
  "plugins": [{ "name": "rules-guard", "source": "./rules-guard" }]
}
```

## Options

Set these when you enable the plugin (`claude plugin configure rules-guard`).

- `protectedBranches` (default `main,master`): comma-separated branches nobody pushes to.
- `blockProtectedPush` (default `true`)
- `blockForcePush` (default `true`)
- `blockAiAttribution` (default `true`)
- `blockCodeComments` (default `false`)
- `blockTestFiles` (default `false`)
- `testFilesAllowed` (default empty): comma-separated absolute repo roots where test files may be committed.
- `blockPrTestPlan` (default `false`)
- `blockPrProse` (default `false`)
- `blockSlackSend` (default `false`)
- `liquibaseAuthor` (default empty): the only allowed changeset author. Empty disables the rule.
- `prodPattern` (default `prod`): case-insensitive regex matched against kube contexts, AWS profiles and EKS cluster names.
- `vpnCheckCommand` (default empty): shell command that exits 0 when the VPN is up, for example `pgrep -x openvpn`. Empty disables the check.

## Example block message

```
rules-guard · protected-push · use-instead
Problem: pushing to main directly is not allowed (branch + PR only).
Where: git push origin main (in ~/projects/app)
Fix: push a feature branch (git push -u origin <feature-branch>) and open a PR into main.
Ask the user: only when a direct push is truly needed; they push it themselves. Do not work around this block.
```

## Develop

```
claude plugin validate .
claude plugin test .
```

Tests live in `tests/` and run with the Claude Code test kit.

## License

MIT. See `LICENSE`.

## Privacy

See [PRIVACY.md](PRIVACY.md).
