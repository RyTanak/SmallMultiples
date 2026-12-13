# Hand-Tracking Matching Quiz

## Scope

Replace the current one-question-at-a-time multiple-choice form with a matching quiz. Questions are displayed in a left column and answers in a right column. Preserve existing quiz transitions, the blue quiz NPC, pixel font, and light-orange accents (`#f97316`, `#ffedd5`).

The current matching pairs are:

| Question | Correct answer |
| --- | --- |
| Value of indie games compared with AAA games | Indie and AAA games provide a similar amount of Value |
| Largest owner share in most indie heatmap genres | Paid games under $20 |
| Share of positive reviews for indie and non-indie games | Both groups include games with high percentages of positive reviews. |

Use stable question and answer IDs rather than display text or array indexes.

## Proposed architecture

Create `src/lib/QuizMatching.svelte`; keep world navigation and transitions in `src/routes/+page.svelte`. The component owns item rendering, selection, connections, correctness state, SVG lines, camera controls, and the NPC result. Expose callbacks for completion and exploration navigation.

Create browser-only `src/lib/handTracking.ts` for camera/model lifecycle. It exposes camera start/stop, normalized cursor updates, tap events, and cleanup. Initialize it only from `onMount`; never access camera APIs during SSR.

## Vision pipeline

1. Request the front-facing camera with `getUserMedia` after camera activation.
2. Keep video hidden or unobtrusive and set `pointer-events: none`.
3. Use OpenCV.js for frame resizing, mirroring, cropping, color conversion, and coordinate mapping.
4. Run MediaPipe Hand Landmarker in video mode for one hand and 21 landmarks.
5. Use `INDEX_FINGER_TIP`, correcting for mirror and aspect-ratio crop.
6. Smooth coordinates and process frames with `requestAnimationFrame` without overlapping inference.
7. Stop the loop and media tracks when tracking is disabled or the quiz exits.

No frame may be uploaded without approval. Model asset location, OpenCV.js delivery, and local-versus-CDN deployment need confirmation.

## Cursor and tap

With a valid hand, render a hollow orange circle above the board. It must not intercept events, stay inside the board, and disappear when tracking is lost. Show camera/model/no-hand status text.

The proposed tap is a short index-finger forward/downward movement followed by a return, optionally using index-tip/thumb-tip distance. Named thresholds and a cooldown prevent a held finger from repeating. Mouse, touch, and keyboard remain usable when camera access fails.

## Matching interaction

Render semantic question and answer columns with an SVG overlay. Store links as `{ questionId, answerId }`; calculate endpoints from live element rectangles and update them with `ResizeObserver` and resize events.

- Cursor hovering a question or answer applies a light-orange highlight.
- Tapping a question selects it; tapping it again deselects it.
- A selected question remains light orange after the cursor leaves.
- A selected question has a pending orange line following the cursor toward answers.
- Tapping an answer with a selected question creates or replaces that question's link.
- Tapping an answer without a selected question preserves the requested selected-question/pending-line state; whether the answer should also highlight needs confirmation.
- Incorrect question/answer text becomes red after checking.

Completed links are solid light orange. Hovering a link makes it transparent and dashed and displays `Cut` beside the cursor. Use an invisible wider SVG hit target. Tapping the hovered link removes it and restores endpoint default styling, except for independently selected or incorrect states.

The proposed default is one-to-one matching: each question and answer has at most one completed link.

## Checking and NPC result

Replace per-question submit controls with a final `Check answers` action. Enable it only when all questions have links. It must work with camera, mouse, touch, and keyboard.

On check, compare answer IDs, mark incorrect endpoints red, preserve links, and show the result in the lower-left quiz NPC dialogue area.

All correct:

> All questions correct.  
> Press `Space` to move onto exploration

Render `Space` with the existing keyboard-style `<kbd>` element. Space starts the existing exploration transition.

Any incorrect:

> One or more questions incorrect.

Do not reveal correct answers automatically unless requested. The proposed behavior is to allow editing links and checking again; whether correct links lock and whether exploration is gated behind a perfect score needs confirmation.

## Accessibility and responsive behavior

- Use semantic buttons or equivalent controls for questions, answers, line cutting, camera enable/disable, and checking.
- Provide keyboard focus styles and a keyboard path from question to answer.
- Announce camera/tracking status and results with `aria-live`.
- Allow full completion without camera access.
- Respect reduced-motion preferences.
- Keep side-by-side columns on wide screens. On narrow screens use either horizontal scrolling or stacked columns with a visible connection overlay.

## Validation checklist

Test camera granted/denied/revoked, no-hand tracking loss, mirrored coordinates, aspect-ratio changes, held-finger debounce, selection/deselection, pending lines, line cutting, reconnecting, exact result text, Space navigation, keyboard/mouse/touch fallback, `npm run check`, and `npm run build`.

