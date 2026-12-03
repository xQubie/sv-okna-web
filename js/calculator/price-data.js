"use strict";

// Remote prices are data. Downloaded JavaScript is never evaluated.
window.PriceData = (() => {
  const storageKey = "svokna-web-calculator:prices:v1";
  const bundled = structuredClone(window.SV_PRICES);
  const bundledVersion = "9c32955491a480336888c5e3cec3ac115b962415ee8cbb1484f70a16bccc10f8";
  const formulas = Object.freeze({engine:"6116d599b12df84a8ec16aeae273b461f122e2eccdcd52b531f401a1bd0ece38",ui:"653caec38d5f37ad549e14e361cb7abd1be683cb85b3ed482b76db95ac9bfb7c"});
  const compatible = value => value?.engine === formulas.engine && value?.ui === formulas.ui;
  const finitePrice = value => Number.isFinite(value) && value >= 0 && value <= 1e8;
  function validText(value) {
    return typeof value === "string" && value.length > 0 && value.length <= 300;
  }
  function validRow(name, row) {
    switch (name) {
      case 'colors':
        return validText(row[0]) && [0, 1].includes(row[1]) && finitePrice(row[2]) && [0, 1, 2].includes(row[3]);
      case 'glassOut':
      case 'glassIn':
        return validText(row[0]) && validText(row[1]) && finitePrice(row[2]) && finitePrice(row[3]) && row[3] > 0;
      case 'profile':
        return validText(row[0]) && row.slice(1,4).every(finitePrice) && typeof row[4] === 'string' && /^#[a-f0-9]{6}$/i.test(row[4])
          && Number.isInteger(row[5]) && [1, 5, 7].includes(row[5]);
      case 'handles':
        return Number.isInteger(row[0]) && row[0] >= 0 && row[0] <= 1000 && validText(row[1]) && finitePrice(row[2]);
      case 'hinges':
        return validText(row[0]) && finitePrice(row[1]);
      case 'grilling':
        return validText(row[0]) && validText(row[1]) && finitePrice(row[2])
          && row.slice(3,5).every(value => Number.isInteger(value) && value >= 1 && value <= 1000)
          && (row[5] === null || (Number.isInteger(row[5]) && row[5] >= 0 && row[5] <= 0xFFFFFF));
      default:
        return false;
    }
  }
  function validate(prices) {
    if (!prices || Array.isArray(prices) || typeof prices !== "object"
        || !Number.isFinite(prices.coeff) || prices.coeff <= 0 || prices.coeff > 100) return false;
    const tables = {colors:4, glassOut:4, glassIn:4, profile:6, handles:3, hinges:2, grilling:6};
    return Object.entries(tables).every(([name, width]) => {
      const rows = prices[name];
      if (!Array.isArray(rows) || rows.length < bundled[name].length || rows.length > 2000) return false;
      if (new Set(rows.map(row => row?.[0])).size !== rows.length) return false;
      if (!bundled[name].every(original => rows.some(row => row?.[0] === original[0]))) return false;
      if (["colors","profile","hinges","grilling"].includes(name) && !bundled[name].every((original,index) => rows[index]?.[0] === original[0])) return false;
      return rows.every(row => Array.isArray(row) && row.length === width && validRow(name,row));
    }) && prices.colors[0][0] === "Без отделки"
      && [10,11,12,13,14,15].every(id => prices.handles.some(row => row[0] === id))
      && ["4","4МФ","4зак","4мат"].every(id => prices.glassOut.some(row => row[0] === id))
      && ["4И","4зак","4мат"].every(id => prices.glassIn.some(row => row[0] === id));
  }
  let current = {prices:bundled, version:bundledVersion, checkedAt:null};
  let cacheSaved = true;
  try {
    const cached = JSON.parse(localStorage.getItem(storageKey));
    if (cached && validate(cached.prices) && /^[a-f0-9]{64}$/i.test(cached.version)) current = cached;
  } catch { /* The bundled price list remains available. */ }
  window.SV_PRICES = structuredClone(current.prices);
  const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
  function accept(message) {
    if (!validate(message.prices) || !/^[a-f0-9]{64}$/i.test(message.version)) throw Error("Формат прайса изменился. Сохранён последний проверенный прайс.");
    const changed = !same(current.prices, message.prices);
    const next = {prices:message.prices, version:changed ? message.version.toLowerCase() : current.version, checkedAt:message.checkedAt};
    current = next;
    cacheSaved = true;
    try { localStorage.setItem(storageKey, JSON.stringify(next)); }
    catch { cacheSaved = false; }
    return changed;
  }
  return {validate,accept,same,bundled,formulas,compatible,get current() { return current; },get cacheSaved() { return cacheSaved; }};
})();
