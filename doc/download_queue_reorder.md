# Download queue reordering

## Goal

Let users decide the download order of games waiting in the queue, like Steam:
drag a queued row with the mouse, or use up/down arrows shown while a controller
is being used.

## Scope

- Applies only to the rows under **Queued** on the Downloads screen.
- The download that is currently running (or paused and still owning the queue
  head) keeps position 0 and cannot be moved.
- The **Completed** list is not reorderable.

## UX

### Mouse / touchpad

- A queued row can be dragged as a whole. A grip icon next to the position
  number and a `grab` cursor advertise the interaction.
- While dragging, the source row is dimmed and the row under the pointer shows
  an accent line on its top or bottom half, meaning "drop before" or "drop
  after".
- Dropping moves the item to that slot. Dropping outside the list cancels.

### Gamepad

- When the user is navigating with a controller (`body.gamepad-active`), each
  queued row shows two icon buttons: move up and move down.
- They are hidden otherwise, so mouse/keyboard users keep the compact row.
- The buttons are marked `aria-disabled` at the queue edges (first queued item
  cannot move up, last cannot move down) and stay focusable, so a controller
  keeps its place when an item reaches the top or bottom.
- Each press moves the item exactly one slot; the persisted order and the
  position numbers update immediately.

## Data flow

Frontend → `window.api.reorderDMQueueItem(appName, targetAppName, place)` →
backend `moveQueueItem`:

1. Reads the persisted `queue` array.
2. Rejects the move when the source is the queue head (`index <= 0`), the
   target is the head (`index < 1`), either app name is missing, or source and
   target are the same.
3. Removes the source, re-locates the target to avoid index shifts, inserts
   before/after it.
4. Persists the new order and broadcasts `changedDMQueueInformation`.
5. Running downloads are untouched: the head never moves and the loop reads the
   head on every step.

Using the target app name instead of an absolute index keeps the operation safe
when the queue changes between the drag start and the drop: if the target is
gone, nothing happens.

## Edge cases

- Dragging onto the running row: no drop handlers are attached to it.
- Dragging onto itself: ignored.
- Queue emptied by a cancel while dragging: the drop is a no-op.
- Duplicated `appName` entries are prevented by `addToQueue`, so the target
  lookup is unambiguous. Queues saved by older versions can still contain
  several `gog-redist` entries; they are deduplicated when the queue is read
  or reordered.

## Tests

- Backend unit tests (`downloadqueue.test.ts`): move up, move down, head is
  immutable, missing target is a no-op.
- E2E (`download_queue_reorder.spec.ts`): seed a queue through the test-only
  IPC hook, drag the last row above the first, then use the gamepad arrow
  buttons (with `gamepad-active` forced) to move it back down. Assert the
  rendered order and the persisted `download-manager.json`.
