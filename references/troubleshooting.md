# 报错对照（都在实际流程里踩过）

## 环境
| 现象 | 原因 / 处理 |
|---|---|
| `ego-browser: command not found` | 没装 ego lite，或 PATH 没生效。跑 `scripts/ensure-ego-browser.sh`（macOS）/ `.ps1`（Windows）；装完用户要完成 ego lite 首次引导；再 `export PATH="$HOME/.local/bin:$PATH"`，或重开终端 |
| `Unknown command: skill` | ego-browser 版本旧。**先问用户同意**，再 `ego-browser upgrade`；仍不行就按 `https://lite.ego.app/` 重装 |
| `ego-browser nodejs` 里读不到环境变量 | 它不继承 shell 环境变量。参数路径用脚本第一行 `const PA01_PARAMS_PATH="…"` 注入（SKILL 第 5 步给了拼装命令） |
| macOS「无法验证开发者」 | 系统设置 → 隐私与安全性 → 仍要打开；安装脚本已尝试去隔离属性 |
| Windows UAC 窗口不见 | 看任务栏或窗口后面，点「是」；脚本每 30 秒提示一次，最多等 10 分钟 |

## 页面 / 导航
| 现象 | 原因 / 处理 |
|---|---|
| `goto timeout` | 页面其实已 commit。脚本会捕获并继续等 `docSubject`；**不要重复 goto** |
| 等不到 `docSubject`、正文是登录页 | OA 登录态掉了。把 ego lite 窗口留给用户登录（SSO/扫码），绝不问账号密码；登完再跑 |
| `PageEvaluationTimeoutError … renderer probably hung` | 页面卡死。关掉这个 page，新开一个再跑；不要在原页面硬等 |
| 页面一堆 `miss:字段名` | 表单版本对不上。跑 `scripts/probe_form.js`，对照 `references/field-map.md` 校准字段名后再填 |
| 同一弹窗反复点、整页变灰遮罩 | 每点一次叠一层 mask。**换全新 taskSpace** 重开同一 URL（实测能恢复），不要在旧页面死磕 |
| 弹窗 iframe 有高度、正文为空 | 联动偶发加载失败。等 3~5 秒再读；仍空说明本轮不可靠，停下来告诉用户哪几格没成；连续两次不行换新 taskSpace |
| 弹窗搜索有多个输入框，填了一个却搜出 0 条 | 各输入框带不同的 `tagname`（如 `KOSTL`/`KTEXT`、`PARTNER`/`NAMEORG1`），只能填对得上的那个，其余留空 |
| 「关联文档」点搜索弹「请先选择分类」 | 分类树「当前路径」为空。接受 alert，等 2 秒，路径通常已变成「流程管理」，再搜 |
| 勾了行点确定仍报未选 | 这类 iframe 里的勾选要按坐标真点（`page.mouse.click`），`el.click()` 不生效；点完回读 `checked===true` |

## 填单
| 现象 | 原因 / 处理 |
|---|---|
| `FAIL params incomplete` | 参数文件缺 `tripNo` / `subject` / `rows` / `attachments`，或没有 `oa.baseUrl`（模板 ID 有内置默认值，不写也行） |
| `FAIL relation pick nodlg` | 单号弹窗没开出来：先确认「出差人员」写过（单号「选择」按钮靠它显示）；`spinner_img` 要 remove；两次不行换新 taskSpace，或走「关联文档」兜底 |
| `FAIL relation pick norow` | 弹窗里没有含该单号的行：单号写错、单还没生效、或出差人不是本人 |
| 报「单号不能为空」 | 单号是关系字段，手写无效，必须选择器选中 |
| `FAIL hr1 empty` / 四格空 | 关联后四格（金额、成本中心、申请日期、负责人）没回填。**先写人员再关联单号**；顺序反了会清空四格 |
| 报「不是日期时间类型」 | 出差四个日期和明细起止只能 `YYYY-MM-DD HH:mm`；`YYYY-MM-DD`、带秒都报错。报销日期是纯日期且不要 blur |
| 发票类型下拉只有「请选择」 | select2 选项动态补的。脚本会先 `append option`（增值税专用发票 / 增值税普通发票 / 非增值税专用发票或无发票）再设值并同步 `_text` |
| 附件传了但 `attachmentIds` 为空 | 不要拿它当判据。看正文「出差报告及附件上传」段落里「成功」条数 ≥ 文件数 |
| 附件名还是发票号 | 上传前必须改 `费用项目_金额_单据类型`，否则财务退回 |
| 点「选择」点到旁边「清空」 | 每点一次联动都回读完值 + 名称字段；空了当失败重来，不能带空值往下填 |

## 提交
| 现象 | 原因 / 处理 |
|---|---|
| 提交后没有单号 | 别问用户。去「我的流程中心 → 我创建的」，第一行就是新单，拿单号/状态/节点/处理人 |
| 被财务退回 | 逐条核对：缺电子付款审批表？金额与票不符？发票类型/税率错？主题不合格式？附件没改名？同一事项退回三次可能被视为恶意报销，别盲目重提 |
