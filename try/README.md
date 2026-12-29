# Uncle Watch · 核对持股变化

打开 [index.html](index.html) 即可离线使用。先核对 Rigetti 的两张表，再选「用自己的申报表」。也可以看 [QUBT 的 3 月 11 日申报](index.html?ticker=QUBT&asof=2026-03-11&filing=0001213900-26-026432)，核对只看卖出和看完整第一张表时的不同结果。

- 选中多份 Form 4 或 4/A 的 XML 拖进页面，或粘贴 XML。输入同一发行人的表。文件不会上传。导入的原始 XML 只留在当前页面。
- 申报日取 SEC 的 Filing Date。文件名满足 `YYYY-MM-DD_##########-##-######.xml` 时日期会自动填好。申报日缺失时只做单表计算。填好日期后再点「重新核对」。所附两个 XML 样本摘自对应的 SEC 文件，移除了地址、职务与签名部分。
- 选择另一对，或单选一份表展开每笔交易和脚注。点申报日期打开 SEC 原文，访问原文需要联网。查脚注时可在「股东大会文件」下载录入模板。只接受手动结构化的持股表，见 [填写说明](../cases/004-footnotes/README.md)。
- 样本的「这次核对的链接」包含公司、日期和申报编号。同一版本的网页能还原选择。本地文件地址只在该位置有效。导出的 JSON 有检查明细和原始字段，请在分享自己导入的材料前核对内容。
- `?lang=en` switches to English. `?lang=zh` selects Chinese. Use `#search`, `#import`, `#notes`, `#batch` or `#how` to open a particular task. The sample supports `?ticker=RGTI&asof=2026-06-10`. A specific filing can use `filing`, and a pair uses `previous` plus `next`, all as SEC accession numbers.

## 缓存核对

[coverage.csv](coverage.csv) 列出了全部五家公司的结果。重建时，程序取现有本地公司目录中含 submissions.json 的全部公司，用最近索引中每个唯一的 Form 4 和 4/A 编号去匹配缓存。各公司的索引日期不同。较早的独立索引档案未计入，数据也不代表随机公司样本。

共列出 966 份，缺 329 份 XML，另有 9 份的发行人与目标不符。其余 628 份按申报日期截断、按交易日排序。只比同一家公司、持有人和证券名称下的直接持股整股。交易日期重叠、无法确定原表的修订、联名或混合持仓会阻断比较。详情见 [traceBalances](../lib/trace.mjs)。导出全部比较可核对申报编号、交易行、原文链接、差额和跳过原因。

243 对可比记录中，8 对有差额，其中 2 对的申报顺序与交易顺序相反。一个事件可影响多对记录。原因仍待独立复核，CSV 的 verifiedFalsePositives 留空。GOOG 和 POET 没有可比的两张表。

在「五家公司的核对结果」中展开「逐对看差额线索」。程序保留每一对原始差额，再核对修订脚注和申报先后。选中的日期必须已能看到相关文件。

- IONQ 的 [修订表 F2](https://www.sec.gov/Archives/edgar/data/1824920/000120919123003292/doc4a.xml) 明确记录 2,568,381 股的调整。[原表](https://www.sec.gov/Archives/edgar/data/1824920/000120919122049937/doc4.xml)期末 6,618,648，修订后 4,050,267。两对方向相反的差额都涉及这张修订表，不能重复计算为两次转让。
- 另两对 IONQ 差额分别为 −77,520 和 +77,520。三份表按交易日期排序有差额，换成申报日期排序，前后余额就能接上。程序展示这三份申报的链接，保留原因待核。
- 其余四处未通过上述两种检查。八对涉及多少独立事件、是否存在真实错误，仍需结合更多原件复核。

在同一页可以亲手补回被藏起来的表。程序挑出连续三份原表且两次余额都衔接的记录，暂时拿掉中间那份再调用同一比较函数。190 组里有 165 组出现差额。各组可以重叠，仅用于检验漏表影响。真实误报率未知。

## 其他公司与新申报

同源本地服务可提供 `GET /api/filings?ticker=RGTI&asof=2026-06-10`，其中 asof 可省略。网页接收 `{ticker, asof, forms:[{filed, accession, url, xml}], coverage}`，其中 filed 为申报日，url 为 SEC 原文，coverage 是覆盖范围说明。网页不需要保存 SEC 联系信息。联网查询只对 localhost、127.0.0.1 或 [::1] 启用。样本默认使用缓存，选择「查到今天」才读取更新。独立单文件不提供后台监视。

在仓库根目录运行以下命令也可以查别的股票代码。联网前在本机配置 `SEC_USER_AGENT`，见 [仓库说明](../README.md)。只查已有缓存时使用 `--offline`。

```sh
node uncle.mjs trace RGTI --history --limit all --json
node uncle.mjs trace RGTI --as-of 2026-06-10 --offline --json
```

## 构建与验证

使用 Node.js 18 或更高版本，在仓库根目录运行。默认从现有 index.html 读取冻结的公开字段。显式加 `--refresh` 才重新扫描本机 data 目录。发布前检查目录里的公司是否适合公开。

```sh
node try/build.mjs --check
node --test try/ledger.test.mjs
node try/build.mjs
node try/build.mjs --refresh --check
```

更新界面请修改 template.html 和 view.js。ledger.mjs 负责字段选取、单表计算、批次统计与漏表对照。构建脚本将现有解析、核对逻辑与数据一并内嵌，单文件运行无需外部脚本。重新扫描时会用完整解析结果验证精简字段再次核对后的每一条结果。

另有两项可选检查。已安装 jsdom 时运行 `node try/dom.mjs`，也可设置 `JSDOM_MODULE` 指向本地模块。安装 Playwright 与 Chromium 后运行 `node try/browser.mjs`，也可设置 `PLAYWRIGHT_MODULE` 和 `CHANNEL`。浏览器脚本以离线环境检查 320、390、820 和 1280 像素宽度。
