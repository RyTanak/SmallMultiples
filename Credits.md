# Acknowledgements / Credits

## Purpose

Add a movie-style acknowledgements sequence that plays after the player exits the exploration experience. This document defines the visual design, content, interaction, timing, and integration behavior for the implementation.

## Entry and exit flow

1. The player presses `Space` while in exploration to exit.
2. The existing exploration exit transition plays first.
3. After that transition finishes, the application enters the acknowledgements sequence instead of immediately returning to the hub world.
4. The acknowledgements begin on a completely black screen.
5. The credits text slowly scrolls upward from below the viewport, like film credits.
6. When the final sentence, `for your feedback and encouragement.`, reaches the vertical center of the screen, the scroll pauses for one second.
7. After the one-second pause, the existing transition used when players exit exploration plays to return to the hub world.
8. Pressing `Space` at any point during the acknowledgements skips the remaining credits and returns to the hub world through that same existing transition.

The acknowledgements sequence must not begin until the exploration exit transition has completed. The hub world must not be visible behind the acknowledgements.

## Visual design

- Background: pure black (`#000000`) for the entire acknowledgements viewport.
- Text color: white (`#ffffff`).
- Font family: `Helvetica Neue`, with a sensible sans-serif fallback if it is unavailable.
- Alignment: all acknowledgements content is horizontally centered.
- Scroll direction: bottom to top.
- Scroll behavior: slow, continuous, and readable; text enters from below the viewport and leaves above it.
- The screen starts with no visible credit text; the first content gradually moves into view from the bottom.
- No game-world background, sprite, chart, or other hub/exploration UI should show through the credits.

## Skip instruction

Display `Press Space to Skip` in the top-left corner throughout the acknowledgements sequence.

- The instruction is white and legible against the black background.
- `Space` must be styled as a keyboard key using the project’s existing keyboard-key treatment where possible.
- The instruction is a fixed overlay and does not scroll with the credits.
- Pressing the space bar should skip the credits regardless of the current scroll position or whether the final one-second pause has started.

## Typography hierarchy

- `The Pixelation Age` is the title. It is bold and substantially larger than all other text.
- Contributor names and category headings marked **bold** below are bold.
- All other credit text uses the regular weight.
- Each contributor/category block should have enough vertical spacing to remain visually distinct while scrolling.
- The exact font sizes, line heights, block spacing, and scroll duration remain implementation decisions unless clarified in the open questions below.

## Credit content and order

Render the following content in exactly this order. Preserve capitalization, punctuation, and wording.

### Title

**The Pixelation Age**

### Attribution

by Team Small Multiples

### Eric Xiao

**Eric Xiao**

Glyphs  
Map  
Camera  
Quiz  
Animations

### Carl Gross

**Carl Gross**

Parallel coords  
Price bands  
Genre split  
Repeated success  
Exploration  
Base movement  
NPC interaction  
Animations

### Ryota Tanaka

**Ryota Tanaka**

Hexbin/Scatterplot  
Heatmap  
Some quiz questions  
Animations

### Dataset

**Dataset**

Steam Games Dataset 2025 by Artemiy Ermilov

### Sprites

**Sprites**

Free Pixel Dinosaur Sprites by reodesuxz  
Tiny Biomes: Dessert by Aldrin572  
Free Sky Backgrounds by Free Game Assets Team  
Sun Wearing Sunglasses by Aisiiyan

### A special thanks to...

**A special thanks to...**

Our classmates  
TA Marko Krstulovic  
Professor Qianwen Wang

### Closing sentence

for your feedback and encouragement.

## Interaction and state requirements

- The acknowledgements sequence should have a distinct application state so that exploration input, chart input, and hub-world input do not remain active underneath it.
- Space handling must be debounced so one key press produces one skip/exit action rather than repeated exits from key repeat.
- The skip path and the natural-completion path must both clean up the credits animation/timer before starting the hub-world transition.
- Re-entering acknowledgements should restart the scroll from the beginning rather than resume a previous position.
- If the user skips during the final one-second pause, return immediately through the existing hub-world transition; do not wait for the pause to finish.

## Transition integration

Use the existing exploration exit transition for both:

- the transition into the acknowledgements sequence after exploration is exited; and
- the transition out of acknowledgements back to the hub world.

The implementation should preserve the current transition’s direction, duration, layering, and cleanup behavior. The credits should be inserted as a full-screen phase between the completed exploration exit animation and the final return-to-hub transition, rather than duplicating or replacing the existing transition implementation.

## Accessibility and resilience

- Keep the skip instruction visible for the full duration of the credits.
- Ensure the text remains readable on the project’s supported viewport sizes.
- Avoid relying on hover, pointer movement, or audio to understand or skip the sequence.
- Respect reduced-motion preferences if the project already supports them; the exact reduced-motion behavior is still to be decided.
- The sequence must not prevent the player from returning to the hub if the font fails to load or the viewport changes during playback.

