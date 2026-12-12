# sarpbc.org for Windows

The sarpbc.org desktop application, code-named Clipper, records Rocket League matches in the background and saves a clip of every goal, assist and save, ready to export for YouTube, Shorts, TikTok and Reels.

Rocket League has no macOS version, so neither does the application.

## How it works

1. **Detection.** Rocket League's official Stats API is a local socket that reports goals, assists, saves and the score. The application switches it on in `Documents\My Games\Rocket League\TAGame\Config\TAStatsAPI.ini` (`PacketSendRate`), which the game reads at launch. It runs with Easy Anti-Cheat and needs no mod.
2. **Recording.** When a match with at least two players starts, the application records the game window (Windows Graphics Capture, hardware H.264) with the game's own audio only, so voice chat is never in a clip.
3. **Clips.** When the match ends, the plays are cut out of the recording without re-encoding and the recording is deleted. Chained plays (a save, then the counter goal) make one clip. Each clip gets a score from 0 to 100 for sorting.
4. **Exports.** The editor trims a clip and renders it as 16:9, vertical with the whole picture over a blurred backdrop, or vertical cropped to the centre.

Clips live in `Videos\sarpbc.org`, exports in its `exports` folder. Closing the window keeps the recorder in the notification area.

## Layout

| Path                        | Purpose                                                              |
| --------------------------- | -------------------------------------------------------------------- |
| `src/`                      | Vue interface on `@sarpbc/design`: library, clip editor, settings    |
| `i18n/locales/`             | The five public locales                                              |
| `src-tauri/src/stats_api/`  | Stats API settings, message parsing and socket client                |
| `src-tauri/src/recorder.rs` | Window and game audio capture                                        |
| `src-tauri/src/plan.rs`     | Which clips to cut from a match: windows, merging, scope, score      |
| `src-tauri/src/session.rs`  | Follows the game: starts and stops recordings, saves the clips       |
| `src-tauri/src/ffmpeg.rs`   | Cutting, thumbnails and export rendering with the bundled ffmpeg     |
| `src-tauri/src/library.rs`  | The clips folder                                                     |
| `src-tauri/src/commands.rs` | What the interface can ask of the application                        |
| `src-tauri/src/labels.rs`   | Tray and notification wording, kept for starts without a window      |
| `src-tauri/examples/`       | `fake_game`: a scripted match on the Stats API port, for development |

## Outside the window

- A global key, F9 unless changed in the settings, keeps the last 30 seconds of the match being recorded, whoever played.
- The settings choose which queues are recorded: ranked, casual, private matches, tournaments and the other modes.
- When a match ends, a system notification says how many clips are ready. Recording and saving failures show as a toast while the window has focus and as a notification otherwise.
- "Start with Windows" registers the application with the `--hidden` argument: it starts in the tray and opens no window.

## Montages and sharing

"Highlights" on a match joins its clips in one 16:9 video; "Today's goals" joins the ten best goals of the day. Both land in the `exports` folder. "Copy video" puts a clip or an export on the clipboard as a file, to paste in a chat or a folder.

## Releases and updates

Changing `version` in `src-tauri/tauri.conf.json` releases the application: once CI passes on `main`, `.github/workflows/clipper-release.yml` finds no `clipper-v<version>` tag, builds the installer, signs it with the `CLIPPER_SIGNING_KEY` repository secret and publishes it as a GitHub release under that tag. It also puts the installer and `latest.json` on the `clipper-latest` release: `https://github.com/sarpbc/sarpbc/releases/download/clipper-latest/sarpbc-setup.exe` always downloads the newest installer, and installed copies read `latest.json` at launch to update themselves; an update never starts while a match is being recorded.

The public half of the signing key is in `tauri.conf.json`. Losing the private half means installed copies can no longer update.

The installer is not code-signed for Windows, so SmartScreen warns on first launch.

Until 0.2.0 the application was called "sarpbc Clipper". `src-tauri/windows/hooks.nsh` removes that installation, its shortcuts and its start-with-Windows entry when the renamed version installs over it; settings and clips stay, as they are kept under the unchanged `org.sarpbc.clipper` identifier.

## Develop

Requires Windows 11, Rust and the repository's Node and pnpm versions.

```sh
pnpm --filter clipper run app       # fetch ffmpeg once, then run the application
pnpm --filter clipper run test      # Rust tests, including real exports of every format
pnpm --filter clipper run package   # build the installer
```

`scripts/fetch-ffmpeg.ts` downloads a pinned, checksummed LGPL build of ffmpeg into `src-tauri/binaries`. An LGPL build has no `boxblur` or `eq` filter; export filter graphs must stay within it.

To exercise the recorder without playing, close Rocket League and run `cargo run --example fake_game` from `src-tauri`: it serves a 50-second scripted match. The recorder still needs a window whose title starts with `Rocket League (` to capture: the anti-cheat hides the process name, so the title is what identifies the game.

## Not yet verified against the game

A live 1v1 confirmed the message format, the stat feed names and that `Game.Target` names the local player while playing. Still to confirm:

- whether free play or training report two or more players, which would start a recording;
- what happens to a recording when the game is minimized mid-match;
- the cost in frames per second while recording.
