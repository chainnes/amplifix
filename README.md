# Amplifix — Note Checker

Amplifix is a pitch trainer for singers, especially a cappella. It runs in the browser. You pick a voice part, follow a scrolling note lane, and see whether you are in tune, flat, or sharp, in cents, while you hold the note.

## Product overview

The current prototype is a static site. There is no account and no backend. The microphone stays on the device.

What you can do today:

- Choose soprano, alto, tenor, or bass.
- Practice a major scale, a C major arpeggio, or the opening of Silent Night in four parts.
- Hear your line and the other parts as a simple synthesized guide, and turn each on or off.
- See your live pitch on the lane, with a cents needle.
- Get a score for the run: per note, per phrase, streak, and where you were most often flat or sharp.
- Use a free tuner, check your comfortable voice range, or preview scoring with a labeled demo singer when no microphone is available.

The stem mixer, scrolling pitch guide, synced lyrics, and Google Drive folder picker are in the prototype. Sheet-music upload and source separation are still planned.

## Features

- **Voice parts.** Soprano, alto, tenor, and bass.
- **Built-in practice.**
  - Major scale, held, in a comfortable key for the part you picked. Other parts stay quiet.
  - C major arpeggio. All four parts outline the chord, so you can sing against the harmony.
  - The opening of **Silent Night** in a simple four-part voicing. The melody is public domain (Franz Xaver Gruber, 1818). The chords in this app are a practice arrangement, not a historical edition.
