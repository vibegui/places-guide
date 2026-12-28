---
name: places-guide
description: Build someone's personal "places I'd take you" guide to a city (restaurants, bars, cafés, hotels) as a small static site, and publish it for free on Cloudflare Pages. Use when the user wants their own city guide, a list of favorite places to share with friends, a restaurant guide like vibegui.com/rio, or says "make my places guide".
---

# places-guide

You are helping one person publish their own guide to the places they love in a
city. The live reference is https://vibegui.com/rio (English:
https://vibegui.com/en/rio). The output is one static page per language, made
from one `guide.json`, by `generate.ts` in this skill's folder. No framework,
no database, no server.

The guide is valuable because it is **one person's opinion**. Your job is to
get that opinion out of them and onto the page in their words, not to write a
travel magazine.

Work in a new folder for the owner (e.g. `~/my-guide`). Copy `generate.ts`,
`package.json` and `.gitignore` from this skill's folder into it. Their data
goes in `guide.json` and their photos in `photos/` next to it.

## 1. Interview the owner

Ask in short rounds; don't dump a form on them. Collect:

1. **City** and the **title** in their voice. Default pattern: "The places in
   <city> I'd take you." One-line lede under it.
2. **Languages.** The first one is served at `/`, each other one at `/<code>/`
   (`en`, `pt`, `es` have built-in UI strings; others go in `ui`).
3. **Sections** (groups) and their vibe: by occasion ("Dinner", "Beach",
   "Drinks", "Coffee", "Where to stay"), not by star rating. A one-sentence
   intro each, optional.
4. **Places**, per section: name, neighborhood(s), kind ("Italian", "Bar"), and
   **one line of their own opinion or fact**. A map link if they have one.
   Lists pasted from notes apps or a friend's list are fine as raw input, but
   only the owner's own words go on the page. Never paste someone else's prose.
5. **The top shortlist** ("must go"): 4 to 8 places, each with a category label
   and a short comment. This is the most visible part of the page.

Read their answers back as a compact table before writing anything.

### Voice rules (these came from real corrections)

- **Short.** One line per place. A top comment is one sentence, often four words.
- **First person, plain.** "Best breakfast." "Sit at the counter." "Order the fish."
- **No marketing slop.** No "hidden gem", "culinary journey", "vibrant",
  "must-try experience", "nestled", "elevated", "unforgettable".
- **Superlatives only when the owner said them.** If they said "best pizza in
  town", write that. If they said "good pizza", don't upgrade it.
- **Don't invent facts.** No opening hours, prices, dishes or history the owner
  didn't give you. A missing line is better than a made-up one.
- Translations keep the same length and bluntness. Proper nouns stay as they are.

## 2. Fill `guide.json`

Schema (see `example/guide.json` for a full one). Any text field can be
translated by adding `<field>_<lang>`, e.g. `line_pt`, `title_es`.

```jsonc
{
  "title": "The places in Lisbon I'd take you.",
  "lede": "My favorite places, organized for you.",
  "languages": ["en", "pt"],          // first = "/", rest = "/<code>/"
  "url": "https://my-guide.pages.dev", // for canonical + og:image; optional
  "base": "",                          // "/lisbon" if served under a subpath
  "top": {
    "title": "Places you have to go",
    "picks": [{ "place": "<id>", "label": "Pizza", "comment": "Best pizza in town." }]
  },
  "groups": [{ "id": "dinner", "title": "Dinner", "intro": "…", "layout": "list", "color": "#c4704b" }],
  "places": [{
    "id": "casa-do-forno", "name": "Casa do Forno", "group": "dinner",
    "kind": "Pizza", "neighborhoods": ["Centro"],
    "line": "Wood oven, thin crust.",
    "links": [{ "label": "map", "url": "https://maps.google.com/?q=…" }],
    "photos": ["photos/casa-do-forno-1.webp"]
  }],
  "footer": "Photos: mine, and the restaurants' own, with permission."
}
```

- `layout`: `"list"` (photo thumb + line, default) or `"cards"` (tiles, good
  for small sections like cafés). Alternate sections get a colored band.
- `label: "map"` is translated automatically; other labels are shown as given.
- A place with no photo shows its initial in a tinted square. That's fine;
  ship without photos rather than with ones you can't use.
- The generator fails loudly on unknown groups, unknown top picks, duplicate
  ids and places with no neighborhood. Fix the data, don't loosen the check.

## 3. Photos, legally

The top cards are photo-led (up to three photos each), so photos matter. In
order of preference:

1. **The owner's own photos.** Best by far. Ask them to AirDrop/export a few.
2. **The place's official images, with permission.** Message the restaurant
   ("can I use this photo in my personal guide, with credit?"). Most say yes.
   Credit them in `footer`.
3. **Openly licensed images** (e.g. Wikimedia Commons) with the license's
   attribution.
4. **None.** The initial placeholder is designed to look fine.

Do not scrape Google Maps, Instagram or review sites, and do not hotlink their
images: those photos belong to whoever took them, and the sites' terms forbid
it. Note: this is general guidance, not legal advice; the owner is responsible
for the images they publish.

Prep: crop to roughly 4:3, resize to ~1200 px wide, save as WebP or JPEG under
~200 KB (`sips -Z 1200 in.jpg --out out.jpg` on macOS, or
`cwebp -q 78 -resize 1200 0 in.jpg -o out.webp`). Name them `photos/<place-id>-<n>.webp`.

## 4. Generate

```sh
bun generate.ts guide.json --og      # or: node generate.ts guide.json --og (Node ≥ 22.18)
```

Writes `dist/index.html`, `dist/<lang>/index.html`, `dist/photos/`,
`dist/_headers`, and `dist/og.png` (1200×630 share card, rendered with the
local Chrome; set `CHROME=/path/to/chrome` if it isn't found, or drop `--og`).

## 5. Preview, and look at it

```sh
bunx serve dist -l 4321     # then open http://localhost:4321
```

Paths are root-relative, so open it through a server, not `file://`. Check it
yourself before showing the owner: screenshot at 390 px and 1280 px wide
(e.g. `bunx playwright screenshot --full-page --viewport-size=390,844 http://localhost:4321/ m.png`),
search for a kind and a neighborhood, switch languages, look at `og.png`.
Then show the owner and iterate on the **words** first; layout second.

## 6. Deploy for free on Cloudflare Pages

This follows the [Five Dollar Stack](https://fivedollarstack.com) idea: put
the whole thing on Cloudflare and pay (almost) nothing. A static guide doesn't
even need the $5 Workers plan that stack is built on; Cloudflare Pages' free
plan serves it.

```sh
bunx wrangler login                                   # the owner does this, in their browser
bunx wrangler pages deploy dist --project-name my-guide
```

It prints a `https://my-guide.pages.dev` URL. Set `url` in `guide.json` to it
(or to their own domain) and regenerate + redeploy so `og:image` and canonical
links are absolute. A custom domain is added in the Cloudflare dashboard
(Pages → project → Custom domains).

Deploying is publishing: get the owner's OK before the first deploy, and let
them run `wrangler login` themselves. Never handle their Cloudflare password
or API token in the chat.

Updating later: edit `guide.json`, regenerate, redeploy. Keeping the folder in
a git repo is enough of a CMS.
