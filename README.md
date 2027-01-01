# Ripple Rogue

**One stone, seven skies. The lake remembers every fall.**

Ripple Rogue is a stone skipping game with a roguelite heart, painted in ink. Pull back, let go, and keep one stone alive across a moonlit lake full of ink blots. Every skip carries it farther. Every hard hit splashes ink across the screen. When the stone finally sinks, you keep the ink you gathered and come back stronger.

Play in your browser: https://kasai-kitsune.github.io/ripple-rogue/

No install, no account, no coin, no clock. It works with mouse or touch on a phone, tablet or desktop.

## How to Play

1. **Aim.** Press and drag anywhere on the lake, usually back, down and left, then let go. A dotted arc shows where the stone will fly. A longer pull gives more power. Drag more downward for a higher arc; keep it low for a fast, flat throw.
2. **Skip.** While the stone is in the air, tap (click or touch) right as it reaches the water. A coral ring closes in on the water where the stone will land. When a soft tick sounds, the perfect window is open for a split second. Tap then for a **perfect skip**.
3. **Keep it alive.** You start with five points of buoyancy. A normal skip costs one point. A perfect skip gives a little back, sends a shockwave and adds speed. When buoyancy is gone, only a perfect skip can save the stone.
4. **Draft an upgrade.** Every 30 seconds of flight ends a wave. Pick one of up to three ink upgrades: Red Ink for damage, Blue Ink for air and control, Gold Ink for cleaner skipping.
5. **Spend your ink.** Broken blots drop ink. Ink is saved as you earn it, so it stays with you even if a run ends early. Take it to the Ink Shop on the desk between runs for new stone cores, brush trails and bestiary pages.

**How to play** opens by itself on your first visit. You can open it again at any time from the desk.

**Keyboard:** **Space** throws the stone and skips. **1–3** picks an ink during a draft. **Tab** or the **arrow keys** move between controls, **Enter** confirms, and **Esc** pauses or goes back. Sound, music and calm mode can be switched on the desk or in the pause menu. **Options** on the desk holds the volume controls and the reset button. Calm mode removes flashes, screen shake and pulsing.

## The Objective

Throw the stone as far as you can. Distance is counted in **ken**, shown at the top of the screen and on the end sheet.

The run ends when the stone sinks. It can happen in four ways:

* It comes down too steep (steeper than 45 degrees).
* It is too slow to rise.
* Its buoyancy is spent.
* A kraken takes it.

At the end you see your distance, perfect skips, best chain, blots cleared, wave reached and ink gathered. Ink is banked the moment you earn it, so all ink stays with you for the next run. The pause sheet also shows the inks you have kept so far, and the **Records** tab on the desk keeps your best distance, best wave, total runs, perfect skips, blots cleared, Leviathan kills, kills by blot and your last few runs.

The **Leviathan** wakes after five minutes of flight, then again every five minutes. It is a huge spine beneath the water. Skip off its back to crack it. Perfect skips break it faster. While it is awake it stirs the current, which pushes the stone left or right.

## Tips

* **Watch the coral ring, not the stone.** The ring closes in where the stone will land. Tap on the tick, which sounds when the perfect window opens in the last split second of the fall. A tap that is too early does nothing.
* **Keep your speed up.** The lake punishes tired throws. Come down steeper than 45 degrees, or too slowly, and the stone sinks. Perfect skips add speed instead of taking it away.
* **A chain is worth more than a single perfect skip.** Each perfect skip in a row rings the next note up a six-note climb, then the climb repeats. Each link in the chain also makes the next shockwave bigger and stronger, up to 56% more at a chain of nine or higher. The chain shows beside the stone and resets after a normal skip.
* **Aim for drifters when your buoyancy is low.** Bouncing off a drifter gives back buoyancy and lifts the stone.
* **When the stone glows red, you are down to your last point of buoyancy.** Skip perfectly to refill it. A normal skip at zero buoyancy sinks the stone. Red edges around the screen and a red ring on the stone warn you.
* **Hit leapers at the top of their jump.** A critical hit breaks them, bounces you and gives back buoyancy. A late hit costs buoyancy.
* **Strike krakens from above while falling.** The stone bounces off them. A slow stone gets pulled in and kept.
* **Break splatters early.** They spit ink at where your stone is going. A drop costs speed and one buoyancy.
* **Let weeds drop, or wear them down with shockwaves.** A raised weed costs buoyancy on contact.
* **Brushes change how your trail looks. Stone cores change how the stone flies.** Each core trades speed, lift, shockwave or perfect timing in a different way. Lift controls how high the stone hops.
* **Ink carries over.** If a run goes badly, the ink still counts. Spend it, then take the stone again.

## The Lake

The lake is home to ink blots, each with its own habit:

* **Drifters** are small drops on the surface. Hit them for lift, buoyancy and ink.
* **Weeds** are tall ink reeds that rise and fall from the water. They hurt to touch while raised.
* **Krakens** pull nearby stones toward them. Come down on them from above with speed.
* **Leapers** burst up ahead of the stone. Break them at the top of their rise.
* **Splatters** sit still and spit ink drops at your stone. Break them before they get a shot away.
* **The Leviathan** is the great spine in the water. It surfaces every five minutes and brings a shifting current.

Every entry in the Bestiary on the desk has a small ink drawing, a haiku and a page of lore. A blot's page unlocks once you have cleared that blot at least once. The Leviathan page unlocks after your first Leviathan kill. Once a page is unlocked, buy it with ink to read its lore.

## Art and Sound

Ripple Rogue is styled as a **sumi-e ink-wash painting at night**. A near-black sky of deep indigo and charcoal sits over a still lake. A pale moon lays a broken path on the water. Layered mountain ridges fade into mist, dark torii gates carry small lamps, and fireflies and thin fog drift past.

The screens feel like objects on a desk: a warm wooden surface with a brush and inkstone, a cream washi paper scroll with wooden rollers and a red seal stamp, and wax seals on the end sheet. The palette is mostly ink and paper, with one sharp vermilion accent. Type is set in a classic mincho serif.

Every mark is painted live by the game itself. There are no image files. The fonts are bundled with the game, so it loads nothing from outside. Ripples, brush trails, shockwaves, enemy silhouettes, ink splats and the scroll are all drawn in the moment. Each impact throws ink across the view and moves the camera. When a run ends, a few stains soak into the scroll on your desk and stay there, so the scroll slowly records where your runs fell.

Sound is built the same way, with no audio files: a slow drone, sparse taiko drums, and a plucked koto-like melody in a dark Japanese pentatonic scale. Each perfect skip rings the next note up a short six-note climb. Big hits hush the music for a beat so the splash comes through.

## Playing Locally

The game is a static page with no build step and no dependencies. To run it from a folder, serve the folder with any static file server and open the address it prints, or just use the online link above.
