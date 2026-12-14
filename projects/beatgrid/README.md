# MALZ BeatGrid

A browser drum machine with six synthesized voices. Build a bar, change its groove and export it as a WAV. No external samples, packages or API keys are required.

## Play a loop

1. Open [BeatGrid.html](BeatGrid.html) on GitHub and choose **Download raw file**. Open the downloaded HTML in a browser.
2. Press **Play** to start *Night drive*. Pick *Side street* for a slower groove or *After hours* for a four-on-the-floor beat.
3. Tap a pad to toggle a hit. Select a voice name to mute its row. On narrow screens, switch between **Steps 1–8** and **Steps 9–16**. Both halves play continuously.
4. Set the tempo between 60 and 180 BPM. Swing delays every second sixteenth while keeping the length of the bar fixed.
5. Choose **Export WAV** to download a one-bar loop as 16-bit mono PCM at 44.1 kHz. Muted rows are excluded.

The sequencer stores the last pattern in this browser when local storage is available. Private tabs and local files may have limited storage. Undo retains up to 40 edits in the current session.

## Controls

| Key | Action |
| --- | --- |
| Space while the page has focus | Start or stop playback |
| Escape | Stop playback |
| Ctrl or Cmd + Z | Undo the last edit |
| Tab, then Enter or Space | Activate the focused pad or button |

## How it works

The audio engine uses oscillators, seeded noise and amplitude envelopes to synthesize a kit on first use. It places hits in a circular buffer so the tail of the last hit can ring over the downbeat. Playback and WAV export use the same mix. During an edit the player crossfades to the new buffer at the same position in the bar.

## Tests

Run `node --test beatgrid.test.cjs` in this folder with Node.js 22 or later. The tests exercise the embedded source, including its timing, audio samples, WAV header and controls. Device APIs are simulated in the controls test.

Built by [MALZ OFFICIAL](https://github.com/malzofficially-png).
