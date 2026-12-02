# Whysly landing page: design direction

Reading this as: a product landing page for people who run client, team and multilingual calls on Windows, in a dark, atmospheric style built around the Whysly logo's violet sound-wave. Dial: ENERGY 3 / RHYTHM 2 / MOTION 2.

## Owner overrides (recorded under antislop R-37)

The owner asked for these explicitly; they collide with named antislop patterns and are kept by the owner's choice:

- Glow background behind the hero (R-01, "colored glow background"): kept. It is a generated image (Higgsfield, Z Image) of violet and blue light, matching the logo.
- Floating 3D decoration with looping motion (R-19, R-22): kept. Four objects tied to the product (sound-wave bars from the logo, chat bubble, keycap, microphone), generated with Higgsfield and cut out to transparent WebP. The motion stops under `prefers-reduced-motion`.
- The "Listening to your meeting" pill above the headline (R-09): kept from the previous design.

## Palette

Black background, white text, muted greys for secondary copy, and the logo's violet (`#8B5CF6`, lilac `#C4B5FD`) with the app's blue (`#2563EB`) as light and accents. Green only for the yearly saving.

## Typography

Schibsted Grotesk for everything: a grotesk with more character than the default system sans, set tight and heavy for headlines.

## Motion

- Floating objects drift slowly (6.8 to 9 s cycles).
- Buttons fill from the bottom on hover: white buttons fill black, dark buttons fill white.
- All of it is switched off by `prefers-reduced-motion`.

## Content rules (unchanged)

- Product shots are real captures of the Whysly app, taken from the recorded demo.
- Numbers are measured in the recorded demo or are counts from the project (language packs, note languages), and the page says so.
- No pricing: Whysly is free and open source. No claims about joining meetings on its own; it runs next to the call on the user's computer.
