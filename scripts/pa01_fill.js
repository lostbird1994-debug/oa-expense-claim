// PA01 出差报销「填到可提交状态」通用脚本（不点提交）
// 通用脚本，不含任何公司/趟次数据：全部从 JSON 参数文件读（oa、tripNo、subject、rows、attachments…）。
// 用法（ego-browser 不继承 shell 环境变量，参数路径要在脚本开头注入一行）：
//   { echo 'const PA01_PARAMS_PATH="/abs/path/params.json";'; cat scripts/pa01_fill.js; } > /tmp/run_pa01.js
//   ego-browser nodejs < /tmp/run_pa01.js
// 实测：整趟 16~18 秒（PA01 兰凌标准模板）。
const { readFileSync } = await import("node:fs");
// 参数文件路径：脚本前一行注入 const PA01_PARAMS_PATH="..."；默认 ./params.json
const PF = (typeof PA01_PARAMS_PATH !== "undefined" && PA01_PARAMS_PATH) || "./params.json";
const P = JSON.parse(readFileSync(PF, "utf8"));

const T0 = Date.now();
const step = (m) => console.log(((Date.now() - T0) / 1000).toFixed(1) + "s " + m);
// 表单地址 = 你的 OA 地址 + 模板 ID。模板 ID 是「PA01 出差报销申请」这张表单的编号，全公司共用，
// 已内置为默认值；表单改版换了号时在参数文件 oa.templateId 覆盖即可。OA 地址不内置（各公司不同）。
const DEFAULT_TEMPLATE_ID = "190c978de88e6c342c4fecd47c08979f";
if (!P.oa || !P.oa.baseUrl) { console.log("FAIL params missing oa.baseUrl"); process.exit(1); }
const TPL_ID = P.oa.templateId || DEFAULT_TEMPLATE_ID;
const URL = String(P.oa.baseUrl).replace(/\/+$/, "") + "/km/review/km_review_main/kmReviewMain.do?method=add&fdTemplateId=" + TPL_ID;
const NO = P.tripNo;
if (!NO || !P.subject || !P.rows || !P.rows.length || !P.attachments || !P.attachments.length) {
  console.log("FAIL params incomplete"); process.exit(1);
}
const fmt = (s) => (String(s).includes(" ") ? s : s + " 00:00");

const t = await useTaskSpace(P.taskSpace || 0);
const page = await t.newPage();
step("newPage " + page.label);

// 导航可能超时但页面已 commit：捕获后继续，不重复 goto
try {
  await page.goto(URL);
} catch (e) {
  step("goto timeout, continue: " + String(e.message || e).slice(0, 60));
}
await page.waitForFunction(() => !!document.querySelector('input[name="docSubject"]'), undefined, { timeout: 45000 });
step("form ready");

// 0) 出差人员必须先写（单号「选择」按钮靠它显出来；写在关联之后会清空 HR1 四格）
await page.evaluate(({ id, name }) => {
  const set = (n, v) => { const e = document.querySelector(`input[name="extendDataFormInfo.value(${n})"]`); if (e) { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); } };
  set("fd_3329e15612ebe2.id", id); set("fd_3329e15612ebe2.name", name); set("fd_3e7f07996cb366", id);
}, P.person);
step("person set");

// 1) 直接调单号 relation 选择器（跳过「关联文档」弹窗）
const direct = await page.evaluate(() => {
  const sp = document.getElementById("spinner_img_fd_3d3c0b187f634a"); if (sp) sp.remove();
  const el = document.querySelector("div[textid='fd_3d3c0b187f634a_text']");
  if (!el) return "noel";
  try { Relation_Choose_Run(el); } catch (e) { return "err " + e.message; }
  return "called";
});
step("direct relation " + direct);

