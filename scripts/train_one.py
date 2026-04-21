"""Train a single nanoGPT-style transformer run on TinyStories.

This script is an optional replacement for scripts/generate_grid.py. It trains
a real small transformer on TinyStories for one (N, D) configuration, logs the
training loss curve at a fixed cadence, and appends the result to a runs.jsonl
file. Run it nine times, once per configuration, to build out a real grid
identical in shape to the synthetic one used by data/grid.json.

Requirements: torch, tiktoken, datasets, numpy. Install via:

    pip install -r requirements-train.txt

Usage:

    python scripts/train_one.py --n-params 4800000 --n-tokens 40000000 --out runs.jsonl

The output JSON lines have the same schema as a single entry of the `runs`
array in data/grid.json. After all nine runs complete, fold them into a fit
with scripts/fold_runs.py (kept intentionally as a follow-up exercise so the
reader can see the code path end to end).
"""
from __future__ import annotations

import argparse
import json
import math
import random
import time
from dataclasses import dataclass
from pathlib import Path


@dataclass
class TrainConfig:
    n_params_target: int
    n_tokens: int
    seq_len: int = 512
    batch_size: int = 8
    learning_rate: float = 3e-4
    warmup_frac: float = 0.1
    log_every: int = 200
    device: str = "auto"
    seed: int = 7
    out_path: Path = Path("runs.jsonl")


