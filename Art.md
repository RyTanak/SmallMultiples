# Art direction

The character world uses one continuous rendering of the supplied blue sky image `static/dino_pngs/sky/Clouds 1/1.png`. The image is stretched across the full 7000px world track and shared geometrically between the 75px keyboard-header layer and the world sky below it, with the world portion offset so the two layers meet flush. The keyboard hint sits inside a white rounded panel for readability. The game world has no instructional banner across the top.

Dialogue boxes are built entirely in CSS using `static/dino_pngs/textboxes/text_box.png` only as a visual reference. Each box is a smaller white panel with a solid, thick dark-gray border, heavily rounded corners, and a centered white triangular tail with a dark-gray border and black shadow that points down toward the speaking character. The same border is applied to every dialogue slide. The panel stretches and wraps its contents so dialogue, controls, and referenced game images remain readable. Every dialogue box has a faster, visible breathing animation and a solid black offset shadow.

All visible website text is black and uses the supplied 8-bit Operator fonts from `static/dino_pngs/textboxes/8-bit-operator/`: regular weight for general copy and bold weight for titles, video-game names, and company names. Visualization SVG text inherits the same pixel font and black color.

The Glyphs visualization uses larger, readable company labels and a larger `Games ordered by total reviews` axis label. The company list displays `Extremely OK Games` without the former combined developer name. When a selected-game or comparison panel opens, it uses an opaque elevated layer above any rotated company labels so the details remain readable.

The floor is built from six stacked horizontal layers of the 48×48 top-left tile from `static/dino_pngs/desert/desert_tileset.png`: one layer provides the upper walking surface and five identical layers continue directly below it to the bottom of the browser. The entire region from the first ground layer through the bottom edge uses a dark brown underground-dirt background behind the tiles. All dinosaur sprite boxes are bottom-aligned to the top walking layer so characters visibly stand on the floor.

The player is a green T-rex and the quiz NPC is a blue T-rex. The seven visualization NPCs use, in order: orange brachiosaurus, green ankylosaurus, blue stegosaurus, orange triceratops, green parasaurolophus, blue spinosaurus, and orange raptor.

NPCs, including the quiz NPC, face the player: they use their default right-facing orientation when the player is to their right and flip horizontally when the player is to their left. The player flips horizontally while moving left and uses the default orientation while moving right.

The player uses a slow CSS breathing motion while idle and a short bob-and-tilt walking motion while controlled. NPCs and the quiz character continuously breathe. Speech bubbles, interactions, transitions, quiz mechanics, and visualization screens retain their existing presentation.