let picked = "no";
{
  const dd = Date.now() + 25000;
  while (Date.now() < dd) {
    picked = await page.evaluate((NO) => {
      const fr = [...document.querySelectorAll("iframe")].find(x => /relation_event_dialog/.test(x.src || ""));
      if (!fr) return "nodlg";
      const d = fr.contentDocument;
      const hit = [...d.querySelectorAll("input[type=radio][name=List_Selected]")].find(rd => { const tr = rd.closest("tr"); return tr && (tr.innerText || "").includes(NO); });
      if (!hit) return "norow";
      hit.click();
      const btn = [...d.querySelectorAll("input[type=button]")].find(x => x.value === "确定");
      if (!btn) return "nobtn";
      btn.click();
      return "picked";
    }, NO);
    if (picked === "picked") break;
    await page.waitForTimeout(500);
  }
}
step("单号 " + picked);
if (picked !== "picked") { console.log("FAIL relation pick", picked); process.exit(3); }
await page.waitForFunction(() => { const e = document.querySelector('input[name="extendDataFormInfo.value(fd_3d3c0b187f634a)"]'); return e && e.value && e.value.length > 5; }, undefined, { timeout: 20000 });
const hr1 = await page.evaluate(() => { const g = n => { const e = document.querySelector(`input[name="extendDataFormInfo.value(${n})"]`); return e ? e.value : null; }; return { no: g("fd_3d3c0b187f634a"), amt: g("fd_3d3c0b7009e74c"), cc: g("fd_3d3c0d87c9e720"), date: g("fd_3d3c0f69b6a44a"), own: g("fd_3d49760c745b84") }; });
step("HR1四格 " + JSON.stringify(hr1));
if (!hr1.amt && hr1.amt !== "0" && hr1.amt !== "0.0") { console.log("FAIL hr1 empty", JSON.stringify(hr1)); process.exit(4); }

// 2) 表头
const hdr = await page.evaluate((C) => {
  const set = (n, v) => { const e = document.querySelector(`[name="extendDataFormInfo.value(${n})"]`); if (!e) return "miss:" + n; e.focus(); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); return e.value; };
  const sub = document.querySelector('input[name="docSubject"]'); sub.value = C.subject; sub.dispatchEvent(new Event("change", { bubbles: true }));
  const out = { sub: sub.value };
  out.date = set("fd_39edee7a1eddda", C.reimburseDate);
  const sel = document.querySelector('select[name="extendDataFormInfo.value(fd_3d4cbdaea9019a)"]');
  const o = [...sel.options].find(x => x.text.includes(C.businessUnit)); sel.value = o.value; sel.dispatchEvent(new Event("change", { bubbles: true }));
  const r0 = document.querySelector("input[name='extendDataFormInfo.value(fd_3d47e287c2c93a)'][value='0']"); r0.click();
  out.reason = set("fd_39f1b6773f8398", C.reason); out.city = set("fd_3f87e8fefd7e74", C.city);
  out.d1 = set("fd_39f1b86f859be0", C.departDates[0]); out.d2 = set("fd_39f1b8736889ac", C.departDates[1]);
  out.a1 = set("fd_39f1b864764040", C.actualDates[0]); out.a2 = set("fd_39f1b86d7831ae", C.actualDates[1]);
  return out;
}, P);
step("hdr " + JSON.stringify(hdr));
// 复核 HR1（表头联动可能清空）
const chk1 = await page.evaluate(() => { const g = n => { const e = document.querySelector(`input[name="extendDataFormInfo.value(${n})"]`); return e ? e.value : ""; }; return { no: g("fd_3d3c0b187f634a"), cc: g("fd_3d3c0d87c9e720") }; });
if (!chk1.no || !chk1.cc) { console.log("FAIL HR1 cleared after header", JSON.stringify(chk1)); process.exit(5); }

