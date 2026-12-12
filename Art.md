# Art direction

The character world uses one continuous rendering of the supplied blue sky image `static/dino_pngs/sky/Clouds 1/1.png`. The image is stretched across the full 7000px world track and shared geometrically between the 75px keyboard-header layer and the world sky below it, with the world portion offset so the two layers meet flush. The keyboard hint sits inside a white rounded panel for readability. The game world has no instructional banner across the top.

Dialogue boxes are built entirely in CSS using `static/dino_pngs/textboxes/text_box.png` only as a visual reference. Each box is a smaller white panel with a solid, thick dark-gray border, heavily rounded corners, and a centered white triangular tail with a dark-gray border and black shadow that points down toward the speaking character. The same border is applied to every dialogue slide. The panel stretches and wraps its contents so dialogue, controls, and referenced game images remain readable. Every dialogue box has a faster, visible breathing animation and a solid black offset shadow.

All visible website text is black and uses the supplied 8-bit Operator fonts from `static/dino_pngs/textboxes/8-bit-operator/`: regular weight for general copy and bold weight for titles, video-game names, and company names. Visualization SVG text inherits the same pixel font and black color.

The Glyphs visualization uses larger, readable company labels and a larger `Games ordered by total reviews` axis label. The company list displays `Extremely OK Games` without the former combined developer name. When a selected-game or comparison panel opens, it uses an opaque elevated layer above any rotated company labels so the details remain readable.

The floor is built from six stacked horizontal layers of the 48×48 top-left tile from `static/dino_pngs/desert/desert_tileset.png`: one layer provides the upper walking surface and five identical layers continue directly below it to the bottom of the browser. The entire region from the first ground layer through the bottom edge uses a dark brown underground-dirt background behind the tiles. All dinosaur sprite boxes are bottom-aligned to the top walking layer so characters visibly stand on the floor.

The player is a green T-rex and the quiz NPC is a blue T-rex. The seven visualization NPCs use, in order: orange brachiosaurus, green ankylosaurus, blue stegosaurus, orange triceratops, green parasaurolophus, blue spinosaurus, and orange raptor.

NPCs, including the quiz NPC, face the player: they use their default right-facing orientation when the player is to their right and flip horizontally when the player is to their left. The player flips horizontally while moving left and uses the default orientation while moving right.

The player uses a slow CSS breathing motion while idle and a short bob-and-tilt walking motion while controlled. NPCs and the quiz character continuously breathe. Speech bubbles, interactions, transitions, quiz mechanics, and visualization screens retain their existing presentation.

Hub-world NPC breathing is intentionally staggered with small per-character timing offsets rather than synchronized. All hub-world NPCs, including the quiz character, are 10% smaller than the player while remaining grounded on the same walking surface.

Visualization entry now uses a fast falling-page animation with three diminishing rebounds. After a 1.5-second pause, a half-size NPC and player jump into the lower-left corner, facing one another; the NPC settles first, then the player. Visualization dialogue appears only after both characters settle, with its white, gray-bordered, black-shadowed triangular tail extending farther left from the textbox. The tail uses a thicker dark-gray outer triangle and an oversized white inner triangle so the right-side connection remains flush and free of gray border or shadow. On exit, the player and NPC jump and fall out without fading, while the visualization content fades independently from the characters before the visualization pulls upward and returns control to the hub world.

The quiz uses the same falling-screen, staged lower-left character entrance, character-safe screen fade, and pull-away exit timing as visualizations, but does not display an in-quiz dialogue textbox. The overworld quiz prompt reads, “You have learned a lot on your journey. How about we put that knowledge to the test!” followed by an `E` keyboard key prompt. The final Glyphs dialogue renders `Space` as a keyboard key.
