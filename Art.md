# Art direction

The character world uses one continuous rendering of the supplied blue sky image `static/dino_pngs/sky/Clouds 1/1.png`. The image is stretched across the full 7000px world track and shared geometrically between the 75px keyboard-header layer and the world sky below it, with the world portion offset so the two layers meet flush. The keyboard hint sits inside a white rounded panel for readability. The game world has no instructional banner across the top.

Dialogue boxes are built entirely in CSS using `static/dino_pngs/textboxes/text_box.png` only as a visual reference. Each box is a smaller white panel with a solid, thick dark-gray border, heavily rounded corners, and a centered white triangular tail with a dark-gray border and black shadow that points down toward the speaking character. The same border is applied to every dialogue slide. The panel stretches and wraps its contents so dialogue, controls, and referenced game images remain readable. Every dialogue box has a faster, visible breathing animation and a solid black offset shadow.

All visible website text is black and uses the supplied 8-bit Operator fonts from `static/dino_pngs/textboxes/8-bit-operator/`: regular weight for general copy and bold weight for titles, video-game names, and company names. Visualization SVG text inherits the same pixel font and black color.

The Glyphs visualization uses larger, readable company labels and a larger `Games ordered by total reviews` axis label. The company list displays `Extremely OK Games` without the former combined developer name. When a selected-game or comparison panel opens, it uses an opaque elevated layer above any rotated company labels so the details remain readable.

The floor is built from four stacked horizontal layers of the 48×48 top-left tile from `static/dino_pngs/desert/desert_tileset.png`: one layer provides the upper walking surface and three identical layers continue directly below it. A smooth black darkening gradient runs down the four layers, progressing from 0% darkness on the top layer through 60%, 80%, and 100% on the deepest layer. The remaining space through the bottom edge uses a dark brown underground-dirt background behind the tiles. All dinosaur sprite boxes are bottom-aligned to the top walking layer so characters visibly stand on the floor.

The player is a green T-rex and the quiz NPC is a blue T-rex. The seven visualization NPCs use, in order: orange brachiosaurus, green ankylosaurus, blue stegosaurus, orange triceratops, green parasaurolophus, blue spinosaurus, and orange raptor.

NPCs, including the quiz NPC, face the player: they use their default right-facing orientation when the player is to their right and flip horizontally when the player is to their left. The player flips horizontally while moving left and uses the default orientation while moving right.

The player uses a slow CSS breathing motion while idle and a short bob-and-tilt walking motion while controlled. NPCs and the quiz character continuously breathe. Speech bubbles, interactions, transitions, quiz mechanics, and visualization screens retain their existing presentation.

Hub-world NPC breathing is intentionally staggered with small per-character timing offsets rather than synchronized. All hub-world NPCs, including the quiz character, are 10% smaller than the player while remaining grounded on the same walking surface.

The hub map includes all seven pixel-art sprites from `static/dino_pngs/desert/desert_props.png`. Each prop type appears 6-10 times at deterministic randomized positions across the world, with varied pixel-preserving scale and bottoms aligned to the top ground tile. Props are decorative only and sit behind the player and NPCs.

The hub sky includes `static/dino_pngs/sky/sun_sunglasses.png` as a fixed pixel-art sun in the upper-right corner beneath the instruction header. It sits slightly above its original placement and uses 85% opacity so it blends into the sky while staying anchored to the viewport as the player moves across the world.

The hub map also includes 6-10 randomized palm trees and 6-10 randomized ferns from `static/dino_pngs/nature/palm_tree.png` and `static/dino_pngs/nature/fern.png`. Ferns are randomly scaled to 50%, 60%, or 70% of their base size, while palm trees are randomly scaled to 130%, 140%, or 150%. Both use a slight downward visual offset, 80% opacity, and background-layer placement so they sit firmly on the ground and blend into the scenery without affecting gameplay.

Four T-rex skull fossils from `static/dino_pngs/fossils/trex_skull.png` are scattered randomly across the hub. They use half of their previous 65%, 75%, or 85% scales so their visible footprint remains close to the small bush decorations. Two skulls face the opposite direction, and the skull artwork is offset to account for transparent padding so each visible fossil touches the ground. Fossils remain decorative only.

The underground dirt contains 4-7 randomized copies of each fossil asset: amber mosquito, ammonite, bone, ribcage, and tooth. These fossils use varied pixel-preserving scales, random rotations from 0–360°, and depths within the below-ground region. They are shifted upward by two dirt-tile layers while remaining below the first ground layer, and receive the same depth-based darkening gradient as the dirt tiles. Tooth fossils are rendered at one-tenth of their prior size. They remain non-interactive and do not alter the walking surface.


Visualization entry now uses a fast falling-page animation with three diminishing rebounds. After a 1.5-second pause, a half-size NPC and player jump into the lower-left corner, facing one another; the NPC settles first, then the player. Visualization dialogue appears only after both characters settle, with its white, gray-bordered, black-shadowed triangular tail extending farther left from the textbox. The tail uses a thicker dark-gray outer triangle and an oversized white inner triangle so the right-side connection remains flush and free of gray border or shadow. On exit, the player and NPC jump and fall out without fading, while the visualization content fades independently from the characters before the visualization pulls upward and returns control to the hub world.

The scatter and heatmap visualizations do not show a separate exit button. Only the first dialogue box in a visualization includes the “Press Space to continue” instruction; later dialogue remains uncluttered. Every dialogue sequence ends with a return instruction such as, “Once you're done looking, press Space to return,” with `Space` rendered as a keyboard key. The first Space after that final textbox dismisses it, and the second Space starts the standard visualization exit transition.

The quiz uses the same falling-screen, staged lower-left character entrance, character-safe screen fade, and pull-away exit timing as visualizations, but does not display an in-quiz dialogue textbox. The overworld quiz prompt reads, “You have learned a lot on your journey. How about we put that knowledge to the test!” followed by an `E` keyboard key prompt. The final Glyphs dialogue renders `Space` as a keyboard key.

Entering the Exploration screen uses the visualization falling-screen transition with only the player character jumping in. Exiting uses the same screen fade and pull-away transition with only the player jumping out. Exploration UI accents use a light orange palette instead of purple. Its selected Glyph now displays the full metric detail set used by Glyph selections: all five metrics, raw inputs, company, group, release date, and total reviews.

The Indie studios and repeat success visualization uses the same light orange accent family as Exploration for its indie cohort, headings, threshold controls, slider, and supporting panels. The quiz NPC's question-mark marker uses the same orange accent with a darker orange shadow.

The four Games per studio cohort labels are wrapped across two lines with extra spacing before their studio counts, preventing the long indie and successful non-indie labels from overlapping.

The quiz screen uses the same light orange accent as Exploration for its kicker, selected answer state, and submit button.
