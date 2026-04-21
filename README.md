# Chinchilla Lite

A small, reproducible, accessible reimplementation of the Hoffmann et al. 2022 compute-optimal scaling-law study. Runs in the browser as a static website. Nine IsoFLOP training runs on a 3 by 3 (N, D) grid, fitted with Nelder-Mead on a Huber loss over the log-residual, with bootstrap intervals and six coordinated views.

Author: Pablo Williams, UCL MSc Business Analytics, 2026.

License: MIT.

Live demo: pablowilliams.github.io/chinchilla-lite (static site, no backend).

## What it does

Open the page and you see six coordinated panels driven by one URL-hash state model:

1. **IsoFLOP scatter** - each of the nine runs plotted as final loss vs parameter count, with distinct marker shapes by token count. Every point is keyboard-focusable and announces itself via an ARIA data-point role.
2. **Loss contour** - the fitted loss surface over (N, D), with the compute-optimal frontier overlaid. Canvas plus a 5 by 5 tabular mirror for screen readers.
3. **Budget slider** - move a single slider from 1e19 to 1e22 FLOPs and watch the compute-optimal (N, D, loss, ratio) update in real time. `aria-valuetext` announces the full summary, a polite live region debounces to 150 ms.
4. **Loss curves** - per-run training loss on a log x-axis. Each run has a distinct dash pattern plus colour so the plot is legible on greyscale too.
5. **Runs table** - sortable HTML table of all nine runs, column headers are buttons inside `<th>`, `aria-sort` updates on click.
6. **Residuals** - observed minus predicted final loss as a stem plot around the `y = 0` reference line.

The fit summary panel at the top reports the recovered (E, A, alpha, B, beta), 90 percent bootstrap intervals, and log-space R squared.

Nothing leaves your device. No backend. No telemetry. The whole site is 35 KB of CSS and JS plus a 220 KB `data/grid.json` payload.

## Architecture

```
+------------------------------------------------------------+
|                        index.html                           |
| (one page, landmarks, skip link, H1, live region, tablist) |
+------------+-----------------------------------------------+
             |
   +---------+-----------+---------------+------------------+
   |         |           |               |                  |
   v         v           v               v                  v
 css/      js/main.js   tabs.js          hash-state.js      theme.js
 tokens                 (APG manual)     (url codec)        (dark/light)
 base      panels:
 components   isoflop-scatter.js    (SVG scatter + table mirror)
              contour-plot.js       (Canvas + SVG frontier + table)
              budget-slider.js      (range + datalist + kpi grid)
              loss-curves.js        (SVG polylines, dash patterns)
              runs-table.js         (sortable, live-region announce)
              residuals-plot.js     (SVG stems + zero line)
              fit-summary.js        (kpi grid of recovered coefs)

                              |
                              v
                     data/grid.json (schema v1, 220 KB)
                     produced by scripts/generate_grid.py
                     or scripts/train_one.py
```

## Metrics

| Metric                                   | Value                                                   |
|------------------------------------------|---------------------------------------------------------|
| Scaling-law form                         | L = E + A / N^alpha + B / D^beta                        |
| Parameter grid (N)                       | 1.2M, 4.8M, 19.2M                                        |
| Token grid (D)                           | 10M, 40M, 160M                                           |
| Runs in grid                             | 9 (3 by 3 IsoFLOP)                                      |
| Recovered alpha (90% CI)                 | 0.349 (0.319 to 0.611)                                   |
| Recovered beta (90% CI)                  | 0.272 (0.247 to 0.376)                                   |
| Recovered irreducible E (90% CI)         | 1.656 (1.404 to 2.853)                                   |
| Token-to-parameter ratio at 1e21 FLOPs   | 72.9                                                     |
| Static bundle (CSS + JS + HTML)          | 35 KB uncompressed                                      |
| Grid payload (data/grid.json)            | 220 KB                                                   |
| Report (PDF)                             | 844 KB, 7100 body words, zero em/en dashes              |
| axe-core serious or critical violations  | 0 (dark and light themes)                                |
| Unit tests                               | 40 passing across 5 files, vitest                       |
| E2E tests                                | 14 passing including two axe variants, Playwright       |
| Cold build (grid + figures + report)     | under 15 seconds on MacBook Pro M2                      |

## Reproduce