// 3) 三个联动弹窗：公司代码 / 利润中心 / 收款人
async function pickDialog(textid, query, match, tagname) {
  await page.evaluate((tid) => { const el = document.querySelector("div[textid='" + tid + "']"); if (el) el.click(); }, textid);
  const deadline = Date.now() + 15000;
  let ready = false;
  while (Date.now() < deadline) {
    ready = await page.evaluate(() => { const fr = [...document.querySelectorAll("iframe")].find(x => /relation_event_dialog/.test(x.src || "")); try { const d = fr && fr.contentDocument; return !!(d && d.querySelector("input[name=outerSearchCondition]")); } catch (e) { return false; } });
    if (ready) break;
    await page.waitForTimeout(300);
  }
  if (!ready) return "nodlg";
  await page.evaluate(({ query, tagname }) => {
    const fr = [...document.querySelectorAll("iframe")].find(x => /relation_event_dialog/.test(x.src || ""));
    const d = fr.contentDocument;
    [...d.querySelectorAll("input[name=outerSearchCondition]")].forEach(q => { q.value = (tagname ? (q.getAttribute("tagname") === tagname ? query : "") : query); q.dispatchEvent(new Event("input", { bubbles: true })); });
    [...d.querySelectorAll("input[type=button]")].find(x => x.value === "查询").click();
  }, { query, tagname });
  const d2 = Date.now() + 12000;
  let res = "norow";
  while (Date.now() < d2) {
    res = await page.evaluate(({ match }) => {
      const fr = [...document.querySelectorAll("iframe")].find(x => /relation_event_dialog/.test(x.src || ""));
      if (!fr) return "nodlg";
      const d = fr.contentDocument;
      const hit = [...d.querySelectorAll("input[type=radio][name=List_Selected]")].find(rd => { const tr = rd.closest("tr"); return tr && (tr.innerText || "").includes(match); });
      if (!hit) return "norow";
      hit.click();
      const btn = [...d.querySelectorAll("input[type=button]")].find(x => x.value === "确定");
      if (!btn) return "nobtn";
      btn.click();
      return "picked";
    }, { match });
    if (res === "picked") break;
    await page.waitForTimeout(400);
  }
  return res;
}
step("公司代码 " + await pickDialog("fd_39fe40fe6abaea_text", P.company.query, P.company.match));
step("利润中心 " + await pickDialog("fd_3a1f48fd5d6bf2_text", P.profitCenter.query, P.profitCenter.match));
step("收款人 " + await pickDialog("fd_3a01a181d41ff0_text", P.payee.query, P.payee.match, P.payee.tagname));
await page.waitForFunction(() => { const e = document.querySelector('input[name="extendDataFormInfo.value(fd_3a01a181d41ff0)"]'); return e && e.value; }, undefined, { timeout: 15000 });
const dl = await page.evaluate(() => { const g = n => { const e = document.querySelector(`input[name="extendDataFormInfo.value(${n})"]`); return e ? e.value : null; }; return { code: g("fd_39fe40fe6abaea"), codeN: g("fd_39f1ce0e8bdd6c"), pc: g("fd_3a1f48fd5d6bf2"), payee: g("fd_3a01a181d41ff0"), payeeN: g("fd_39f1cec28bfe22"), acct: g("fd_39f1cec98353b6") }; });
step("联动结果 " + JSON.stringify(dl));

// 4) 明细行
const ROWS = P.rows;
for (let i = 0; i < ROWS.length; i++) {
  await page.evaluate(() => { [...document.querySelectorAll("span,a,div")].find(x => /DocList_AddRow/.test(x.getAttribute("onclick") || "")).click(); });
  await page.waitForFunction((n) => !!document.querySelector(`[name="extendDataFormInfo.value(fd_39f1d0888d4778.${n}.fd_39f1d853f6d628)"]`), i, { timeout: 15000 });
}
step(ROWS.length + " 行已建");
const rowsRes = await page.evaluate(({ ROWS, D }) => {
  const out = [];
  ROWS.forEach((r, i) => {
    const P0 = `fd_39f1d0888d4778.${i}.`;
    const get = n => document.querySelector(`[name="extendDataFormInfo.value(${P0}${n})"]`);
    const set = (n, v) => { const e = get(n); if (!e) { out.push("miss:" + i + "." + n); return; } e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
    set("fd_39f1d853f6d628", r.sd); set("fd_39f1d8563d1df8", r.ed);
    set("fd_39f1d8598b1c70", r.province); set("fd_39f1d8598b1c70_name", r.cityLabel);
    set("fd_3d4cc01da0e450", r.dest || D.companyName);
    const sel = get("fd_39f1d882b12c4c"); const o = [...sel.options].find(x => x.text === r.cat); sel.value = o.value; sel.dispatchEvent(new Event("change", { bubbles: true }));
    set("fd_39f1d8a702e0dc", r.amt);
    const it = get("fd_39fe456e2dd33e");
    ["增值税专用发票", "增值税普通发票", "非增值税专用发票或无发票"].forEach(t => { if (![...it.options].some(o => o.text === t)) { const op = document.createElement("option"); op.value = t; op.text = t; it.appendChild(op); } });
    const iop = [...it.options].find(x => x.text === r.inv); it.value = iop.value; it.dispatchEvent(new Event("change", { bubbles: true }));
    const tx = get("fd_39fe456e2dd33e_text"); if (tx) tx.value = r.inv;
    const rr = get("fd_39ff39dc6384bc"); rr.value = r.rate; rr.dispatchEvent(new Event("change", { bubbles: true }));
    const rt = get("fd_39ff39dc6384bc_text"); if (rt) rt.value = r.rate;
    set("fd_39fe48ad35957c", r.cc || D.cc); set("fd_39fe48ad35957c_text", r.cc || D.cc); set("fd_39fe48a7d9a9fa", r.ccDesc || D.ccDesc);
    set("fd_39fe4c9320c062", r.tf || r.amt); set("fd_39fe4c910b82ea", r.tax || "0");
    set("fd_39f1da3de21960", r.desc);
    set("fd_3a1f484389e012", r.ty || D.ty); set("fd_39fe440be68626", r.subj || D.subj);
  });
  return out;
}, { ROWS, D: { companyName: P.company.name, cc: P.defaults.cc, ccDesc: P.defaults.ccDesc, ty: P.defaults.ty, subj: P.defaults.subj } });
step("明细填写 " + JSON.stringify(rowsRes));

// 5) 附件（一次多文件）+ 合同编号/项目名称
await page.setInputFiles("input[name='__landray_filefd_39f1b7c442b9fe']", P.attachments);
const nAtt = P.attachments.length;
await page.waitForFunction((n) => { const t = document.body.innerText; const i = t.indexOf("出差报告及附件上传"); const seg = i >= 0 ? t.slice(i, i + 900) : ""; return (seg.match(/成功/g) || []).length >= n; }, nAtt, { timeout: 90000 });
step("附件 " + nAtt + " 个成功");
await page.evaluate((C) => { const set = (n, v) => { const e = document.querySelector(`input[name="extendDataFormInfo.value(${n})"]`); if (e) { e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); } }; set("fd_3f0a200b60cda6_text", C); set("fd_3f0a200b60cda6", C); set("fd_3f0a200cd56010", C); }, P.contract || "无");

