# Pockit roadmap

Mobile app + PWA that tells a traveller whether an item they're looking at abroad is cheaper there or at home.

## Decisions so far
- Platforms: cross-platform mobile (iOS/Android) and PWA, one TypeScript codebase.
- First market: home = Singapore, destination = Japan (SGD/JPY).
- Categories: beauty, electronics, fashion.
- Inputs: photo, scan, typed description, voice.
- Price tiers: (1) same brand, same store; (2) same brand, other SG store; (3) similar products (ingredients, reviews).
- Extra features: currency converter, translator (camera/text/speech), deals (home + destination).
- Built from scratch: product matching/similarity, product image recognition, label OCR + translation. Use APIs/open models for data, deals, web search, and speech-to-text.

## Constraints and roadmap (from user)
- Cost: free for now; paid only if there is truly no choice. Hardware: MacBook Air only (no GPU); use free cloud GPU tiers and small models.
- Hard deadline: user is in Japan 13-23 Dec 2026. MVP must be usable by 12 Dec. Use APIs/open models now; log anonymised data so models can be trained in-house later.
- Goals: personal trip tool, portfolio piece (fine-tune models end to end), then public launch.
- Later (not now): sign-in/accounts, monetisation and affiliate links, in-house trained models replacing APIs. MVP works without sign-in.
- User will take real in-store photos for training/test data.
- Data: official APIs first; limited scraping only where terms allow.
