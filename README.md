# places-guide

Make your own "places I'd take you" guide to a city: your restaurants, bars,
cafés and hotels, one line of opinion each, a photo-led shortlist on top,
search and a neighborhood filter. One JSON file in, a static site out, hosted
for free.

It's an agent skill ([`SKILL.md`](SKILL.md)) plus a ~400-line, zero-dependency
generator ([`generate.ts`](generate.ts)). The skill interviews you, writes the
data in your voice, helps you source photos you're allowed to use, builds the
site, and deploys it.

Live example: **[vibegui.com/rio](https://vibegui.com/rio)**
([English](https://vibegui.com/en/rio)), the guide this was extracted from.

![Example output: a made-up city, Porto Claro](docs/screenshot-1280.png)

<sub>The screenshot is the bundled example: Porto Claro and its places are made
up, photos are generated placeholders. Phone view:
[docs/screenshot-390.png](docs/screenshot-390.png). Share card:
[docs/og-example.png](docs/og-example.png).</sub>

## Quick start

### With an agent (Claude Code or any Agent Skills client)

```sh
git clone https://github.com/vibegui/places-guide ~/.claude/skills/places-guide
```

Then ask: *"make my places guide for Lisbon"*. The skill walks through
interview → `guide.json` → photos → build → preview → deploy.

### By hand

```sh
git clone https://github.com/vibegui/places-guide my-guide && cd my-guide
cp example/guide.json guide.json        # edit it: your city, your places
bun generate.ts guide.json --og         # or: node generate.ts guide.json --og
bunx serve dist -l 4321                 # http://localhost:4321
bunx wrangler pages deploy dist --project-name my-guide
```

Needs [Bun](https://bun.sh) or Node ≥ 22.18. `--og` renders a 1200×630 share
image with your local Chrome (set `CHROME=` if it's somewhere unusual).

## What `guide.json` holds

`title`, `lede`, `languages` (first one at `/`, the rest at `/<code>/`), a
`top` shortlist (`place`, `label`, `comment`), `groups` (sections, `layout:
"list" | "cards"`, optional `color`) and `places` (`name`, `group`, `kind`,
`neighborhoods`, one `line`, `links`, `photos`). Any text field translates via
`<field>_<lang>`. Full schema and voice rules in [SKILL.md](SKILL.md); a
complete example in [example/guide.json](example/guide.json).

## Hosting: the Five Dollar Stack idea

[fivedollarstack.com](https://fivedollarstack.com) is an MIT template and
argument for running a whole AI-native app on Cloudflare (Workers, D1, KV, R2,
Durable Objects, AI Gateway) for about $5 a month, instead of stacking
per-seat hosting and database bills. This repo is the smallest case of the same
idea: a static guide on Cloudflare Pages, which its free plan covers. No
server, no database, no bill.

## Photos

Use your own photos, or the places' official images with their permission,
and credit them. Don't scrape or hotlink Google Maps, Instagram or review
sites. Details in [SKILL.md § Photos](SKILL.md#3-photos-legally). Not legal
advice.

## License

[MIT](LICENSE). Fork it, restyle it, make it yours.