## Decisions needed

1. Must matching be strictly one-to-one? Yes, matching is strictly one-to-one. 
2. When reconnecting an already linked item, replace the old line immediately or require cutting it first? Replace immediatley. 
3. When tapping an answer without a selected question, do nothing or highlight the answer too? Highlight the answer too. The user can matching both ways question to answer or answer to question. 
4. After an incorrect check, may users retry; should correct pairs lock? Users may retry. Correct pairs are not locked. Correct pairs have the question's text color change to green.
5. Is exploration allowed after an incorrect result, or only after all answers are correct? Exploration is only allowed once the user gets all answers correct. 
6. Should camera video be hidden, a small preview, or a translucent full-board background? A small preview in the top left corner. 
7. Start camera automatically on quiz entry or only after `Enable camera`? Start it on quiz entry. The browser should ask if camera is allowed. If the users chooses not allowed. Have a button on the lower right corner "Retry Camera" for the browser to prompt the user again if camera is allowed. 
8. Track one hand with index finger only, or support other pointing configurations? One hand, index only. 
9. Should tap be pinch, forward poke, or whichever proves more reliable in testing? Forward poke.
10. May OpenCV.js and MediaPipe load from a CDN, or must both be bundled locally? Use CDN. 
11. Is browser-side OpenCV.js intended, or is an external OpenCV camera service expected? Only browser-side OpenCV is expected. 
12. Should mobile use horizontal scrolling or stacked columns? Stacked columns. 

## Additional decisions needed

13. **Answer-first matching:** When the user taps an unconnected answer without a selected question, should that answer become the selected item and should the pending line begin at the answer and follow the cursor toward the question column? Yes.

14. **Selected-item toggle:** If a selected answer or question is tapped again before it is connected, should it deselect and remove its pending line, matching the question-toggle behavior? Yes.

15. **Selecting connected items:** If the user taps an already connected question or answer, should it select that item for a replacement connection immediately, or should the user first hover and cut the existing line? Replace the connection immediately. 

16. **Replacement cleanup:** When replacing a connection, should the old line disappear immediately when the new endpoint is tapped, and should its former endpoint return to default styling even if it was highlighted? Yes to both.

17. **Connection direction:** When the user begins from an answer, should the new completed line and correctness logic be identical to a question-first connection, with only the interaction direction reversed? Yes. 

18. **Correct-result colors:** After checking, should a correct question's text become green while its matching answer and line remain light orange, or should the answer and line also become green? Only the question needs its text color changed.

19. **Incorrect-result colors:** For an incorrect pair, should both the question and answer text become red, and should the connecting line remain orange, become red, or use another treatment? Only the question needs its text color changed.

20. **Editing after checking:** While an incorrect result is displayed, should editing any connection immediately clear the old result message/red or green text, or should those result styles remain until `Check answers` is pressed again? The style should remain until Check answers, however if the user edits those connections they will return to their defualt styling.

21. **Question and answer order:** Should questions and answers remain in their current source order, or should one or both columns be shuffled each time the quiz opens? Keep the current question order, answers should be shuffled. However, the questions and answers column will remain consistent between reloads and new sessions. 

22. **Camera preview size:** What size should the top-left preview use (fixed pixel size, percentage of viewport, or responsive clamp), and should it be mirrored like the coordinate system? The preview should use a fixed pixel size. Does not need to be mirrored. 

23. **Camera preview layering:** Should the preview be inside the quiz card/board or fixed to the viewport's top-left corner, and should it remain visible while the NPC result is displayed? Fixed to the viewport's top left corner. Should remain visible at all times while the user is in the question. 

24. **Camera startup states:** While the camera/model is loading, should the quiz be usable with mouse/keyboard, and should the hollow cursor remain hidden until both camera and model are ready? The quiz should be useable while the camera is loading with mouse/keyboard, In fact the quiz should not be useable at with mouse and keyboard when it comes to matching questions and answers. The hollow cursor should be hidden while camera and model is loading. 

25. **Retry Camera behavior:** Should `Retry Camera` appear only after denial/error, or remain visible at all times? Should it stop an existing stream before requesting permission again? Remain visible at all times. It should stop the existing steam before requesting permission again.

26. **Final action placement:** Where should `Check answers` be placed in the stacked mobile layout and wide layout, and should the hand cursor be allowed to activate it like any other answer/control? Check answers should always be to the left of the Retry Camera button. This Check answers can be activatly with camera cursor or keyboard/mouse. 

27. **Space behavior:** Should the old `Press Space to return to the character world` instruction be removed entirely? Should Space do nothing before a perfect result, or should it still return to the world without advancing exploration? The press space to return should remain on the screen and be fully functional. It should still return to the world without advaning exploration. If all answers are correct and the npc says so, pressing space will then forward to exploration. Within exploration pressing space already brings user back to hub world. 

