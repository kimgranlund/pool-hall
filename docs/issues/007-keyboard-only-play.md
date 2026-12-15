# Keyboard-only play: call balls and pockets, place the cue ball

status: done
labels: controls, accessibility

Everything else has keys, but calling a ball and pocket (14.1, 8-ball, bank, one-pocket) and placing the cue
ball with ball in hand still need the mouse.

## Acceptance
- [x] Keys cycle the called ball and the called pocket when the game asks for a call.
- [x] With ball in hand, keys move the cue ball inside the allowed zone (Shift for fine steps), never onto another ball.
- [x] Every key is listed in the key-bindings table (issue 008) and the help shows it.
- [x] A browser test plays a called shot and a ball-in-hand placement with no mouse events.

## Done
B and O cycle the called ball and pocket, with "from your aim" as one stop; I J K L move the cue ball with ball in
hand. Both refuse while an option is pending or the rack is over, and the status line says what was called or
why nothing moved. The table takes keyboard focus (Tab reaches it). tests/browser/keyboard.test.js plays it with keys
alone. Not done: letters are matched by character, so I J K L and W A S D move on Dvorak and AZERTY.
