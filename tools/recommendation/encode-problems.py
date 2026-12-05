import argparse
import json
import sys
from itertools import islice

import torch
from transformers import AutoModel, AutoTokenizer


def build_text(row):
    fields = ("title", "description", "inputSpecification", "outputSpecification")
    sections = []
    for field in fields:
        value = row.get(field)
        if value:
            sections.append("\n".join(line.rstrip() for line in value.strip().splitlines()))
    return "query: " + "\n\n".join(sections)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True)
    parser.add_argument("--revision", required=True)
    parser.add_argument("--max-tokens", required=True, type=int)
    args = parser.parse_args()

    options = {"revision": args.revision, "trust_remote_code": False}
    tokenizer = AutoTokenizer.from_pretrained(args.model, **options)
    model = AutoModel.from_pretrained(args.model, use_safetensors=True, **options).eval()
    rows = (json.loads(line) for line in sys.stdin if line.strip())

    with torch.inference_mode():
        while batch := list(islice(rows, 16)):
            texts = [build_text(row) for row in batch]
            unpadded = tokenizer(texts, truncation=False, verbose=False)["input_ids"]
            inputs = tokenizer(
                texts, padding=True, truncation=True, max_length=args.max_tokens,
                return_tensors="pt",
            )
            tokens = model(**inputs).last_hidden_state
            mask = inputs["attention_mask"].unsqueeze(-1).bool()
            pooled = tokens.masked_fill(~mask, 0).sum(dim=1) / mask.sum(dim=1)
            vectors = torch.nn.functional.normalize(pooled.float(), p=2, dim=1)
            for row, token_ids, vector in zip(batch, unpadded, vectors.tolist(), strict=True):
                print(json.dumps({
                    "id": row["id"], "embedding": vector,
                    "truncated": len(token_ids) > args.max_tokens,
                }, allow_nan=False), flush=True)


if __name__ == "__main__":
    main()