28. **Perfect-result timing:** Should the all-correct NPC message appear immediately after checking, or only after a short success animation/delay? Immediately.

29. **Incorrect-result persistence:** Should the incorrect NPC message remain while users edit connections, and should it disappear only after a successful check? It should disappear after the user edits one connection. 

30. **Mobile lines:** With stacked columns, should the SVG line connect the vertically separated columns directly, or should the mobile layout use a different visible connector style? connect the vertically separated columns directly.

31. **Keyboard matching:** For keyboard input, should activating a question/answer use Enter, Space, or both? When a connected item is focused, should a second activation replace its connection or cut it? Space, Second activation will replace its connection. 

32. **Accessibility wording:** Should the camera status and matching instructions use specific user-facing wording, or may implementation choose concise status text? use specific user-facing wording. 

## Final clarification questions

33. **Mouse/keyboard availability:** Decision 24 says the quiz is usable with mouse/keyboard while the camera loads, but also says matching questions and answers should not be usable with mouse/keyboard. Should mouse/keyboard be allowed only for `Check answers`, `Retry Camera`, and returning to the world, while matching requires the camera cursor? Yes.

34. **Camera failure fallback:** If the camera is denied, unavailable, or fails to load, should the user be blocked from matching entirely, or should a clearly labeled non-camera fallback eventually be allowed despite the restriction in question 33? If the camera fails, allow keyboard/mouse. 

35. **Keyboard Space conflict:** Decision 31 assigns Space to activate a focused question/answer, while decision 27 assigns Space to return to the world or advance to exploration. Should Space activate the focused matching item when focus is on an item, and perform world navigation only when focus is outside matching controls or when the NPC result is active? Yes 

36. **Return instruction placement:** Should `Press Space to return to the character world` remain visible throughout the quiz, including after an all-correct result, or should the NPC result replace it with the exploration instruction until the user advances? Remain visible throughout the quiz, including after an all-correct result.

37. **Deterministic answer shuffle:** Answers should be shuffled but remain consistent across reloads and new sessions. Should the answer order be a fixed hard-coded permutation, or should it be generated from a persisted seed in `localStorage`? If persisted, should clearing site data reset the order? Fixed hard-coded. 

38. **Preview dimensions:** What exact fixed width and height should the top-left camera preview use, in pixels? Should it have a border, rounded corners, label, or status badge? It does not need any styling, just a size you think is good, we'll iterate on this after testing. 

39. **Preview overlap:** If the fixed top-left preview overlaps a question or other control, should the quiz board reserve space for it, or may the preview cover the board content? the quiz board reserve space for it.

40. **Camera status wording:** Please provide the exact user-facing text for camera loading, camera active/tracking, no hand detected, permission denied, model load failure, and camera retry states. The short descirptions used in this question is good enough for the user-facing text. 

41. **Matching instructions:** Please provide the exact instructional text shown on the quiz screen for selecting an item, making a forward poke, cutting a line, and checking answers, or confirm that no instructions should be added. "Match the questions to their answers, poke the screen with index finger to select."

42. **Status color reset:** After editing one connection following a check, should only the edited question's green/red text reset, or should the edited question and its answer both reset even though only question text receives result colors? Only the edited quesiton be reset.  

43. **Incorrect result and links:** When a submitted pair is incorrect, should its line remain solid light orange exactly like a correct line, or should incorrect links receive a distinct visual treatment? It should reamin the solid light orange. 

44. **Check answers while incorrect:** After an incorrect check, should `Check answers` remain enabled immediately for another submission, or should the user be required to edit a connection before checking again? Should be enabled immediately. 

45. **Final NPC placement:** Should the result textbox use the existing lower-left quiz NPC character stage, and should its exact text wrap/width follow the existing visualization dialogue styling? Yes follow the conventions already set. 

## Final state clarifications

46. **Space instruction conflict:** The existing instruction says `Press Space to return to the character world`, but after an all-correct check you specified that Space advances to exploration. Should the visible instruction change to `Press Space to move onto exploration` only after the perfect result, or should the original return wording remain even though Space advances to exploration? Original wording should remain. The NPC will say "Press space to move onto exploration" in its textbox. 

47. **Perfect-result editing:** After all answers are correct and the NPC displays the success message, should question/answer connections remain editable, or should the matching board become locked until Space advances to exploration? Should stil be editable. 

48. **Perfect-result recheck:** If the board remains editable after a perfect result and the user changes a connection, should the success message be removed and Space return to its normal character-world behavior until the next successful check? Yes. 

49. **Camera retry while active:** If `Retry Camera` is activated while tracking is currently working, should the hollow cursor and tracking status disappear immediately while the browser permission request is pending? Yes
