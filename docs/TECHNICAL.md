# Technical notes

## The downloads

Every [release](https://github.com/hader-oss/lastpixel/releases) carries three files: the editor (`lastpixel.html`) and the two skills as zips. The zips are the folders `skill/lastpixel/` (Claude) and `skill-codex/lastpixel/` (Codex), unchanged. They are attached to the release and not kept in the repository.

## Security

A deck can run its own code, and the frame it runs in is **not** a security boundary: a deck's script can reach the editor around it. The editor itself makes no network requests, but a deck's own scripts and links may.

## Build it

You need Node and Microsoft Edge (or Google Chrome on Linux). The build uses the browser for one check.

```
npm ci
npm run build
```

This rebuilds `lastpixel.html` and both skills from `src/`. Third-party licence texts are in `skill/lastpixel/assets/LICENSES.txt`, and in LastPixel under About.

## Test it

```
npm test
```

This opens the built editor in Microsoft Edge (Google Chrome on other systems) and works on small decks that the tests write themselves.
