// probe_form.js —— 填单前自检：打开你的 PA01 新增页，列出页面上所有字段（name/id）与中文标签，
// 用来核对 SKILL.md 里的 fd_… 字段名是否与你们公司的表单一致。只读，不改任何值、不提交。
//
// 用法：
//   { echo 'const PA01_PARAMS_PATH="/abs/path/params.json";'; cat scripts/probe_form.js; } > /tmp/probe.js
//   ego-browser nodejs < /tmp/probe.js
//
// 输出：DONE 一行 JSON，含 subject 字段是否存在、字段清单（name → 附近中文标签）。
const { readFileSync } = await import("node:fs");
const PF = (typeof PA01_PARAMS_PATH !== "undefined" && PA01_PARAMS_PATH) || "./params.json";
const P = JSON.parse(readFileSync(PF, "utf8"));
// 模板 ID 已内置为默认（PA01 出差报销申请，全公司共用）；表单改版换号时在参数文件 oa.templateId 覆盖
const DEFAULT_TEMPLATE_ID = "190c978de88e6c342c4fecd47c08979f";
if (!P.oa || !P.oa.baseUrl) { console.log("FAIL params missing oa.baseUrl"); process.exit(1); }
const TPL_ID = P.oa.templateId || DEFAULT_TEMPLATE_ID;
const URL = String(P.oa.baseUrl).replace(/\/+$/, "") + "/km/review/km_review_main/kmReviewMain.do?method=add&fdTemplateId=" + TPL_ID;

const t = await useTaskSpace(P.taskSpace || 0);
const page = await t.newPage();
try { await page.goto(URL); } catch (e) { console.log("goto timeout, continue"); }
const ok = await page.waitForFunction(() => !!document.querySelector('input[name="docSubject"]'), undefined, { timeout: 45000 }).then(() => true).catch(() => false);
if (!ok) {
  const txt = await page.evaluate(() => (document.body.innerText || "").replace(/\s+/g, " ").slice(0, 300));
  console.log("FAIL form not ready (可能未登录或模板 id 不对): " + txt);
  process.exit(2);
}

const res = await page.evaluate(() => {
  const fields = [];
  document.querySelectorAll("input[name], select[name], textarea[name]").forEach(e => {
    const n = e.getAttribute("name") || "";
    if (!n || n === "docSubject") return;
    // 找最近的中文标签：往前找兄弟节点的纯文本
    let label = "";
    let pr = e.parentElement;
    for (let i = 0; i < 5 && pr && !label; i++) {
      const txt = (pr.innerText || "").replace(/\s+/g, " ").trim();
      if (txt && txt.length < 60 && /[\u4e00-\u9fa5]/.test(txt)) label = txt;
      pr = pr.parentElement;
    }
    fields.push({ n: n.replace("extendDataFormInfo.value(", "").replace(")", ""), label: label.slice(0, 40), tag: e.tagName, type: e.type || "" });
  });
  // 去重
  const seen = new Set(); const out = [];
  fields.forEach(f => { if (!seen.has(f.n)) { seen.add(f.n); out.push(f); } });
  return { count: out.length, fields: out.slice(0, 200) };
});
console.log("DONE " + JSON.stringify(res).slice(0, 6000));
console.log("label " + page.label + " (只读探测，未改任何字段)");
