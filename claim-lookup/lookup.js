"use strict";

const form = document.querySelector("#query");
const claimantInput = document.querySelector("#claimant");
const submitButton = form.querySelector(".search");
const status = document.querySelector("#status");
const results = document.querySelector("#results");
const items = document.querySelector("#items");
const resultTitle = document.querySelector("#result-title");
const encoder = new TextEncoder();
let queryVersion = 0;

// Old private links can still open the common lookup page.
if (new URLSearchParams(location.hash.slice(1)).has("code")) {
  history.replaceState(null, "", location.pathname + location.search);
}

function setStatus(message, isError = false) {
  status.textContent = message;
  status.dataset.error = String(isError);
}

function clearResults() {
  results.hidden = true;
  items.replaceChildren();
}

function normalizeName(value) {
  return value.normalize("NFKC").replace(/[\s\u0085\u001c-\u001f]+/g, "");
}

async function lookup(name) {
  const id = await crypto.subtle.digest("SHA-256", encoder.encode(`wish-claim-2026:${name}`));
  const key = Array.from(new Uint8Array(id), byte => byte.toString(16).padStart(2, "0")).join("");
  const response = await fetch("claims-by-name.json?v=20261209-name", {cache: "no-store", credentials: "omit"});
  if (!response.ok) throw new Error("records unavailable");
  const {byName, wishes} = await response.json();
  return (byName[key] || []).map(number => wishes[number]);
}

function make(tag, className, value) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = value;
  return node;
}

function showWishes(name, wishes) {
  for (const wish of wishes) {
    const card = make("li", "record", "");
    const top = make("div", "record-top", "");
    const meta = make("span", "meta", "");
    meta.append(make("strong", "child", wish.child), document.createTextNode(` · ${wish.grade}`));
    top.append(make("span", "number", `NO.${wish.number}`), meta);
    card.append(top, make("p", "gift", wish.gift), make("p", "school", wish.school));
    if (wish.review) card.append(make("p", "record-note", "这个编号有多条认领记录，准备礼物前请先联系协会核对。"));
    items.append(card);
  }
  resultTitle.textContent = `${name} 共认领 ${wishes.length} 份心愿`;
  results.hidden = false;
  setStatus("");
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  clearResults();
  const name = normalizeName(claimantInput.value);
  if (!name) {
    setStatus("请输入你认领时填写的姓名。", true);
    claimantInput.focus();
    return;
  }
  if (!globalThis.crypto?.subtle) {
    setStatus("当前浏览器暂不支持查询，请用 Safari 或其他较新的浏览器打开。", true);
    return;
  }

  const version = ++queryVersion;
  submitButton.disabled = true;
  setStatus("正在查询…");
  try {
    const wishes = await lookup(name);
    if (version !== queryVersion) return;
    if (!wishes?.length) {
      setStatus("未找到匹配的认领记录。请核对填表姓名，或联系协会志愿者。", true);
      return;
    }
    showWishes(name, wishes);
  } catch {
    if (version === queryVersion) setStatus("暂时无法加载认领记录，请稍后重试。", true);
  } finally {
    if (version === queryVersion) submitButton.disabled = false;
  }
});

form.addEventListener("input", () => {
  queryVersion++;
  submitButton.disabled = false;
  clearResults();
  setStatus("");
});

document.querySelector("#clear").addEventListener("click", () => {
  form.reset();
  clearResults();
  setStatus("");
  claimantInput.focus();
});

window.addEventListener("pagehide", () => {
  queryVersion++;
  form.reset();
  submitButton.disabled = false;
  clearResults();
  setStatus("");
});
