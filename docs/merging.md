# Lanes and merging

Every change reaches `main` through a pull request from a `claude/<topic>` branch. The process is sized to the
change: each pull request declares a lane on a `Lane:` line in its body (outside code blocks and comments) (`.github/pull_request_template.md`),
and the merge gate (`tools/pr-gate.js`, run by `.github/workflows/pr-gate.yml`) decides from the lane, the changed
paths and the labels whether the pull request merges itself once CI is green.

## Lanes

| Lane | For | Before it merges |
|---|---|---|
| quick | copy, a value, a rename, a one-file fix | CI green; merges itself |
| standard | one module, view, input handler, test or doc | CI green; merges itself |
| deep | physics, the referee, shared types, CI's own checks, or anything you want a second reader on | a written plan in the PR, the independent review (the `reviewer` agent in `.claude/agents/reviewer.md`, given the diff, not your conclusions), findings fixed or answered, then the `reviewed` label; merges itself on green. The label counts only when added after the head's push (Kim's approval, below, says how it is dated), and the gate takes a stale one off |

Pick the smallest lane that fits. The gate raises a lane, never lowers it: touching a path in `DEEP_PATHS` makes the
pull request deep whatever it declares.

## What only Kim merges

The gate labels a pull request `needs Kim` and leaves auto-merge off when it touches a path in `KIM_PATHS`:

- the gate, CI, rulesets and the agents' own rules (`.github/`, `.claude/`, `AGENTS.md`, `CLAUDE.md`, `tools/pr-gate.js`,
  `tests/pr-gate.test.js`);
- dependencies and the type-check and lint settings (`package.json`, `package-lock.json`, `tsconfig.json`, `.oxlintrc.json`);
- anything that moves where saved shot links' balls stop, and the tests that guard it (`tests/fixtures/`,
  `tests/golden.test.js`, `tests/shotcode.test.js`, `tests/helpers.js`, `src/app/shotcode.js`);
- the coach's server and the test its deploy runs (`server/`, `tests/coachserver.test.js`): its limits are what strangers
  can spend, and its deploy holds the keys.

Anyone can add `needs Kim` by hand to hold a pull request. By convention only Kim removes it: the pull requests come
from Kim's account, so GitHub cannot tell a thread from Kim, and the gate is a convention the threads keep, not a
lock. The label stays after the held file leaves the pull request; Kim removes it. Run the `reviewer` agent on these
too, and add `reviewed`, before asking Kim. Once a held pull request carries both approvals the label no longer
holds it: to stop one, take `reviewed` or `kim-approved` off, or convert it to a draft, and say why. Never skip or
weaken a test to get a pull request green.

## Kim's approval (`kim-approved`)

A held pull request can merge itself once three things hold on its current head: the `reviewed` label, Kim's
`kim-approved` label, and green `verify` and `browser` checks. Neither label stands for the other.

Who adds `kim-approved` (Kim, 2026-12-24): Kim, on GitHub, or a Claude project thread that records an approval Kim
gave in the project, so Kim does not have to add it on GitHub. A thread adds it only when:

- Kim approved that pull request in the project: an option Kim picked on a decision card (a multiple-choice question
  in the project thread), or Kim's own message that names the pull request or clearly means it. The thread must hold
  that card or message itself, as Kim's own, copied by the server; a coordinator's or another thread's summary of
  what Kim said is not Kim's approval;
- the pull request is still the change Kim approved. After a push the gate takes the label off; the thread adds it
  again only if the push stayed inside what Kim approved (review findings, a CI fix, a rebase on `main`) and says so
  in the thread. A new concern or a wider change needs Kim's approval again;
- `reviewed` comes from the independent review, as for any held pull request. The approval never replaces it.

The thread comments on the pull request when it adds the label, naming the head commit and linking Kim's own card
or message in the project (not a relay of it), so GitHub keeps a record. Codex and other agents never add it. Any agent may take it off to stop a merge
it finds unsafe, and says why; the gate also takes it off when a push, reopen or base change comes after it.

| Pull request | Before (to 2026-12-23) | After this gate |
|---|---|---|
| quick, standard | CI green; merges itself | unchanged |
| deep | `reviewed` present, then merges itself on green | `reviewed` added after the head's push, then merges itself on green; `kim-approved` does not replace it |
| held (`needs Kim`, by path or by hand) | Kim merges by hand | `reviewed` + `kim-approved` + CI green on the head, then merges itself (or Kim merges by hand) |

