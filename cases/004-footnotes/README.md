# 004 · 表里的总数对了，脚注呢？

把 [第二案](../002-fagenson/followup.md) 的问题往前推一步。先不猜谁买了多少，只问同一页上的数字能不能互相解释。

| 文件 | 逐人核算 | 个人行之和与总计 | 总计脚注 |
| --- | --- | --- | --- |
| [QUBT 初稿 · 4 月 20 日](https://www.sec.gov/Archives/edgar/data/1758009/000121390026045699/ea0286926-01.htm) | 7 行吻合 | 28,201,145，吻合 | 未列 |
| [修订稿 · 4 月 29 日](https://www.sec.gov/Archives/edgar/data/1758009/000121390026049434/ea0286926-03.htm) | 第 6 条差 5,530 | 28,107,634，吻合 | 未列 |
| [正式稿 · 4 月 30 日](https://www.sec.gov/Archives/edgar/data/1758009/000121390026050296/ea0286926-04.htm) | 同上 | 28,107,634，吻合 | 未列 |
| [IonQ · 4 月 30 日](https://www.sec.gov/Archives/edgar/data/1824920/000119312526197487/ionq-20260430.htm) | 13 行吻合，1 行横杠 | 13 行小计等于总计，完整核算跳过 | 第 15 条差 700 |
| [Rigetti · 4 月 24 日](https://www.sec.gov/Archives/edgar/data/1838359/000110465926048555/tm261606-2_def14a.htm) | 8 行吻合 | 5,436,085，吻合 | 第 10 条吻合 |

以上均为 2026 年申报，比较的是各份文件自己列的股数。样本从观察名单中选取，不能据此估计披露差错率。同一处差额在修订稿和正式稿重复出现，只算一条线索。

### QUBT，第 34 页

五位董事的表列股数各增加 5,530。四人的脚注跟着变了。Shabani 的脚注仍是普通股 37,474 加已归属期权对应的 110,219，合计 147,693。新表列出 153,223。

**日期容易读错。** 三版持股表都指向登记日 4 月 27 日。初稿在 4 月 20 日就已提交，计算持股比例引用的是 4 月 17 日的 225,522,037 股。后两版改用 4 月 27 日的 225,522,137 股。这里比较文件版本，不能据此推断个人在哪一天取得股份。

[4 月 14 日的 Form 4](https://www.sec.gov/Archives/edgar/data/1758009/000121390026043662/xslF345X06/ownership.xml) 记录了 22,123 个 RSU，四分之一立即归属。22,123 ÷ 4 = 5,530.75。这里没有取整规则，不能用它直接补齐脚注。Fagenson 的十万股问题也仍然独立。

### IonQ，第 60–61 页

表列总计和脚注 15 都是 2,061,264。脚注内期权对应 123,809 股，直接持有 1,936,755 股，两项合计 **2,060,564**。再沿 13 条个人脚注分别相加，期权仍是 123,809，直接持有合计 1,937,455。差额落在直接持股这一项。Frankola 一栏是横杠，保留为空，不填成零。[同份文件的 PDF](https://www.sec.gov/Archives/edgar/data/1824920/000119312526197487/ionq-ionq_proxy_2026.pdf#page=67)

### Rigetti，第 34–35 页

先用八条个人脚注重算，再看总计脚注 10。普通股 1,399,354、期权对应 3,705,137、限制性股票单位对应 125,344、认股权证对应 206,250，正好是 **5,436,085**。这也提醒我们，表里的股数包含衍生权益。

## Reproduce or add another filing

Run in the current source checkout with Node 18+. [Evidence](evidence.json) contains typed, manually classified facts and primary links. Dates and the meaning of a note require human review.

```sh
node uncle.mjs case 4
node uncle.mjs reconcile IONQ --json
node uncle.mjs reconcile cases/004-footnotes/evidence.json
node scripts/footnotes.mjs
npm test
```

To check the transcription, save a linked SEC filing locally. Run `node scripts/check-source.mjs QUBT 2026-04-30 path/to/proxy.htm`. The script checks the named rows, note references, totals and multiset of component counts in these five layouts. It also accepts text selections containing the table and notes. It cannot validate the attribution of a number to a category or determine that categories are disjoint.

To check a different issuer, copy one object in `snapshots` into a new file with the same top-level array. Supply the ticker, form, filing date, stated ownership date, SEC HTML URL, rows and group. Each complete note needs a positive note number and a map of distinct share components. Use `partial`, `overlap` or `unavailable` for other notes. Use null for a dash. Mark group rollup `sum` only if addition is appropriate, otherwise `unknown` or `overlap`. The tool withholds the full rollup when membership coverage is incomplete. A positive gap means the printed value exceeds the sum. A match does not verify actual ownership.

The [review script](../../scripts/watch-cases.mjs) reads recent SEC indexes and lists filings since each definitive proxy. It covers proxy materials and annual reports for all three issuers, plus 3/4/5, 8-K and 10-Q follow-ups for QUBT, including amendments. It flags incomplete index windows. Entries stay on the list until the cutoff moves. No automated verdicts or writes to the repo. Run `node scripts/watch-cases.mjs` with SEC_USER_AGENT or `node scripts/watch-cases.mjs --offline data` with local submissions snapshots.
