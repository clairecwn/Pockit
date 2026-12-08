# Pockit ML: Phase 2 plan

Goal: replace third-party APIs with in-house models for product matching, image recognition and packaging OCR, trained on data Pockit collects. Not needed for the 12 Dec MVP.

## Data
- Source: `ScanLog` exports from the app (guess, userCorrectedGuess, JP/SG prices, verdict). `userCorrectedGuess` is the label: when set, it is ground truth for the photo or text.
- Photos: the user's own in-store shots, kept locally. Anonymise before export (no faces, no location metadata).
- Labels: `data/catalog/brands.json` for brand vocabulary; `data/catalog/entries.jsonl` for SG prices. Split by product, not by photo, to avoid leakage.
- Hold out a test set of real in-store photos that are never trained on.

## Compute (free path)
- MacBook Air (Apple Silicon): PyTorch with the `mps` device for small-model fine-tuning and inference. MPS op coverage is incomplete; use `PYTORCH_ENABLE_MPS_FALLBACK=1` when needed. Keep models small and batches modest.
- Google Colab free tier: free of charge, but resources are not guaranteed and limits fluctuate (verified on Colab FAQ). Exact GPU type and session length: unverified.
- Kaggle Notebooks: free GPU quota exists. Commonly cited figures (about 30 GPU hours per week, 9-12 h session cap, T4 or P100 class) are UNVERIFIED; check the Kaggle docs before planning around them.
- Plan for interruptions: checkpoint every epoch, store checkpoints and data on Drive or Kaggle datasets.

## Models, in order
1. Product matching (dual encoder). Text and image towers map a scan (photo plus guess text) and a catalog/listing to one embedding space; train with contrastive loss on matched pairs from ScanLog corrections. Start from a pretrained text encoder and CLIP image tower, fine-tune the top layers.
2. Image embedding retrieval. Fine-tune a small vision backbone for nearest-neighbour lookup over a catalog of product photos; serve with a vector index (FAISS or similar).
3. Packaging OCR. Japanese and English label text, then feed to translation and matching. Fine-tune only if the baseline fails on Japanese packaging crops.

## Baselines to beat
- Matching and retrieval: zero-shot CLIP (ViT-B/32 or similar) and DINOv2 small embeddings with cosine search.
- OCR: PaddleOCR (Japanese model) and Tesseract (jpn + eng).
- Current production path: the API-based identify flow. A new model ships only if it beats this on the held-out set.

## Metrics
- Retrieval: recall@1, recall@5, MRR on held-out in-store photos.
- Matching: precision/recall at the decision threshold; brand-level and exact-product accuracy reported separately.
- OCR: character error rate, and brand/size field extraction accuracy.
- End to end: verdict agreement with user-corrected labels; latency on a phone-class budget.
- Report confidence intervals; the test set will be small.

## Risks
- Small dataset: expect fine-tuning to help brand-level matching more than exact SKUs.
- Licences: check each pretrained model and dataset licence before use or release.
- Privacy: ScanLog export is opt-in and anonymised.
