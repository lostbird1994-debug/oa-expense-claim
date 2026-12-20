# oa-expense-claim — 蓝凌 OA 差旅费报销（PA01）通用技能

写给**没碰过 OA 自动化的人**：把一批差旅票据整理好，检测/安装浏览器，登录一次 OA，然后一趟一个参数文件、约 20 秒把「PA01 出差报销申请」填到可提交状态，逐项确认后才提交。

## 放进你的 agent

1. 把整个目录放到 agent 的技能目录，保持目录名 `oa-expense-claim`：
   - LivingBot：`<工作区>/skills/oa-expense-claim/`
   - 其它支持 Agent Skills 的 agent：它的 `skills/` 目录下
2. 文件结构：
   ```
   oa-expense-claim/
   ├── SKILL.md
   ├── README.md
   ├── scripts/pa01_fill.js
   ├── scripts/probe_form.js
   ├── scripts/ensure-ego-browser.sh
   ├── scripts/ensure-ego-browser.ps1
   ├── templates/params.example.json
   ├── templates/票据清单.md
   ├── references/field-map.md
   ├── references/troubleshooting.md
   └── references/expense-policy.md
   ```
3. 跟 agent 说：「用 oa-expense-claim 技能帮我报这趟差旅费」，然后按它问的答。

## 你需要准备

- 这一趟所有票据电子件（PDF / 照片），放进 `~/Desktop/报销/NN_…/`；网约车要发票 + 行程单。
- 出差申请单号（`HR1New…` 这类）。
- 你的 OA 地址（如 `https://oa.你的公司.com`）。
- PA01 出差报销申请这张表单的「模板 ID」：同一种单据全公司共用一个号，每个人、每张单都一样。拿法：OA 里点开「我要发起 → 出差报销申请」，看地址栏里 `fdTemplateId=` 后面那串，复制下来就行；不会看就把整条地址发过来。
- OA 登录自己做（不给我密码）。

## 依赖

- `ego-browser`（随 [ego lite](https://lite.ego.app/) 安装）——没有就自动装，macOS / Windows 脚本在 `scripts/`。
- Node 18+（`ego-browser nodejs` 运行时自带）。

## 安全与隐私

- 不带任何公司/个人数据；参数文件（含收款账号等）存 `runs/` 并已在 `.gitignore`，建议 `chmod 600`。
- 不会替你点「提交」；提交前会把回读结果逐项列给你确认。
- 不读取、不记录、不输出账号密码 / Cookie / token。

## 许可证

MIT（见 `LICENSE`）。