def pick_model_shape(target: int):
    """Pick (n_layer, n_head, n_embd) so the transformer param count is close
    to the target. A GPT-2 style model has roughly 12 * n_layer * n_embd ** 2
    parameters in the blocks; we sweep layers from 2 to 8 and pick the
    combination that comes closest.
    """
    best = None
    for n_layer in range(2, 9):
        for n_embd in range(64, 513, 32):
            if n_embd % 4 != 0:
                continue
            n_head = max(2, n_embd // 64)
            if n_embd % n_head != 0:
                continue
            # crude block-param estimate: attention 4 n_embd^2 + mlp 8 n_embd^2 = 12 n_embd^2 per layer
            # plus vocab embedding of about vocab * n_embd which is tiny here
            approx = 12 * n_layer * n_embd * n_embd
            if best is None or abs(approx - target) < abs(best[0] - target):
                best = (approx, n_layer, n_head, n_embd)
    return best


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--n-params", type=int, required=True)
    parser.add_argument("--n-tokens", type=int, required=True)
    parser.add_argument("--out", type=Path, default=Path("runs.jsonl"))
    parser.add_argument("--seq-len", type=int, default=512)
    parser.add_argument("--batch-size", type=int, default=8)
    parser.add_argument("--seed", type=int, default=7)
    args = parser.parse_args()

    cfg = TrainConfig(
        n_params_target=args.n_params,
        n_tokens=args.n_tokens,
        seq_len=args.seq_len,
        batch_size=args.batch_size,
        seed=args.seed,
        out_path=args.out,
    )

    shape = pick_model_shape(cfg.n_params_target)
    print(f"Model shape (approx params, layers, heads, n_embd) = {shape}")

    # Lazy imports so the synthetic path does not require torch.
    try:
        import torch
        from torch import nn
        from torch.utils.data import DataLoader
        import tiktoken
        from datasets import load_dataset
        import numpy as np
    except ImportError as exc:
        raise SystemExit(f"Missing training dependency: {exc}. "
                         f"Install with pip install -r requirements-train.txt")

    random.seed(cfg.seed)
    torch.manual_seed(cfg.seed)
    np.random.seed(cfg.seed)

    device = cfg.device
    if device == "auto":
        if torch.cuda.is_available():
            device = "cuda"
        elif hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
            device = "mps"
        else:
            device = "cpu"
    print(f"Using device {device}")

    tok = tiktoken.get_encoding("gpt2")
    vocab = tok.n_vocab

    ds = load_dataset("roneneldan/TinyStories", split="train", streaming=True)
    buf_tokens = []
    needed = cfg.n_tokens + cfg.seq_len
    print(f"Streaming TinyStories, targeting {needed} BPE tokens...")
    for rec in ds:
        buf_tokens.extend(tok.encode(rec["text"]))
        if len(buf_tokens) >= needed:
            break
    buf_tokens = buf_tokens[:needed]
    buf = torch.tensor(buf_tokens, dtype=torch.long)

    _, n_layer, n_head, n_embd = shape

    class Block(nn.Module):
        def __init__(self):
            super().__init__()
            self.ln1 = nn.LayerNorm(n_embd)
            self.attn = nn.MultiheadAttention(n_embd, n_head, batch_first=True)
            self.ln2 = nn.LayerNorm(n_embd)
            self.mlp = nn.Sequential(nn.Linear(n_embd, 4 * n_embd), nn.GELU(), nn.Linear(4 * n_embd, n_embd))
            mask = torch.triu(torch.full((cfg.seq_len, cfg.seq_len), float("-inf")), diagonal=1)
            self.register_buffer("mask", mask)

        def forward(self, x):
            h, _ = self.attn(self.ln1(x), self.ln1(x), self.ln1(x), attn_mask=self.mask[:x.size(1), :x.size(1)])
            x = x + h
            x = x + self.mlp(self.ln2(x))
            return x

    class TinyGPT(nn.Module):
        def __init__(self):
            super().__init__()
            self.tok = nn.Embedding(vocab, n_embd)
            self.pos = nn.Embedding(cfg.seq_len, n_embd)
            self.blocks = nn.ModuleList([Block() for _ in range(n_layer)])
            self.ln_f = nn.LayerNorm(n_embd)
            self.head = nn.Linear(n_embd, vocab, bias=False)

        def forward(self, idx):
            B, T = idx.shape
            x = self.tok(idx) + self.pos(torch.arange(T, device=idx.device))
            for blk in self.blocks:
                x = blk(x)
            return self.head(self.ln_f(x))

    model = TinyGPT().to(device)
    total_params = sum(p.numel() for p in model.parameters())
    print(f"Actual parameter count {total_params}")

    opt = torch.optim.AdamW(model.parameters(), lr=cfg.learning_rate)
    steps = (cfg.n_tokens // (cfg.batch_size * cfg.seq_len))
    warmup = max(1, int(cfg.warmup_frac * steps))

    def get_batch():
        ix = torch.randint(0, len(buf) - cfg.seq_len - 1, (cfg.batch_size,))
        x = torch.stack([buf[i : i + cfg.seq_len] for i in ix]).to(device)
        y = torch.stack([buf[i + 1 : i + cfg.seq_len + 1] for i in ix]).to(device)
        return x, y

    steps_log = []
    losses_log = []
    start = time.time()
    for step in range(1, steps + 1):
        # Linear warmup then cosine decay (plain, no scheduler overhead).
        if step <= warmup:
            lr = cfg.learning_rate * step / warmup
        else:
            progress = (step - warmup) / max(1, steps - warmup)
            lr = cfg.learning_rate * 0.5 * (1.0 + math.cos(math.pi * progress))
        for g in opt.param_groups:
            g["lr"] = lr
        x, y = get_batch()
        logits = model(x)
        loss = nn.functional.cross_entropy(logits.view(-1, vocab), y.view(-1))
        opt.zero_grad()
        loss.backward()
        opt.step()
        if step == 1 or step % cfg.log_every == 0 or step == steps:
            steps_log.append(step)
            losses_log.append(float(loss.item()))
            elapsed = time.time() - start
            print(f"step {step:6d}/{steps}  loss {loss.item():.3f}  lr {lr:.2e}  elapsed {elapsed:.1f}s")

    final_loss = float(losses_log[-1])
    run = {
        "params": int(total_params),
        "tokens": int(cfg.n_tokens),
        "flops": 6.0 * total_params * cfg.n_tokens,
        "final_loss": final_loss,
        "steps": steps_log,
        "losses": losses_log,
        "total_steps": int(steps),
        "n_layer": n_layer,
        "n_head": n_head,
        "n_embd": n_embd,
    }
    with cfg.out_path.open("a") as fh:
        fh.write(json.dumps(run) + "\n")
    print(f"Appended run to {cfg.out_path}")


if __name__ == "__main__":
    main()
