"use strict";

const form = document.querySelector("#query");
const claimantInput = document.querySelector("#claimant");
const codeInput = document.querySelector("#code");
const codePanel = document.querySelector("#code-panel");
const submitButton = form.querySelector(".search");
const status = document.querySelector("#status");
const results = document.querySelector("#results");
const items = document.querySelector("#items");
const resultTitle = document.querySelector("#result-title");
const encoder = new TextEncoder();
const tokenPattern = /^[A-Za-z0-9_-]{22}$/;
const params = new URLSearchParams(location.hash.slice(1));
let linkCode = params.get("code") || "";
let queryVersion = 0;

if (params.has("code")) {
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

function initialStatus() {
  setStatus(linkCode ? "已打开专属链接，请输入认领时填写的姓名。" : "请使用协会私发给你的专属链接，或填写查询码。");
}

function normalizeName(value) {
  return value.normalize("NFKC").replace(/[\s\u0085\u001c-\u001f]+/g, "");
}

function digest(domain, code, name) {
  return crypto.subtle.digest("SHA-256", encoder.encode(`wish-claim-v1:${domain}:${code}:${name}`));
}

function hex(bytes) {
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

function decode(value) {
  return Uint8Array.from(atob(value), char => char.charCodeAt(0));
}

async function lookup(name, code) {
  const [id, keyBytes] = await Promise.all([
    digest("id", code, name),
    digest("key", code, name)
  ]);
  const response = await fetch("records.json?v=1", {cache: "no-store", credentials: "omit"});
  if (!response.ok) throw new Error("records unavailable");
  const entry = (await response.json())[hex(id)];
  if (!entry) return null;
  const key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["decrypt"]);
  const plaintext = await crypto.subtle.decrypt({name: "AES-GCM", iv: decode(entry.iv)}, key, decode(entry.data));
  const record = JSON.parse(new TextDecoder().decode(plaintext));
  return record.name === name ? record.wishes : null;
}

function make(tag, className, value) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = value;
  return node;
}

function showWishes(wishes) {
  for (const wish of wishes) {
    const card = make("li", "record", "");
    const top = make("div", "record-top", "");
    top.append(make("span", "number", `NO.${wish.number}`), make("span", "meta", [wish.school, wish.grade].filter(Boolean).join(" · ")));
    card.append(top, make("p", "gift", wish.gift));
    if (wish.review) card.append(make("p", "record-note", "这个编号有多条认领记录，准备礼物前请先联系协会核对。"));
    items.append(card);
  }
  resultTitle.textContent = `本次查到 ${wishes.length} 份心愿`;
  results.hidden = false;
  setStatus(`已查到 ${wishes.length} 份心愿。`);
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  clearResults();
  const name = normalizeName(claimantInput.value);
  const code = codeInput.value.trim() || linkCode;
  if (!name) {
    setStatus("请输入你认领时填写的姓名。", true);
    claimantInput.focus();
    return;
  }
  if (!tokenPattern.test(code)) {
    codePanel.open = true;
    codeInput.focus();
    setStatus("请打开协会私发的专属链接，或粘贴完整查询码。", true);
    return;
  }
  if (!globalThis.crypto?.subtle) {
    setStatus("当前浏览器暂不支持查询。请用 Safari 或其他较新的浏览器打开专属链接。", true);
    return;
  }

  const version = ++queryVersion;
  submitButton.disabled = true;
  setStatus("正在查询…");
  try {
    const wishes = await lookup(name, code);
    if (version !== queryVersion) return;
    if (!wishes?.length) {
      setStatus("未找到匹配的认领记录。请核对姓名和专属链接，或联系协会志愿者。", true);
      return;
    }
    showWishes(wishes);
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
  initialStatus();
});

document.querySelector("#clear").addEventListener("click", () => {
  form.reset();
  linkCode = "";
  codePanel.open = false;
  clearResults();
  initialStatus();
  claimantInput.focus();
});

window.addEventListener("pagehide", () => {
  queryVersion++;
  form.reset();
  submitButton.disabled = false;
  clearResults();
  initialStatus();
});

initialStatus();