Prerequisites: Node 20+, Python 3.11+.

```bash
# 1. Install node deps and run lint, unit tests
npm install
npm run lint
npm test

# 2. Install playwright chromium and run e2e tests
npx playwright install chromium
npm run test:e2e

# 3. Serve the site
python3 -m http.server 8001
# Open http://localhost:8001

# 4. Regenerate the synthetic grid (fast, ~3 seconds)
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python scripts/generate_grid.py

# 5. Regenerate the 6 report figures
python scripts/generate_figures.py

# 6. Rebuild the PDF report (asserts >= 7000 body words, zero em/en dashes)
python report/build_report.py

# 7. Optional: real TinyStories training for one configuration (~20 min on M2 GPU)
pip install -r requirements-train.txt
python scripts/train_one.py --n-params 4800000 --n-tokens 40000000 --out runs.jsonl
```

## Accessibility

Chinchilla Lite targets WCAG 2.2 AA across both themes and every interactive control. Evidence is cited in Appendix D of the report, in `e2e/accessibility.spec.js`, and in the axe-core runs that ship with CI.

- Semantic HTML, one H1, native landmarks, skip link as the first focusable element.
- Tabs follow the APG manual activation pattern, full keyboard support.
- One polite live region from load, for slider announcements and sort changes.
- Native range input for the budget slider, with `aria-valuetext`, paired `output`, and datalist tick marks.
- Point-addressable charts (IsoFLOP scatter, loss curves, residuals) expose every datum as `role="graphics-symbol"` with an `aria-label`.
- Pixel-dense charts (contour) pair a `role="img"` Canvas with a hidden but not `display:none` tabular mirror.
- No information is conveyed by colour alone - scatter shapes, curve dashes, and stem directions carry redundant encoding.
- Focus ring tokens, 2 pixel emerald outline with 2 pixel offset, 3:1+ against every background in both themes.
- Dark and light themes with verified contrast ratios above 4.5:1 for text and 3:1 for UI components.
- Reduced motion honoured on every animation.

Zero serious or critical violations reported by axe-core on initial load, dark and light themes.

## Directory

```
chinchilla-lite/
  README.md
  LICENSE
  .gitignore
  package.json, eslint.config.js, vitest.config.js, playwright.config.js
  pyproject.toml, requirements.txt, requirements-train.txt
  .github/workflows/ci.yml
  index.html
  css/  (tokens.css, base.css, components.css)
  js/   (main.js, tabs.js, hash-state.js, theme.js, live-region.js,
         fit-math.js, fit-summary.js,
         isoflop-scatter.js, contour-plot.js, budget-slider.js,
         loss-curves.js, runs-table.js, residuals-plot.js,
         svg-chart.js)
  data/ (grid.json)
  tests/ (fit-math, format, svg-chart, hash-state, fit-python-parity)
  e2e/   (smoke.spec.js, accessibility.spec.js)
  scripts/ (generate_grid.py, generate_figures.py, train_one.py)
  report/  (build_report.py, Chinchilla_Lite_Report.pdf)
  figures/ (fig_isoflop, fig_contour, fig_curves, fig_residuals,
            fig_budget_sweep, fig_intervals)
```

## CI

Two jobs on every PR:

1. **Node 20 job.** `npm ci`, `npm run lint`, `npm test`, install Playwright chromium, run the full end-to-end suite including two axe-core variants.
2. **Python 3.11 job.** Install `requirements.txt`, regenerate `data/grid.json`, diff against the committed file with a tolerance of 1e-6, rebuild the six report figures and the PDF, and scan every tracked text file for em-dashes or en-dashes with a hard-fail on either.

## References

- Hoffmann et al. 2022. Training Compute-Optimal Large Language Models. NeurIPS.
- Kaplan et al. 2020. Scaling Laws for Neural Language Models. arXiv 2001.08361.
- Besiroglu et al. 2024. Chinchilla Scaling, A Replication Attempt. arXiv 2404.10102.
- Porian et al. 2024. Resolving Discrepancies in Compute-Optimal Scaling. arXiv 2406.19146.
- Eldan and Li 2023. TinyStories. arXiv 2305.07759.
- W3C 2023. WCAG 2.2 W3C Recommendation.

Full list in `report/Chinchilla_Lite_Report.pdf`.