## Open Questions

1. What exact scroll duration or pixels-per-second speed should the credits use? Start by making the credits last 15secs. We can iterate on this. 
2. What viewport-relative font sizes should be used for the title, headings, body text, and skip instruction? Title should display in 1 line on a typical 16x9 laptop screen. Exact sizes can be iterated on. 
3. Should `by Team Small Multiples` be regular weight, italic, or styled another way? Regular weight.
4. Should the title and each credit block have fixed spacing, or should spacing scale with viewport height? Make it fixed. 
5. Should the credits be vertically centered as a single content column, or should the title begin at a specific distance below the bottom edge? The credits should be vertically centerd on a single content column. Intially the credits should be a pure black screen. The title will appear in the center pause for 0.5 secs. It and the remaining credits will scroll up. 
6. What should happen when the user presses `Space` during the initial exploration exit transition: should that press be ignored, queued to skip the credits, or treated only after the credits state begins? Be ignored. 
7. What exact existing transition function/state should own the return from acknowledgements to the hub world? The same one that currently exits the user from exploration. 
8. Should the natural completion wait one second after the final sentence’s baseline, bounding box, or visual center reaches the viewport center? visual center reaches the viewport center.
9. Should pressing `Space` during the final one-second pause skip the pause immediately, or should it still play a shortened transition delay? play a shortened transition delay
10. What reduced-motion behavior is desired: instant full credits, a slower/faded sequence, or immediate return to the hub? a slower/faded sequence
11. Should browser focus be moved to the credits container when the sequence starts, and should focus be restored when the hub world returns? Yes to both 
12. Should the acknowledgements be shown every time exploration is exited, or only once per application/session? Everytime. 
13. Should the scroll pause or restart when the browser tab becomes hidden and visible again? Credits will always scroll even if the tab is hidden. 
14. Is the spelling and capitalization of every supplied credit line final, including `Hexbin/Scatterplot`, `Some quiz questions`, and the contributor/asset names? Yes 

### Follow-up Questions

15. Does the 15-second duration include the title’s 0.5-second center pause, or should the scroll itself last 15 seconds in addition to that pause? Include the 0.5 sec pause.
16. How should the title enter the center of the initial black screen: fade in, move upward into place, or appear immediately after the black hold? Appear immdeiately. 
17. After the title’s 0.5-second pause, should the title remain at the same size while scrolling, or should it scale down to match the rest of the credits? It should remain the same size while scrolling. 
18. What exact shortened transition duration should be used when Space is pressed during the final one-second pause? Up to you. 
19. For reduced motion, what slower speed and fade treatment should be used, and should the one-second final pause remain unchanged? Up to you. 
20. When focus returns to the hub world, which existing element should receive focus: the game container, player character, current interactive control, or another specific element? Make it appear exactly like how the screen looked before player enters quiz. 
21. What should happen if the viewport is too short to display the centered title and its surrounding spacing without overlap with the skip instruction? Skip instuction will be in front of the credits. 
22. Should the fixed spacing be specified in pixels, rem units, or another fixed CSS unit? Rem units. 
23. Should the credits use a CSS animation or a JavaScript/requestAnimationFrame animation so the requirement to continue scrolling while the tab is hidden can be enforced? CSS animation. 
24. Should the skip instruction use the existing `<kbd>` styling exactly, or may it receive credits-specific sizing and positioning adjustments?  The existing styling. 
25. Should the credits container capture all keyboard input while active, or should browser/system shortcuts remain available? Captures all keybaord inputs. 
### Follow-up Questions 2

26. When returning to the pre-quiz appearance, should the player return to the exact hub-world camera/scroll position and interaction state from before quiz entry, or only to the same visual screen layout? the exact hub-world camera/scroll position and interaction state from before quiz entry
27. Since the title appears immediately on the initial black screen, should it remain visible for exactly 0.5 seconds before the 15-second total sequence clock begins, or is the 0.5-second pause included in the 15 seconds as specified above? 0.5-second pause included in the 15 seconds as specified above
28. Should the 15-second CSS animation use a fixed `15s` duration at every viewport size, or should it scale for unusually small or large screens while targeting 15 seconds on a typical laptop? Fixed 15s
29. When reduced motion is enabled, should the slower/faded sequence still honor the same 15-second total duration, or may it take longer? it can take longer
30. Should the credits use an `aria-live` announcement or other screen-reader text, given that keyboard focus is captured while the sequence is active? can use aria live 
31. If a key other than Space is pressed while credits are active, should it be fully consumed with no visible effect, including preventing browser find/scroll shortcuts where possible? Yes
32. Should the skip transition use the normal existing transition duration unless the user skips during the final pause, where a shortened duration applies? Yes
