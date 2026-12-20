# 字段对照（兰凌标准「PA01 出差报销申请_SAP」）

> 这些 `fd_…` 是**标准模板**的字段名。你们公司的表单若改过版，先用 `scripts/probe_form.js` 打印实际字段名，再对照本表改 `scripts/pa01_fill.js` 里对应的那一行。

## 表头

| 标签 | 字段 name（`extendDataFormInfo.value(…)` 内的） | 写法 |
|---|---|---|
| 主题 | `docSubject` | 文本，`部门-姓名-日期-事项-类型报销` |
| 报销申请人 | `fd_3329e15612ebe2.name` / `.id` | 通常页面自动带出当前登录人；脚本仍会写出差人员 |
| 报销日期 | `fd_39edee7a1eddda` | `YYYY-MM-DD`，**不要 blur**（会被格式化成带时间） |
| 事业部 | `fd_3d4cbdaea9019a`（select） | 选含文字（如「AI事业部」）的 option |
| 是否副总裁/总经理… | `fd_3d47e287c2c93a`（radio） | 选 `value=0`（否） |
| 出差事由 | `fd_39f1b6773f8398` | 文本 |
| 出差城市 | `fd_3f87e8fefd7e74` | 文本（城市名） |
| 原定/实际出差起止 | `fd_39f1b86f859be0` / `fd_39f1b8736889ac` / `fd_39f1b864764040` / `fd_39f1b86d7831ae` | 只能 `YYYY-MM-DD HH:mm`（不带秒） |
| 出差人员 | `fd_3329e15612ebe2.id` / `.name`，`fd_3e7f07996cb366` | 人员对象 id；脚本先写它 |
| 出差申请单号 | `fd_3d3c0b187f634a`（+`_text`） | relation，必须用选择器，不能手写 |
| HR1 申请金额 | `fd_3d3c0b7009e74c` | 关联单号后回填，不可手写 |
| HR1 成本中心 | `fd_3d3c0d87c9e720` | 同上 |
| HR1 申请日期 | `fd_3d3c0f69b6a44a` | 同上 |
| HR1 成本中心负责人 | `fd_3d49760c745b84` | 同上（OA 工号） |
| 公司代码 | `fd_39fe40fe6abaea`（+`_text`），名称 `fd_39f1ce0e8bdd6c` | 联动弹窗选 |
| 利润中心 | `fd_3a1f48fd5d6bf2`（+`_text`） | 联动弹窗选 |
| 收款人代码 | `fd_3a01a181d41ff0`（+`_text`）；名称 `fd_39f1cec28bfe22`；账号 `fd_39f1cec98353b6` | 联动弹窗选，自动带出账号 |
| 合同编号 | `fd_3f0a200b60cda6`（+`_text`），项目名称 `fd_3f0a200cd56010` | 见 SKILL 第 6 步「合同编号」 |
| 附件上传 | `input[name='__landray_filefd_39f1b7c442b9fe']` | `setInputFiles` 一次多文件 |
| 附件段落 | 正文「出差报告及附件上传」之后 300 字 | 数「成功」条数 ≥ 文件数 |

## 明细行（行数组字段名 `fd_39f1d0888d4778.{i}.…`）

| 标签 | 字段名 | 要点 |
|---|---|---|
| 起始/结束日期 | `fd_39f1d853f6d628` / `fd_39f1d8563d1df8` | `YYYY-MM-DD HH:mm` |
| 出差城市（省） | `fd_39f1d8598b1c70`（+`_name` 城市标签） | 手加行不联动，直接写省 + 「福建省 \| 厦门」 |
| 目的地公司 | `fd_3d4cc01da0e450` | 报销主体全称 |
| 支出类别 | `fd_39f1d882b12c4c`（select） | 交通费/住宿费/餐饮费/机票费/动车费/其他费 |
| 交易金额 | `fd_39f1d8a702e0dc` | 字符串 |
| 发票类型 | `fd_39fe456e2dd33e`（+`_text`） | select2 选项动态补，脚本会 `append option` 再设值 |
| 税率 | `fd_39ff39dc6384bc`（+`_text`） | 铁路 9 / 普票 3 / 纸质无票 0 |
| 成本中心 | `fd_39fe48ad35957c`（+`_text`），描述 `fd_39fe48a7d9a9fa` | |
| 记账金额 / 税额 | `fd_39fe4c9320c062` / `fd_39fe4c910b82ea` | 默认 = 金额 / 0 |
| 详细描述 | `fd_39f1da3de21960` | 时间、路线、票号 |
| 费用类型 / 科目 | `fd_3a1f484389e012` / `fd_39fe440be68626` | 如 差旅费 / 科目编号 |

## 关键按钮 / 弹窗

- 加明细行：找 `onclick` 含 `DocList_AddRow` 的 `span/a/div` 点击。
- 单号选择器：`div[textid='fd_3d3c0b187f634a_text']` → `Relation_Choose_Run(el)`；点之前 `remove()` 掉 `spinner_img_fd_3d3c0b187f634a`。
- 弹窗 iframe：`iframe[src*="relation_event_dialog"]`；里面 `input[name=List_Selected]`（radio）、`input[name=outerSearchCondition]`（搜索框）、`input[type=button][value=查询]`、`input[type=button][value=确定]`。
- 「关联文档」兜底：`div.lui_linkDoc_btn` → 分类树选「流程管理」→ iframe `KmReviewMain` 里按单号搜、勾行、确定（约 2~3 分钟，只作兜底）。
