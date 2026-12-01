# Spider Maze Adventure

React + Vite + Tailwind CSS v4 + TypeScript maze game (exported from Figma Make).

## Just play (no server, no localhost)

Double-click **Spider-Maze-Adventure.html** (or in VS Code right-click it → *Reveal in File Explorer* / *Open with Browser*). It is a single self-contained file and runs straight from disk.

## Run it from inside VS Code (no localhost)

Open this folder in VS Code, then press **Ctrl+Shift+B** (Cmd+Shift+B on Mac) to open the game in your browser, or press **F5** to launch it in Chrome/Edge.

## Edit the code in VS Code (optional)

1. Install **Node.js 22 LTS** (needs `^20.19` or `>=22.12`): https://nodejs.org
2. In VS Code: **File → Open Folder…** and choose this folder.
3. Open the terminal (**Ctrl+`**) and run:

   ```bash
   npm install
   npm run dev
   ```

4. Your browser opens at http://localhost:5173 (or Ctrl+click the link in the terminal).

Dev server task: Terminal → Run Task → "Edit mode: start dev server".

Other commands: `npm run build` (production build into `dist/`), `npm run preview`, `npm run typecheck`.

## Fullscreen

- Start Game already opens the game in a window-filling view.
- Click **Fullscreen** (or press **F**) for true browser fullscreen.
- On desktop the maze now scales to the full height of the screen and renders sharp at any size (HiDPI aware).
- Touch-only on-screen buttons are hidden on desktop; Auto-jump moves to the top bar.

## Controls

Starting a game asks for your name (saved on this device). Hard is the only difficulty.

WASD / arrows move · Space jump · E plant web · Esc pause · F fullscreen.
See `GAME.md` for all game rules.

## Code map

- `src/game.ts` – maze generation, simulation, sound, canvas rendering
- `src/App.tsx` – menus, input, HUD, fullscreen layout, saved progress
