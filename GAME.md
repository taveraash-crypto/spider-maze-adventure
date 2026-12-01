# Spider Maze Adventure

The preview is already running. For a local checkout, install dependencies with
`pnpm install`, then run `pnpm dev`. Create a production build with `pnpm build`.

Hard is the only difficulty. Choose Start Game. Move using WASD, arrows, or the mobile
direction pad. Movement continues until a wall; turns can be queued.
Catch five orbs and reach the marked exit on every level. Escape pauses the game.
Orbs are visible for roughly 8–15 seconds, hide for 1.3 seconds, then reappear
on reachable paths 5–18 walking steps away where possible. An amber orb is about
to vanish; its ring shows remaining visible time. Hidden orbs cannot be collected.
Only uncaught orbs relocate. Your five-catch progress never resets when they hide.
Press Space or tap the Jump button to leap two tiles in your chosen direction.
Jumps clear a wall or enemy but require an open landing tile. You are safe while
airborne, not on landing. Jumps are unlimited, with no cooldown; skipped orbs remain.
Hold Space for continuous jumps, or enable the Auto-jump toggle (also on mobile).
Release Space or disable Auto-jump to stop repeating. Invalid landings do not
trigger a jump. Auto-jump resets when starting a level or returning to the menu.

The game includes ten seeded, connected mazes, three enemy types, timed
power-ups from level five, bonus webs, three lives, and decreasing level timers.
Press E or tap Plant web (also available in fullscreen) to plant a trap on your
tile, or your landing tile when airborne. There is a three-second cooldown
between placements and a strict maximum of three active traps. At the limit,
wait until a trap activates or expires to free a slot; existing traps are not
replaced. Traps expire after 15 seconds or one activation.
A grounded enemy touching a web is stunned and harmless for three seconds,
with a visible countdown. Enemies can jump over traps but are caught on landing.
Exactly six enemies chase the spider from anywhere in the maze on every level.
Levels 1–5 feature Ants and Beetles; from level 6, Scorpions join the six-enemy team.
All use shortest-path pursuit through corridors and favor jumps toward the spider.
All enemy types now move about 18% faster and can leap two tiles over walls.
Spider Power temporarily interrupts pursuit. Enemy jumps last 0.34 seconds, with a visible landing
ring and shadow. They require an open landing tile and recharge every
1.8–2.6 seconds. Airborne enemies cannot hit the spider; watch their landings.
Unlocked levels are saved in localStorage on the current browser, not a server.
Sound can be muted in the header. The in-game field guide explains all rules.

`src/game.ts` contains maze generation, simulation, sound, and canvas rendering.
`src/App.tsx` contains menus, input, HUD, and local unlock persistence.
