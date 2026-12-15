# Check that a copied shot link replays in a new tab

status: needs Kim (device check)
labels: check, replay

Copy link (right panel, under Replay) puts a `#shot-` link on the clipboard. Opening it in a fresh tab should
replay the same shot and end on the same table.

## Acceptance
- [ ] On the published page, play a shot, press Copy link, open the link in a new tab: the shot replays and ends where it ended.
