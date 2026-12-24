<p align="center">
  <img src="docs/assets/logo.svg" width="112" height="112" alt="">
</p>

<h1 align="center">Mister Cast (<code>mr-cast</code>)</h1>

<p align="center">
  Turn a branch, or something Claude Code explained, into a narrated, animated video.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@shiyuphan/mr-cast"><img src="https://img.shields.io/npm/v/@shiyuphan/mr-cast" alt="npm version"></a>
  <a href="https://github.com/phanshiyu/mr-cast/actions/workflows/ci.yml"><img src="https://github.com/phanshiyu/mr-cast/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/npm/l/@shiyuphan/mr-cast" alt="MIT license"></a>
  <a href="package.json"><img src="https://img.shields.io/node/v/@shiyuphan/mr-cast" alt="Node version"></a>
</p>

mr-cast is a command-line tool and a Claude Code skill. Ask Claude for a video of your branch, or of something it just explained. Claude decides what the video covers and how to show it, and writes a storyboard. mr-cast gives Claude the scene types, a voice and a validator, and plays the storyboard as a narrated video in your browser or renders it to an MP4. The voice and the render run on your machine, with no cloud service.

## What it looks like

<p align="center">
  <img src="docs/assets/still-drawing.png" width="49%" alt="A hand-drawn picture of one visitor, a limiter that asks Redis for the count, and the orders API. An orange arrow turns the twenty-first order away.">
  <img src="docs/assets/still-code.png" width="49%" alt="A code scene of src/api/rate-limit.ts. Line 18 is highlighted, and a step list beside it says 'Under the limit, pass the request on'.">
</p>

Two scenes from [`examples/demo`](examples/demo), a walkthrough of a rate limit change ([watch the video](https://github.com/phanshiyu/mr-cast/releases/latest/download/demo.mp4)). A video is drawn by hand, step by step, as the voice explains it, beside the real code.

Worked examples explain an idea with real numbers, drawn by hand on a board, such as Dijkstra's shortest path, React's two trees and how a GPT picks the next word:

<p align="center">
  <img src="docs/assets/examples/algorithms-dijkstra.png" width="32%" alt="Dijkstra's shortest path, drawn by hand: a map of five places with the cheapest route written under it, beside a handwritten table where old guesses are struck through and settled places ticked.">
  <img src="docs/assets/examples/architecture-react.png" width="32%" alt="React's two trees, drawn by hand: root.current points at the tree being built, beside the tree on screen.">
  <img src="docs/assets/examples/explain-gpt.png" width="32%" alt="How a GPT picks the next word, drawn by hand: six stops from text to chances, from the tokenizer through attention and MLP to softmax.">
</p>

They work outside software too, such as a square wave built from sine waves, the 49th parallel and a loaf of bread:

<p align="center">
  <img src="docs/assets/examples/math-fourier.png" width="32%" alt="A square wave from sine waves, drawn by hand: five sine waves added together almost make a square wave, its peak marked at 1.06.">
  <img src="docs/assets/examples/geography-49th-parallel.png" width="32%" alt="The 49th parallel, drawn by hand: the coast of the Oregon Country, shaded as shared land, with the 54°40′ line and the 49th parallel drawn across.">
  <img src="docs/assets/examples/cooking-bread.png" width="32%" alt="Bread by baker's percentages, drawn by hand: a stiff 60% water dough beside a slack 80% one, their crumb, and a ruler marking 66%.">
</p>

The [gallery](docs/gallery.md) has each example's still, storyboard and video, and a short demo of every scene type.

## Install

You need Node 22.12 or newer on macOS or Linux, and [Claude Code](https://code.claude.com).

```bash
npm install -g @shiyuphan/mr-cast
mr-cast install-skill
mr-cast --version
```

`install-skill` adds the `mr-cast`, `mr-cast-prune` and `mr-cast-upgrade` skills to Claude Code. `pnpm add -g @shiyuphan/mr-cast` works too.

## Quick start

1. Open Claude Code in a git repository, on a branch with changes.
2. Type `/mr-cast`, or ask Claude for "a video of this branch".
3. Watch the video in the browser tab that opens.

After Claude explains something, ask it to "animate that" to get a video of the explanation instead. To get a file, ask for an MP4.

## Features

- Videos of a branch's diff, or of an explanation with no diff behind it.
- A quick diagram video, a full walkthrough, or an MP4 with chapter markers and subtitles.
- A pre-read for a reviewer: diagrams only, with no code on screen, ending on the order in which to read the code.
- A video of a branch that answers the six questions a reviewer has: why, one case before and after, the idea, the parts, the proof and what to check first. `mr-cast extract` prints what the author said and which changed files each test names or imports, and a guide panel in the player jumps to each answer.
- A review mode that flags bugs and risks on the lines that hold them and writes them to `review.md`.
- 24 scene types, among them graphs, sequence diagrams, state machines, code with line-by-line steps, arrays, memory, timelines and terminals.
- `mr-cast validate` checks that the storyboard renders, that every text fits, and that what lights up matches the words.
- Offline voices ([see below](#voices)), and a fast local render: mr-cast draws every frame itself, with no browser needed for the MP4.

## Voices

The default is [tiny-voca](https://huggingface.co/n4ze3m/tiny-voca), a small model with a male and a female voice. It voices quickly and downloads about 27 MB the first time.

For a more natural voice, ask Claude for Chatterbox. That is `chatterbox:demo`, the voice of Resemble AI's [Chatterbox Turbo demo](https://huggingface.co/spaces/ResembleAI/chatterbox-turbo-demo), and it costs you something:

- Voicing takes about as long as the video plays, and holds about 1 GB of memory meanwhile.
- The first use downloads about 500 MB, plus tiny-voca.
- Captions and pen marks follow its words less exactly, because their timing is estimated.
- There is one voice, in English, and `--pace` changes only its pauses.

`mr-cast voices` lists them all. `mr-cast voices --sample chatterbox:demo` voices one sentence into a WAV file so you can hear it first, after the same download. [Why it works this way](docs/adr/0055-chatterbox-turbo-voice-option.md).

## Documentation

- [Use mr-cast from Claude Code](docs/guide.md): sources, quick videos, MP4s, pre-reads, review mode, cleanup and upgrades.
- [Command reference](docs/cli.md): every `mr-cast` command, runs, flags, the voice and pruning.
- [Storyboard reference](docs/storyboard.md): scene types, steps, pen marks, on-screen text and marks.
- [Gallery](docs/gallery.md): a still, a storyboard and a video of each worked example and every scene type.
- [Upgrade notes](docs/upgrading.md): what changed for storyboards and skills from older versions.
- [Design decisions](docs/adr/README.md): the architecture decision records.
- [Changelog](CHANGELOG.md).

## Contributing

Bug reports and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) to set up a clone and run the checks. To report a vulnerability, follow [SECURITY.md](SECURITY.md).

## License

MIT.