// 6) 回读
const chk = await page.evaluate((n) => {
  const g = n2 => { const e = document.querySelector(`[name="extendDataFormInfo.value(${n2})"]`); return e ? (e.tagName === "SELECT" ? e.options[e.selectedIndex].text : e.value) : null; };
  const P0 = "fd_39f1d0888d4778.";
  const rows = [];
  for (let i = 0; i < n; i++) { const gg = k => { const e = document.querySelector(`[name="extendDataFormInfo.value(${P0}${i}.${k})"]`); return e ? (e.tagName === "SELECT" ? e.options[e.selectedIndex].text : e.value) : null; }; rows.push([gg("fd_39f1d853f6d628"), gg("fd_39f1d8563d1df8"), gg("fd_39f1d8598b1c70"), gg("fd_39f1d8598b1c70_name"), gg("fd_3d4cc01da0e450"), gg("fd_39f1d882b12c4c"), gg("fd_39f1d8a702e0dc"), gg("fd_39fe456e2dd33e_text"), gg("fd_39ff39dc6384bc_text"), gg("fd_39fe48ad35957c_text"), gg("fd_39fe4c9320c062"), gg("fd_39fe4c910b82ea"), gg("fd_3a1f484389e012"), gg("fd_39fe440be68626"), gg("fd_39f1da3de21960")].join("|")); }
  const txt = document.body.innerText.replace(/\s+/g, " ");
  const i = txt.indexOf("出差报告及附件上传");
  return { sub: document.querySelector('input[name="docSubject"]').value, date: g("fd_39edee7a1eddda"), code: g("fd_39fe40fe6abaea"), codeN: g("fd_39f1ce0e8bdd6c"), bu: (() => { const e = document.querySelector("select[name='extendDataFormInfo.value(fd_3d4cbdaea9019a)']"); return e ? e.options[e.selectedIndex].text : null; })(), pc: g("fd_3a1f48fd5d6bf2"), payee: g("fd_3a01a181d41ff0"), payeeN: g("fd_39f1cec28bfe22"), acct: g("fd_39f1cec98353b6"), no: g("fd_3d3c0b187f634a"), hr1amt: g("fd_3d3c0b7009e74c"), hr1cc: g("fd_3d3c0d87c9e720"), hr1date: g("fd_3d3c0f69b6a44a"), hr1own: g("fd_3d49760c745b84"), reason: g("fd_39f1b6773f8398"), city: g("fd_3f87e8fefd7e74"), d: [g("fd_39f1b86f859be0"), g("fd_39f1b8736889ac"), g("fd_39f1b864764040"), g("fd_39f1b86d7831ae")], contract: g("fd_3f0a200b60cda6") + "/" + g("fd_3f0a200cd56010"), rows, att: txt.slice(i, i + 300) };
}, ROWS.length);
step("DONE " + JSON.stringify(chk).slice(0, 3000));
console.log("label " + page.label + " (未提交，可提交状态)");
