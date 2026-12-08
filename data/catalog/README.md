# SG price catalog (hand-built)

Purpose: a small, trusted set of Singapore shelf prices that Pockit compares against Japan prices when live SG search finds nothing. Phase 1 is hand-entered by the user while shopping or browsing SG retailers. There are no prices in this repo yet, and none should be invented or estimated.

## Files
- `schema.md`: field definitions for one catalog entry.
- `brands.json`: brand list (name, category, origin, optional `usuallyCheaperIn`) used for brand matching and for prioritising what to catalogue first. `usuallyCheaperIn` appears only where it is widely reported; treat it as a hint, never as a verdict.
- `entries.jsonl` (create when you add the first entry): one JSON object per line, per `schema.md`.

## How to add an entry
1. Find a product in an SG shop or on its official SG web page. Record the price you actually see, in SGD, tax-inclusive (SG shelf prices include GST).
2. Append one line to `entries.jsonl` with the fields in `schema.md`. Required: `id`, `brand`, `name`, `category`, `priceSgd`, `store`, `observedAt`, `source`.
3. Use the exact size or variant printed on the pack (for example 100 ml, 28 cm, shade number). Keep different sizes as separate entries.
4. Add `url` when the price came from a web page, or `photoPath` when it came from a shelf photo.
5. When a price changes, add a new line with a new `observedAt`. Do not edit old lines; history is the point.
6. Check the file parses: `python3 -c "import json;[json.loads(l) for l in open('entries.jsonl')]"`.

## Rules
- Only record prices you saw yourself. No estimates, no copied competitor claims.
- Follow retailer terms: do not bulk-copy a site; typing a handful of prices you looked up is fine.
- Categories must match the shared enum: shoes, clothing, bags, makeup, skincare, food, electronics, other.
