# Catalog entry schema

One JSON object per line in `entries.jsonl`. Categories match `Category` in `packages/shared/src/index.ts`.

| Field | Type | Required | Notes |
|---|---|---|---|
| id | string | yes | Unique, e.g. `sg-<store>-<brand>-<slug>-<YYYYMMDD>` |
| brand | string | yes | Prefer a name from `brands.json` |
| name | string | yes | Product name as printed |
| category | string | yes | One of the shared Category values |
| variant | string | no | Size, colour, shade, model number |
| barcode | string | no | EAN/JAN/UPC digits if visible; enables exact matching |
| priceSgd | number | yes | Tax-inclusive shelf price in SGD |
| store | string | yes | Retailer name, e.g. the shop you were in |
| observedAt | string | yes | ISO 8601 date or datetime the price was seen |
| source | string | yes | `in-store`, `official-site`, or `marketplace` |
| onPromotion | boolean | no | True if the price was a sale price |
| url | string | no | Page the price came from |
| photoPath | string | no | Local path to a shelf or tag photo |
| notes | string | no | Anything useful, such as a member-only price |

Example shape (placeholder values, not a real price):

```json
{"id":"sg-example-0001","brand":"<brand>","name":"<name>","category":"shoes","priceSgd":0,"store":"<store>","observedAt":"<ISO date>","source":"in-store"}
```
