# Uncle Watch

Check an insider’s share balance across SEC filings. Use your own Form 4 XML or look up a ticker with the CLI.

**[Compare two filings](https://peachmo16.github.io/PeachMo16/try/uncle/index.html?lang=en)** · [Use the CLI](#use-the-cli) · [中文](https://peachmo16.github.io/PeachMo16/try/uncle/index.html?lang=zh)

<a href="https://peachmo16.github.io/PeachMo16/try/uncle/index.html?lang=en"><img src="docs/cover.svg" width="620" alt="Trace a one-share difference across two Form 4 filings"></a>

**Example** · One filing reports **34,675** shares. The next implies **34,674** before the grant. Open either balance to inspect the transaction and footnotes.

<details>
<summary><b>Check the two Form 4 rows · 核对前后两张表</b></summary>

In the Rigetti example, Alissa Fitzgerald’s [January 2 sale](https://www.sec.gov/Archives/edgar/data/1838359/000112329226000023/form4.xml) left **34,675** shares. Work backward from the [June 9 grant](https://www.sec.gov/Archives/edgar/data/1838359/000112329226000855/form4.xml) and you get **43,882 − 9,208 = 34,674**.

That leaves **one share** between the two balances. These are direct holdings in a cached 2026 sample. A missing filing, transfer, split or change in reporting scope could affect a comparison. The records alone cannot explain this difference.

[Explore all eight gaps](https://peachmo16.github.io/PeachMo16/#trace) · [Download offline](https://github.com/PeachMo16/uncle-watch/raw/refs/heads/main/docs/trace.html?download=1) · [Source rows](cases/trace.json) · [Comparison logic](lib/trace.mjs)

</details>

## Use the CLI

Use Node.js 18 or later. The last command checks all eight sample gaps offline and exits silently on success.

```sh
git clone https://github.com/PeachMo16/uncle-watch.git
cd uncle-watch
node scripts/trace.mjs --check
```

To check a ticker, set `SEC_USER_AGENT` locally to your name or organization and a contact email. The [SEC receives this information](https://www.sec.gov/about/developer-resources) with each request. Keep it out of commits.

```sh
node uncle.mjs trace RGTI
```

Replace `RGTI` with any ticker on the SEC list. By default, `trace` reads up to 200 recent Form 4 and 4/A XML files. It compares direct holdings of the same security for the same person and company. The saved report lists gaps, source rows and skipped filings.

## More cases

<details>
<summary><b>IonQ · Can the total match while its footnote falls short?</b></summary>

IonQ’s 13 numeric rows add to **2,061,264** shares, exactly the group total. Note 15 splits it into **123,809 + 1,936,755**. Which part is off?

[Check the footnotes](https://peachmo16.github.io/PeachMo16/#footnotes) · [Download offline](https://github.com/PeachMo16/uncle-watch/raw/refs/heads/main/docs/footnotes.html?download=1) · English / 中文

<details>
<summary><b>Check note 15 · 核对脚注</b></summary>

The two components sum to 2,060,564. The individual notes give the same option count and 700 more direct shares. One personal row has a dash, so the full membership check stays open. [Read note 15](https://www.sec.gov/Archives/edgar/data/1824920/000119312526197487/ionq-20260430.htm).

In QUBT’s table, the group sum works but one individual note is short by 5,530. Rigetti’s eight rows and group note reconcile. These are arithmetic checks on selected documents.

[Five filings and method](cases/004-footnotes/README.md) · [Source checker](scripts/check-source.mjs) · [Check for later filings](scripts/watch-cases.mjs)

</details>

</details>

<details>
<summary><b>QUBT · Which timeline is real?</b></summary>

Each square is a QUBT sale. It lights up if a qualifying 8-K follows within 30 days. One row keeps the actual sale dates. The other two shift them a week earlier or later, leaving every filing date fixed.

![Parallel Timelines. A has 17 matches out of 20, B has 16, C has 18.](docs/board.svg)

[Shuffle and play](https://peachmo16.github.io/PeachMo16/#parallel) · [Download offline](https://github.com/PeachMo16/uncle-watch/raw/refs/heads/main/docs/parallel.html?download=1) · English / 中文

<details>
<summary><b>Reveal the answer to the board above</b> · 揭晓原始时间线</summary>

**B is real. Both invented calendars have more matches.**

A starts seven days earlier. C starts seven days later. The two extra squares in C come from [one sale](https://www.sec.gov/Archives/edgar/data/1758009/000121390025046135/ownership.xml) and [another](https://www.sec.gov/Archives/edgar/data/1758009/000121390025046137/ownership.xml) on May 19, 2025. The [June 20 filing](https://www.sec.gov/Archives/edgar/data/1758009/000121390025056038/0001213900-25-056038-index.html) was 32 days away. Move both starting points forward a week and it’s 25 days away. One filing changes two squares.

This exercise uses calendar days, including holidays. It tests how a counting rule behaves. These counts alone cannot establish intent or statistical significance.

**真实时间线是 B。** 两条虚构时间线的命中数都更高。把 5 月 19 日的两行一起往后挪七天，到 6 月 20 日的间隔就从 32 天变成 25 天。同一份公告，点亮两格。[查原始案卷](cases/003-calendar/README.md)

</details>

</details>

<details>
<summary><b>Four cases with original filings · 中文案卷</b></summary>

| Run | Question | What changed on a closer read |
| --- | --- | --- |
| `node uncle.mjs case 1` | [卖到零股之后，他还握着什么？](cases/001-zero-balance/README.md) | A director sold 200,986 shares. Footnote F2 on the zero balance excludes options covering **400,000** shares. |
| `node uncle.mjs case 2` | [十万股到底是哪天卖完的？](cases/002-fagenson/README.md) | F1 says September 12. The rows add to **95,000** by then. The last 5,000 appear on September 15. [Follow the later holdings →](cases/002-fagenson/followup.md) |
| `node uncle.mjs case 3` | [卖出之后就发公告，很巧吗？](cases/003-calendar/README.md) | **16 of 20** sale rows precede an 8-K within 30 days. They point to just **four** next filing dates. Even **393 of 518** eligible calendar days precede one. |
| `node uncle.mjs case 4` | [表里的总数对了，脚注呢？](cases/004-footnotes/README.md) | QUBT and IonQ have gaps at different levels. Rigetti serves as a control. |

[Calendar data](cases/003-calendar/evidence.json) · [Calendar method](lib/parallel.mjs) · [Ownership tables](cases/004-footnotes/evidence.json)

</details>

## Command reference

<details>
<summary><b>Offline cases, tests and browser examples</b></summary>

From the repository root, run the cases with bundled data. They need no runtime dependencies or SEC contact address.

```sh
node uncle.mjs case 3 --json
node uncle.mjs reconcile IONQ --json
npm test
```

`reconcile` also accepts a [manually annotated JSON file](cases/004-footnotes/README.md#reproduce-or-add-another-filing). The [v0.5.0 release](https://github.com/PeachMo16/uncle-watch/releases/download/v0.5.0/uncle-watch-0.5.0.tgz) includes the first three cases. Use a source checkout for case 4, `trace`, `reconcile` and `parallel`.

### Rebuild the browser examples

`node scripts/trace.mjs` rebuilds [the comparison](docs/trace.html) from [14 public Form 4 and 4/A extracts](cases/trace.json). Each pair lists the two accession numbers and the observed difference. The build rechecks all eight differences from signed Table I rows. Coverage counts come from the original cached run. The extracts contain only the filings needed for those pairs.

`node scripts/footnotes.mjs` rebuilds the [ownership tables](docs/footnotes.html). [Parallel Timelines](docs/parallel.html) covers 61 calendars. The CLI accepts custom shifts.

```sh
node uncle.mjs parallel QUBT
node uncle.mjs parallel QUBT --offsets -14,0,14 --json
```

This command uses the bundled QUBT case. It accepts whole calendar days from −547 to +547, always includes the original, and excludes rows without a complete 30-day window from each denominator. Run `node scripts/parallel-exhibit.mjs` followed by `node scripts/parallel-board.mjs` to redraw the exhibit and the board.

</details>

<details>
<summary><b>Live EDGAR access, cached data and trace</b></summary>

See [Use the CLI](#use-the-cli) for the SEC contact setting. Cached data and generated reports live under `data/` by default.
The Monday [leaderboard](LEADERBOARD.md) uses [WATCHLIST](WATCHLIST) and the `SEC_USER_AGENT` repository secret. Check the date on the snapshot.

### Compare the same person’s balances

```sh
node uncle.mjs trace RGTI --as-of 2025-12-31 --history --limit all --json
node uncle.mjs trace RGTI --offline --json
```

Use a ticker from the SEC company list. `--offline` needs locally cached ticker and submission indexes and ownership XML. Check coverage for missing documents and stale indexes.

The check follows a single owner and issuer by CIK, comparing whole shares of the same direct Table I security. It sets aside overlapping dates and broken row sequences. A filing-date cutoff applies before amendment matching. The full report includes signed rows, balance notes, coverage and exclusions. Look in `data/<ticker>/trace-<date>.json` or use `--json` for stdout.

`trace` flags reversed filing order. An ambiguous or partial amendment blocks the comparison across it.

### History coverage options

```
node uncle.mjs rate QUBT --history --limit all
node uncle.mjs actions QUBT --history --limit 500
```

`who` reads all advertised indexes and all supported XMLs unless `--limit N`
is supplied. `rate`/`actions` retain their recent-list, 200-XML default. `--history`
adds old indexes; `--limit all` removes the XML cap. The offering/shell dimensions
still use the recent index, preserving their existing definition. Changing the
ownership window can change the other dimensions; compare reports with the same
coverage, not just the same ticker.

Every fetch records loaded XMLs, unsupported non-XML filings, omitted filings,
failed downloads, failed/missing historical indexes and stale-cache use. Older
text-only documents remain unparsed. A failed history page never silently becomes
an empty history. Overlapping index pages are deduplicated by accession. Network
requests have timeouts and stay paced below SEC's published request limit.

### `uncle actions <TICKER>` — the raw feed

Lists parsed transactions, newest first. Sales carry a plan-status label, including unknown when the checkbox evidence is unavailable.

### `uncle tickets` — the leaderboard

Lists rated tickers by score and identifies each ticker’s highest component.

</details>

<details>
<summary><b>story · Which filings were public by a given day?</b></summary>

```sh
node uncle.mjs story QUBT --as-of 2026-09-04 --limit all
node uncle.mjs story QUBT --as-of 2026-09-04 --limit all --json
```

A 548-day timeline shows the trade date, Form 4 filing date and the nearest qualifying
8-K filing date in the following 30 days. The report flags whether the Form 4 had
been filed by then. Same-day order stays unknown. Several sellers can point to one
announcement. The calendar comparison counts overlapping windows once per start day
and includes weekends. It is a descriptive check, with no matched control group.

The input is non-derivative S rows with no 10b5-1 indication. Joint owners share
one row. A missing price is allowed. Plan-indicated and unknown rows are counted
separately. Amendments, empty item lists and exhibits alone stay visible in JSON
but cannot create a new match. The tool reads filing metadata only. Short windows
are excluded from both rates. Check reported index and XML coverage before interpreting
a missing match. `--as-of` also loads older index pages. The default cap is 200 XMLs.
The story command never needs price data and writes its own dated file.

</details>

<details>
<summary><b>who · Compare one person’s history across issuers</b></summary>

Use a reporting owner's CIK to examine their observed history. `who` follows
the SEC's older submission-index files and downloads every supported ownership XML
by default, grouped by **issuer CIK** so ticker and name changes stay together and
two people with the same name stay apart. It covers what EDGAR still serves, not
every trade of a lifetime — and it prints what it couldn't get.

```
node uncle.mjs who 1215183
node uncle.mjs who 1215183 --as-of 2025-09-17 --recent-days 90
node uncle.mjs who 1215183 --limit 200 --json
```

The report compares the most recent 90 calendar days with the preceding 1,095
days **at each issuer separately**. It shows selling/buying days, sale months,
plan-status counts and, when the record supports it, the recent median reported
sale value per selling day divided by that person's baseline median. Multiple
transaction rows on one day are combined so splitting an order does not create
extra selling days. It does not pool prices or dollar baselines across companies.

The size ratio is withheld if the baseline has fewer than five selling days or
less than 180 days between its first and last sale, if price/security/ownership
basis is missing or mixed, if joint-owner filings obscure attribution, or if
known coverage gaps affect the comparison period. Those minimums are display
heuristics, not validated predictors. Values are reported units, without
currency, inflation or stock-split normalization. A ratio is a descriptive change,
not a probability of misconduct or a return signal. Calendar-month lists do not
implement the Cohen/Malloy/Pomorski routine/opportunistic classifier.

`--as-of` excludes later filings **before** resolving amendments, so a later
correction cannot rewrite an earlier report. Transaction dates after the cutoff
are excluded too. This is a day-level reconstruction from currently retrievable
filings, not an archived intraday market-data snapshot. The default cutoff is
today in UTC. The JSON includes raw transaction timelines, accession numbers,
filing dates, acceptance timestamps, source links, excluded records and coverage.

For the dated Fagenson example, the observed issuers are:

```
FAGENSON ROBERT B (CIK 1215183) · as of 2025-09-17
57/57 supported XML filings loaded; no download failures or limit omissions

  RWY    RENT WAY INC               2003 → 2006    6 filings
  DSS    DOCUMENT SECURITY SYSTEMS  2004 → 2018   26 filings
  TQ     CASH TECHNOLOGIES          2007           1 filing
  NHLD   NATIONAL HOLDINGS          2012 → 2021   15 filings
  QUBT   Quantum Computing Inc.     2021 → 2025    6 filings
```

The QUBT window contains five observed selling days and none in its baseline window. The size ratio is unavailable.

Reports save to `data/people/<CIK>/history.json`; an explicit cutoff saves to
`history-YYYY-MM-DD.json`. Use `--data-dir <directory>` to isolate a run. Name
lookup searches cached insiders and refuses ambiguous matches; a CIK is direct.

The first [case file: the zero with a footnote](cases/001-zero-balance/README.md)
follows Michael Turmelle's QUBT option exercise and sale. His reported common-stock
balance reached zero; footnote F2 separately described options underlying 400,000
shares. The case links 23 ownership filings across three issuers and keeps an
unresolved vesting-date discrepancy visible.

`who` JSON now retains each filing's `footnotes`, `holdings`,
`derivativeTransactions`, `derivativeHoldings` and `remarks`. Transaction
`footnoteRefs.fields` connects a specific balance, price or ownership field to its
notes. Those tables provide reading context; they do not enter sale comparisons
or establish a person's total economic exposure. Read the notes beside a zero.

</details>

<details>
<summary><b>rate · Evidence behind the score and historical examples</b></summary>

```sh
node uncle.mjs rate QUBT
```

The weighted score helps prioritize filings to read. The six dimensions cover plan indications, clusters of sellers, rising fractions sold, price concentration, offering filings and issuer history. Open-market buying is shown separately and carries no weight. The [implementation](lib/score.mjs) records each component and its evidence.

The **uncle exit zone** describes the price band of observed sales. A percentage uses the row's sold shares divided by
sold shares plus the reported post-sale balance. A zero can coexist with options,
indirect holdings or another security. Check the balance-specific footnotes and filing link.

The following two examples are historical snapshots from earlier runs. Prices and
scores change as filings, market data and coverage change.

```
🐀 $QUBT · UNCLE RATE 83/100

  No 10b5-1 indication  87   20 of 23 status-known sells filed with no 10b5-1 indication
  Cluster density      100   4 strict 10-day windows with ≥2 insiders selling
  Ladder acceleration  100   one insider escalated 53% → 100% of each reported row balance (~$573k) in 3 days
  Exit discipline       74   5 sells inside $15.02–$16.88 (12% band)
  Dilution engine      100   27 offering/shelf filings
  Shell history         30   fresh 12(g) registration (a common reverse-merger route)

  · Open-market insider buying: none observed (not scored)

  uncle exit zone: $11.70–$15.62 (median $15.02) · last close $8.46
```

```
🐀 $GOOG · UNCLE RATE 17/100

  No 10b5-1 indication   0   0 of 306 status-known sells filed with no 10b5-1 indication
  Cluster density        0   no multi-insider sell clusters
  Ladder acceleration    0   no escalating multi-day sell ladders worth ≥ $25,000
  Exit discipline        0   no insider with ≥3 sells lacking a 10b5-1 indication
  Dilution engine      100   30 offering/shelf filings (mostly bond 424B2s — see limitations)
  Shell history          0   no name changes or fresh registrations on file

  · Open-market insider buying: none observed (not scored)
```

<p align="center">
  <img src="assets/radar-qubt.svg" width="46%" /> <img src="assets/radar-goog.svg" width="46%" />
</p>

</details>

## Honest limitations

<details>
<summary><b>Coverage, scoring and SEC documentation</b></summary>

The scores have no independent validation as return predictors. Timing and checkbox status do not establish motive or legality.

- The parser distinguishes 10b5-1 indicated, no indication and unknown. Missing indications before April 2023 count as unknown. A missing indication cannot rule out a plan. Unknown rows are excluded from scoring and still appear in the observed sales price range.
- Foreign issuer coverage varies by period and exemption. The 20-F, 40-F and 6-K flags prompt a coverage check. Local reporting systems such as SEDI are outside the data here.
- Standard ownership history groups undated amendments by issuer, owners and period. A named original filing date narrows the replacement. Multiple owners can share the same row. The stricter `trace` check requires one owner and a unique amendment match.
- The dilution dimension counts all offering paperwork — a mega cap's bond 424B2s score the same as a shell's equity ATM. Read the evidence line, not just the number.
- Submissions and prices are cached for 24h. Ownership XMLs are retained and
  reused locally; amendments have separate accessions. A local cache is not proof
  of what was publicly available at every historical instant.
- `who` analyzes non-derivative transactions; derivative tables and standalone
  holdings are retained as evidence and are not converted into sales. Issuer history can include a holdings
  filing without a purchase/sale event. Known omissions are not proof of absence.
- Price-context ratios for sales before the available daily-price feed are now
  unavailable; the tool never substitutes a later quote for an earlier sale.
- The weights and the $25k ladder floor are hand-tuned on a handful of anchors, not backtested. This is a reading tool, not a trading system.

- [SEC submissions API and older index files](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)
- [SEC developer access and request limits](https://www.sec.gov/about/developer-resources)
- [SEC 2026 foreign-insider reporting overview and exemptions](https://www.sec.gov/about/divisions-offices/division-corporation-finance/holding-foreign-insiders-accountable-act-section-16a-reporting-requirements)

</details>

<details>
<summary><b>Scoring changelog</b></summary>

**v0.5.0** — Three offline cases, an 8-K timeline and links from balance fields to
their own footnotes. The score weights are unchanged. This release also rejects
unsupported flags, so a historical cutoff cannot be silently ignored.

**v0.4 (local development)** — historical submission indexes, explicit coverage,
CIK-based person/issuer continuity, and an independent personal-history report.
As-of filtering precedes amendment handling; 3/A and 5/A cannot erase a Form 4.
Unsupported/missing files remain visible, and historical price context never
borrows a future quote. FPI coverage wording updated for the 2026 rule change.
The six scoring formulas and weights remain scoring version 3; personal behavior
comparisons do not enter the composite.

**v0.3 (2026-09-01)** — three fixes from a second code read, each with a test:

- Form 4/A dedupe dropped innocent siblings: within one (issuer, owners, period) group,
  any amendment used to erase *every* original — a grant filed a week before a corrected
  sale went missing. Amendments now replace only the original whose filing date they
  name; an undated amendment keeps the old conservative behaviour.
- v0.2's "refuse to guess" about pre-2023 plan status only reached the ratio dimension;
  cluster density, ladder acceleration, and exit discipline still treated every
  unknown-status sell as unscheduled. All six scored dimensions now use only sells that
  affirmatively lack a 10b5-1 indication, and print the excluded count. The exit zone
  (unscored) keeps them, labeled.
- Ladder acceleration had no value floor: a 50% → 100% exit of a hundred-dollar stake
  scored 100, same as a seven-figure one. A run must now be worth ≥ $25k to count.

On the two README anchors nothing moved (QUBT 83, GOOG 17); the fixes bite on
tickers with pre-2023 histories, corrected filings, or token-sized insiders.

Also in v0.3: the SEC User-Agent lost its parenthesised URL — sec.gov started
answering 403 to it, which broke every fresh clone — and a failed EDGAR/Yahoo
fetch now falls back to a stale local cache with a loud warning instead of crashing.

**v0.2 (2026-08-30)** — scoring semantics audited against the 1974–2003 insider-trading
literature by [gold-digger](https://github.com/PeachMo16/gold-digger), a sibling project
that digs up old research and points it at live systems. The audit found a mislabeled
citation and two semantic overclaims; this release fixes them:

- Renamed "Opportunistic ratio" → "No 10b5-1 indication" and removed the CMP 2012
  citation from the filter: their routine/opportunistic split is behavioral (calendar
  regularity across years), not plan-checkbox status, and never validated this filter.
- Plan status became three-valued around the April 2023 checkbox rule; pre-2023
  "opportunistic counts skew high" is fixed by refusing to guess.
- Removed "Net insider flow" from the composite (an all-sell/zero-buy mega cap scored
  100 on it — absence of buying is not evidence of danger). Open-market buying is now
  an unscored counter-signal. Remaining six weights renormalized.

Deferred until the full texts are read: a Kahle (2000)–style event feature (abnormal
insider selling *before* an equity/convertible issue) and a real behavioral
routine/opportunistic classifier worthy of the CMP name.

</details>

Research only. No investment advice. · [MIT](LICENSE)