- **Note lane.** Your part scrolls right to left, Guitar Hero / SingStar style. A count-in click marks the beats before you enter.
- **Guide audio.** Web Audio oscillators play your line. Turn your guide off, and turn the other parts on or off, to sing against the chord. The scale has no other parts.
- **Live pitch.** The mic is read with `getUserMedia`. Pitch comes from the [McLeod Pitch Method](https://www.cs.otago.ac.nz/tartini/papers/A_Smarter_Way_to_Find_Pitch.pdf) via the [`pitchy`](https://github.com/ianprime0509/pitchy) library. Your pitch is drawn over the notes.
- **Tuner needle.** Cents versus the note you should be singing, or versus the nearest note between phrases. Flat is low. Sharp is high. Within ±25 cents reads as in tune. Within ±50 it reads as close, and still says flat or sharp.
- **Score.** Each note is perfect within ±25 cents (100 points) or close within ±50 cents (80 points). Farther than that scores 0, and silence scores 0. A streak counts notes that are in tune or close. The end screen shows the overall percent, each phrase, and the pitches you were most often flat or sharp (leaning by 15 cents or more).
- **Mic delay.** A slider from 0 to 250 ms shifts the pitch line so it can sit on the notes. The first estimate uses the browser’s input latency, output latency, and half the analysis window. Headphones make this much easier, because the guide tone can leak into the mic.
- **Free tuner.** Sing or play a single note. The nearest equal-tempered pitch and the cents offset are shown. You can sound that note’s center as a reference.
- **Voice range detector.** Find the lowest and highest notes that feel comfortable, either with a guided two-step hold or a free sweep. Amplifix suggests a voice type, recommends a built-in song part, and keeps a history of check-ins on this device. A labeled demo voice can run the same flow without a microphone.
- **Demo singer.** A scripted pitch line, clearly labeled, so scoring can be previewed without a microphone. It is not your voice.
- **Listen only.** Hear the guide and watch the lane. No score.
- **Stem mixer.** Load a song from the built-in demo, a local folder, or Google Drive. Mix each stem with volume, mute, and solo. Follow a Smule-style scrolling pitch guide for the part you are practicing, with optional live microphone overlay, and sing along to synced lyrics.
- **Google Drive folder picker.** Sign in with Google using a read-only Drive scope, browse My Drive or Shared with me, open a song folder, and load its audio stems plus any `.lrc` or `.txt` lyrics. The Client ID can come from `VITE_GOOGLE_CLIENT_ID` or from the in-app Drive settings drawer.

## Run it

Node 22 or newer.

```bash
npm install
npm run dev
```

The dev server is [http://127.0.0.1:4317](http://127.0.0.1:4317).

```bash
npm test          # pitch math, scoring, song data, voice range, stems, lyrics, contour
npm run lint
npm run build     # writes the static site to dist/
npm run preview   # serves dist/ on port 4317
```

`npm run build` runs `tsc -b` and then Vite. The site uses relative asset paths, so `dist/` can be hosted at a domain root or a subpath.

### Cloudflare Pages

This is a static site. The stem mixer works without environment variables: use the demo song, local files, or paste a Google OAuth Client ID in Drive settings.

Optional build-time variables:

- `VITE_GOOGLE_CLIENT_ID` — Google OAuth Web client ID for Drive sign-in
- `VITE_GOOGLE_API_KEY` — optional; the built-in folder browser does not need it

- Build command: `npm run build`
- Output directory: `dist`
- Framework preset: Vite, if the dashboard offers it

The microphone needs HTTPS (Pages provides that) or `localhost`. Google sign-in also needs that origin listed on the OAuth client.

## How pitch detection works

The mic stream is high-passed around 55 Hz and copied in blocks of 4096 samples. `pitchy` runs the McLeod Pitch Method on each block and returns a frequency plus a clarity value from 0 to 1. Clarity is the height of the chosen peak in the normalized square-difference function. A reading is kept when:

- clarity is at least **0.85**
- the frequency is between **70 Hz and 1600 Hz** (about E2 to G6)
- the level is above the detector’s noise floor (about −42 dB RMS)

A one-frame jump larger than a minor third is ignored unless the next frame agrees, which knocks down single-frame octave blips. Smaller motion is smoothed with a short median.

Equal temperament, A4 = 440 Hz:

```text
midi    = 69 + 12 * log2(frequency / 440)
cents   = (midi - targetMidi) * 100
```

Positive cents are sharp. Negative cents are flat. The on-screen tuner wraps to the nearest note and keeps the readout in the range (−50, +50] cents. A pitch that is exactly 50 cents sharp stays on the lower note, labeled +50.

During a song, cents are measured against the written note, not against whatever pitch is nearest. The scoring window drops the start of the note (portamento) and a short release. The note’s cents are the **median** of the confident frames in that window. If fewer than three frames are voiced, or voiced frames are under 40% of the window, the note is missed.

| Distance from the written pitch | Judgment | Points |
| --- | --- | --- |
| ≤ 25 cents | In tune | 100 |
| ≤ 50 cents | Close | 80 |
| farther, but a pitch was heard | Out of tune | 0 |
| not enough pitch | Missed | 0 |

The percent is points earned divided by 100 × the number of notes that were actually scored. Ending early leaves the remaining notes out. It does not mark them wrong.

Names follow the key: the alto scale is F major, so B♭ is spelled as a flat. The free tuner always uses sharps.

## Keyboard

- Home: Tab through the page. On the part picker, arrow keys move the selection.
- Practice: Space pauses (unless a button has focus), G toggles your guide, H toggles the other parts, Left/Right nudge mic delay, Esc leaves.
- Visible focus rings are on. Flat, in tune, and sharp are words as well as colors.

## Roadmap (requested December 6, 2026)

Items 1–3 and 5 are still planned. Item 4, the voice range detector, is now in the prototype.

### 1. Sheet-music upload with automatic voice separation

Upload a photo or PDF of a score. A server runs optical music recognition, using Audiveris or oemer, and returns MusicXML. The app splits that score into parts such as S1, S2, A1, and B. Each voice can play solo, muted, or with the others. A "check and fix notes" step lets you correct recognition mistakes before practice. The score is drawn with OpenSheetMusicDisplay and played with Tone.js.

**Approach.** OMR does not belong in the static page. The browser uploads the image or PDF to a small server, which runs Audiveris or oemer and returns MusicXML. The client reads the parts from that file, shows them with OpenSheetMusicDisplay, and schedules one Tone.js voice per part so solo and mute are just gain changes. The review step edits the parsed notes, and only the corrected notes become the practice lane.

### 2. Recorded-stems mixer

This is now in the prototype as the Stem mixer. Load choir stems from Google Drive, a local folder, or the built-in demo. Each stem has volume, mute, solo, and a practice-part choice. See **How the stem mixer works** below.

### 3. Scrolling pitch guide with lyrics

This is now in the prototype on the Stem mixer screen. The pitch contour is extracted from the selected stem in the browser, the lyrics scroll with playback, and Tap-to-sync can stamp plain lyrics. Sheet-music / MusicXML pitch guides are still planned with item 1.

### 4. Voice range detector

This is now in the prototype. See **Voice range detector** under Features, and [How voice range detection works](#how-voice-range-detection-works).

### 5. Installable phone web app

Make Amplifix a Progressive Web App: a web app manifest, a service worker, and a layout that works on a phone, so it can be installed from the browser.

**Approach.** Add a manifest (name, icons, `display: standalone`, start URL) and a service worker that caches the static shell produced by `npm run build`. Register it with a Vite PWA plugin. The microphone still needs HTTPS. The app stays a static site.

## Known limitations

- **One pitch at a time.** A chord, a second singer, or the guide leaking out of a speaker will confuse the detector. Use headphones.
- **Octave errors.** Low or breathy notes can lock an octave off. Bass notes are the most exposed. The guide’s bass sound uses a filtered sawtooth so small speakers can still hear it; match the pitch you intend, not a speaker harmonic.
- **Vibrato.** A wide vibrato moves the median. A note that wobbles past 25 or 50 cents can leave the “in tune” or “close” band.
- **Equal temperament only.** A cappella chords are often tuned justly (a pure fifth is about 2 cents wide of equal temperament). This app does not score just intonation.
- **Latency is one slider.** It is not a measured round trip. Browsers also pause analysis when the tab is in the background, so keep the tab visible while you sing.
- **The guide is an oscillator**, not a choir. Count-in clicks are simple beeps.
- **No lyrics on the practice lane.** Phrase names (Silent night, Holy night, and so on) show above the staff. Synced lyrics live on the Stem mixer screen.
- **No saved scores and no accounts.** Fonts are bundled. Google Drive is the only network call, and only after you sign in.
- **Source separation is not built.** The Stem mixer expects stems you already have.
- **The demo singer is scripted.** Its score is a preview of the results screen.

## Privacy

`getUserMedia` is requested only after you choose “Use microphone,” and the reason is explained first. Echo cancellation, noise suppression, and auto gain are turned off because they distort pitch. Audio is processed in memory and dropped when you leave the exercise, the tuner, the range detector, or the stem mixer. Nothing is written to an Amplifix server. Google Drive downloads stay in the browser. The `localStorage` keys are your last part, guide and harmony toggles, an optional mic-delay setting, saved voice-range check-ins, an optional Google Client ID, and tap-to-sync lyric timestamps.

## License of the music

The Silent Night melody and the usual English lyric are public domain. The four-part notes shipped here were written for this practice tool. The scale and the arpeggio are original exercises.

## How voice range detection works

The range screen uses the same microphone path as the tuner. `PitchReader` copies the mic audio, `pitchy` estimates pitch with the McLeod method, and a reading is kept only when clarity is high enough. Guided mode asks for the lowest comfortable note, then the highest. A note locks after it stays steady for about 1.2 seconds. Brief dropouts, pitch glitches, and octave jumps do not reset that hold. Free sweep keeps any note that stays stable for about half a second and stretches the lowest and highest ends. The demo voice feeds a scripted MIDI line into the same lock logic.

After both ends are known, Amplifix classifies the span as soprano, mezzo-soprano, alto, tenor, baritone, or bass, then compares that span with the soprano, alto, tenor, and bass lines in the built-in songs. Completed checks are stored in `localStorage` with the date, notes, span, and voice type. The Stem mixer can read the latest saved range and mark notes that sit outside it.

## How the stem mixer works

**Loading.** The demo song is synthesized in the browser as four voice-part buffers plus a muted mix-down, so the mixer can be tried with one click. Local files can be dropped or picked, including a folder. Google Drive uses Google Identity Services in the token model: the page asks for `drive.readonly`, then lists folders with Drive API v3. Shared with me is a separate root from My Drive, which is how a folder such as `Amplify_Google Drive > Repertoire` shows up. Opening a song folder downloads each audio stem and any `.lrc` or `.txt` file with the access token. Filenames such as `Basses nga niii.m4a` or `Mix Down nga niii!` are tagged automatically, and the tag can be changed.

**Playback.** Each decoded `AudioBuffer` gets its own `AudioBufferSourceNode` and `GainNode`. Play starts every source at the same audio-clock time and the same offset, so the parts stay locked. Pause remembers the song time. Seek, speed change, and A-B loop restart the sources from the new offset. Solo keeps only the soloed stems audible.

**Pitch guide.** When you pick a practice part, Amplifix resamples that stem and runs the same McLeod pitch detector used by the tuner, offline, across the buffer. The frames are smoothed and grouped into note bars, then cached so switching back to that stem is instant. A canvas redraws the bars against a NOW playhead. The microphone, or the labeled demo singer, draws a live line on top. If a voice-range check is saved, notes outside that range are marked.

**Lyrics.** The sing-along stage keeps the pitch guide and a karaoke lyric strip on screen together. An `.lrc` file supplies timestamps. If a loaded song has no lyric file, Amplifix cleans the folder title and searches the public LRCLIB API for synced lyrics, preferring a timestamped match with a similar duration. Plain LRCLIB lyrics are spread across the song. A match picker can switch versions, and a lyrics offset nudges studio timing to an a cappella intro. Paste, `.lrc` upload, and Tap-to-sync remain available. Timestamps can be exported as a new `.lrc` file.
