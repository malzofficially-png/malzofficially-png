# Pocket Isles

Build a tiny 3D island with its own lighthouse, forest and sailboat, then turn the scene into a looping GIF. Everything runs locally in a single HTML file.

## Start

Open [PocketIsles.html](PocketIsles.html), choose **Download raw file**, then open the downloaded file in a modern browser. No packages, internet connection or API keys are needed.

- Tap the dice to generate a new coastline. Change the cliffs and forest, then choose Day, Dusk or Night.
- Drag the preview to orbit. Use the arrow buttons for 15° steps or focus the scene and press the arrow keys for 5° steps. The play button rotates continuously.
- Choose **Save PNG** for a 1600 × 1360 still, or **Loop GIF** for a 400 × 340 turn lasting 4.8 seconds.
- Use **Copy** to share the island code. Paste a code and select **Load** to restore a view.

## Try these views

| Island code | View |
| --- | --- |
| `4817-6-58-0-327` | Amber Cove in daylight |
| `4817-6-58-1-34` | A different angle at sunset |
| `321-8-95-2-22` | High cliffs and a dense forest at night |

The numbers record seed, cliff height, forest density, lighting and camera angle. Undo retains up to 30 edits in this tab. Keep your code if the browser limits local storage for downloaded files.

## How it works

Layered waves give each seed a distinct coastline. A software renderer projects the blocks onto a pixel grid. A depth buffer decides which surface is visible at each pixel. The GIF encoder samples four angles to build a common palette and compresses each frame with LZW. It skips the duplicate 360° frame so the loop has no pause.

## Tests

Run `node --test isles.test.cjs` in this folder with Node.js 22 or newer. The tests use the code embedded in the HTML.

Built by [MALZ OFFICIAL](https://github.com/malzofficially-png).