The gate checks each approval against GitHub's record, not just the label's presence (`heldFaults` in
`tools/pr-gate.js`, fed by `.github/workflows/pr-gate.yml`):

- the label is on the pull request now, and its newest event (added or removed) added it;
- that event is later than the pull request's last change: the newest CI `pull_request` run on the head commit from
  this pull request's branch (another branch's run on a shared commit does not count), or a
  later force-push, reopen or change of base (a force-push back to an older commit would otherwise find that commit's
  old runs, and a new base brings commits neither approval saw). No such run means no approval;
- for `kim-approved`, that event's actor is `kimgranlund` as a user, and its record says it went through no GitHub App
  or through one in `APPROVAL_APPS` (only the Claude app, which project threads use). A record without the field does
  not count, and neither does a label added through the Codex connector or any other app;
- the newest GitHub Actions run of each required check on the head ended `success`.

A push takes both labels off. That removal runs only on the push's own gate run, which a later event can cancel, so
every gate run also takes off any approval label the record dates before the head. Removing either label, or any
change to the state, draft, base, head or labels while the gate decides, turns auto-merge off. Any read that fails
turns it off too.

What the gate cannot check, even with the label trusted:

- **That Kim approved.** The gate sees the Claude app, not the project conversation behind it, so it cannot tell a
  thread that recorded Kim's approval from one that did not, or from any other Claude session acting through the
  app. The rules above and the comment on the pull request are
  what keep that honest.
- **Which commit Kim read.** A label carries no commit. If an agent pushes while Kim reads the previous head and Kim
  then adds the label, or Kim approves one head in the project and a thread labels a later one, it counts for the
  new head. A thread that re-adds the label after a push is judging that the push stayed inside Kim's approval; the
  label's date records when the thread acted, not when Kim approved. A GitHub review (which records `commit_id`) would not have this gap.
- **Who wrote the review.** `reviewed` is dated against the head but its author is not checked: an agent can add it
  without running the `reviewer` agent. Reviewer independence is a rule the threads keep (AGENTS.md), not a lock.
  The review also does not cover fixes pushed after it unless `reviewed` is added again after them, which the dating
  enforces.
- **A hostile agent.** `main`'s ruleset requires no approving review, so any account that can merge can merge a green
  pull request by hand. The gate guards against mistakes and races, not against an agent that ignores the rules.

The gate's `GITHUB_TOKEN` can merge a change to `.github/workflows/`: it merged pull request 172, the first approved held
one that changed a workflow (2026-12-23). If GitHub ever refuses, auto-merge fails to enable, the gate run warns and
stays green (its summary still reads `auto`), and Kim merges that pull request by hand.

**Trusted by Kim's decision, with a known gap (Kim, 2026-12-23).** GitHub records the account and the app behind
each label, not the person. Kim on github.com and an agent using Kim's personal token (a `gh` login or a personal
access token) both show as `kimgranlund` with no app: pull requests 147 and 162 were opened that way by agents. So
the label cannot prove that Kim added it. Kim chose to trust it anyway (`TRUST_KIM_APPROVED = true` in
`tools/pr-gate.js`), over keeping manual merges or first moving the local agents off Kim's token. The rules on who
adds `kim-approved` (above, and AGENTS.md) are what cover that gap. Since 2026-12-24 the Claude app may add it too, so
the record never proves Kim's own hand: the app tells only that a Claude session, not Codex, added it. Moving every
agent onto a GitHub App would still shut out Codex and stray tokens, but no longer separates Claude from Kim. Turning trust off again is a change to a Kim path that Kim merges by hand.

The stronger GitHub-native route is identity separation: agents open pull requests as a machine account, and Kim
approves with a GitHub review, which GitHub ties to the head commit and lets a ruleset require. That needs a second
account and a change to how the agents connect to GitHub, so it is Kim's call.

## The gate

`node tools/pr-gate.js <pr.json> <files.tsv> <rules.json> <default-branch> [evidence.json]` prints one verdict:

- `auto`: enable auto-merge (squash); GitHub merges when `verify` and `browser` pass. In `ci.yml`, `browser` is green
  only when the browser suite and the design-system guide check, which run side by side, both are.
- `wait`: draft, deep without a `reviewed` dated after the head, a base branch other than `main`, a changed-file
  list read short, or `main` does not yet require CI (then auto-merge would merge before CI ran).
