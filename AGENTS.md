# AGENTS.md

Guidance for agents working on this repo. Using the skill (making someone's
guide) is described in [SKILL.md](SKILL.md); this file is about changing the
template itself.

## What this is

- `SKILL.md`: the agent skill (interview → guide.json → photos → build → preview → deploy).
- `generate.ts`: the whole generator. `guide.json` in, `dist/` out. Zero dependencies.
- `example/`: a made-up guide (Porto Claro) with generated placeholder photos.
- `docs/`: README screenshots and the example share card.

It's a template, not a framework. Keep it one file, readable top to bottom.

## Way of working

Scan → plan → review → execute → verify. Read the code before proposing a
change; say what you'll touch; wait for the human on anything wide or outward
facing; then prove it worked.

## Rules

- **No dependencies.** Node/Bun stdlib only in `generate.ts`. Tools used at
  dev time (`bunx serve`, `bunx playwright`, `bunx wrangler`) are fetched on
  demand, not installed.
- **Runs on Bun and Node ≥ 22.18.** Only erasable TypeScript (no enums,
  namespaces or parameter properties), so Node's type stripping works.
- **Validation stays loud.** `check()` throws on bad data; don't make it lenient.
- **Example data stays fictional.** No real people's guides, photos, emails or
  scraped content in this repo. Never add scraping code.
- **Voice rules in SKILL.md are the product.** Short, first person, one line
  per place, no marketing words, superlatives only when the owner said them.

## Verify every change

```sh
bun generate.ts example/guide.json --og
node generate.ts example/guide.json --out=/tmp/pg-node   # Node path still works
bunx serve dist -l 4321
bunx playwright screenshot --full-page --viewport-size=390,844 http://localhost:4321/ docs/screenshot-390.png
bunx playwright screenshot --full-page --viewport-size=1280,800 http://localhost:4321/ docs/screenshot-1280.png
cp dist/og.png docs/og-example.png
```

Look at the screenshots, try search and the neighborhood filter, and open
`/pt/`. Stop the preview server when done. "It ran" is not "it works".

## Git

Conventional commits (`type(scope): message`), small and focused. Feature
branch → PR. Never force-push `main`. `dist/` is not committed.