- `kim`: a `KIM_PATHS` change or the `needs Kim` label, without both approvals valid on the head (above); with them,
  and the label trusted, the verdict is `auto`.
- `error`: no `Lane:` line; auto-merge stays off and the gate check shows red until the body names one.

The workflow runs on `pull_request_target`, so for a pull request into `main` it and the gate script come from `main`,
and it never runs the pull request's code. It reads the pull request's live state, and runs again when CI finishes and
when someone turns auto-merge on, so a pull request marked ready right after a push is still judged on what it is now.
Auto-merge is pinned to the head commit the gate judged. If any step fails, the gate turns auto-merge off.
`tests/pr-gate.test.js` plants each case.

A merge made by auto-merge fires no workflows, not even CI's push run on `main`, and a CI run started by
`workflow_dispatch` fires none when it ends. `.github/workflows/main-ci.yml` therefore works from the runs it can see:
after a green CI or gate run on a pull request, after CI's push or hand-dispatched run on `main`, and about hourly as
the backstop, it looks at `main`'s head. When that commit has no CI run yet, it starts one, unless the pull request
already passed CI on the same code: its branch held all of `main` when it merged and its base was `main` throughout, so
the squash made the very tree its CI tested. Then it records that on the commit as the status
`CI (same code as its pull request)` and starts nothing. When the newest finished CI run on `main`'s head is red
(failed, timed out or failed to start) it opens one `needs Kim` issue for that commit, labelled `ci` and assigned to Kim, naming the
merged pull request and the run, once per commit (a closed issue is not filed again). A head whose CI runs were all
cancelled, twice or more, counts as red (a hung job). When the head is green it closes the open red-main issues.

## The public page

`.github/workflows/pages.yml` publishes the game, the write-up and the design system (`index.html`, `doc.html`, `icon.svg`, `social-preview.png`, `tokens.json`,
`src/`, CSS in `styles/`, and the pages in `design-system/` with the few docs, tools and tests they link to) to GitHub Pages from
`main`. The guide is at `/design-system/` on the site (Kim, 2026-12-31); its Markdown notes stay out, except the one a page links
to. `tests/site.test.js` runs the workflow's own assembly step and fails when a guide page names a file the site lacks (it reads
the source, so a computed file name escapes it). Auto-merges fire no push, so it runs after each CI on main run and after CI's runs on `main`,
and deploys `main`'s head only when CI has a green run on that commit, or the status above stands for one, and the page
does not already show it. A merge reaches the page within about two hours at worst. Pages must be on, with Source set to GitHub Actions (Settings,
Pages); a private repository can publish only on a paid GitHub plan.

The site's address is https://pool-hall.xyz/ (Kim, 2027-01-02), set as the custom domain in Settings, Pages; a workflow
deploy reads it there and needs no `CNAME` file. DNS is at Cloudflare, with the records set to DNS only so GitHub can
issue and renew the certificate. The old `kimgranlund.github.io/pool-hall/` address redirects. Browsers keep saved games, records and
settings per address, so moving the site again starts every player afresh.

## Pull requests

- One concern each, under about 300 changed lines of code (tests, fixtures, docs and the lockfile do not count).
- A pull request (not a draft) open more than 48 hours gets the `stale` label at the next daily run
  (`.github/workflows/stale.yml`): merge it, close it or split it.
- Don't stack dependent pull requests. Rebase on `main` before marking ready.
- The pull requests come from Kim's GitHub account, so a review request to Kim fails; assigning Kim is enough.

## Setup only Kim can do (done)

Done on 2026-12-16: auto-merge and branch deletion are on, and the `main` ruleset is active; the first quick pull
request after that proved the path end to end. Pages has been on, with Source set to GitHub Actions, since 2026-12-19.
The steps stay here for a fresh repository or a reset ruleset:

1. Settings, General, Pull Requests: keep **Allow squash merging** ticked, and tick **Allow auto-merge** and
   **Automatically delete head branches**.
2. Settings, Rules, Rulesets, New ruleset, **Import a ruleset**: choose `.github/rulesets/main.json`. Check that
   Enforcement status reads **Active**, then press **Create**. Importing only fills in the form. The ruleset then
   appears in the Rulesets list. Without it the gate answers `wait` for every pull request, so nothing merges itself.
3. Merge a throwaway quick pull request that merges itself, to prove the path end to end.
