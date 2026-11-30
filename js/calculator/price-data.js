"use strict";

// Remote prices are data. Downloaded JavaScript is never evaluated.
window.PriceData = (() => {
  const storageKey = "svokna-web-calculator:prices:v1";
  const bundled = structuredClone(window.SV_PRICES);
  const bundledVersion = "884f158b684a5c58fa86a742a7e2faaea907a807c980ba78653ac40ce570f24d";
  const formulas = Object.freeze({engine:"762a493f7a330305628b5ddbfb10448b439195953a7d5a7732aed442e5677dac",ui:"dabae8358101a453c7fcba08242a95db134c8b74b038cd3b170a1da55d4b0a20"});
  const compatible = value => value?.engine === formulas.engine && value?.ui === formulas.ui;
  const finitePrice = value => Number.isFinite(value) && value >= 0 && value <= 1e8;
  function validate(prices) {
    if (!prices || !Number.isFinite(prices.coeff) || prices.coeff <= 0 || prices.coeff > 100) return false;
    const tables = {colors:4, glassOut:4, glassIn:4, profile:5, handles:3, hinges:2};
    return Object.entries(tables).every(([name, width]) => {
      const rows = prices[name];
      if (!Array.isArray(rows) || rows.length < bundled[name].length || rows.length > 2000) return false;
      if (new Set(rows.map(row => row?.[0])).size !== rows.length) return false;
      if (!bundled[name].every(original => rows.some(row => row?.[0] === original[0]))) return false;
      if ((name === "colors" || name === "profile") && !bundled[name].every((original,index) => rows[index]?.[0] === original[0])) return false;
      return rows.every(row => Array.isArray(row) && row.length === width && row.every((cell, index) => {
        if (name === "profile" && index === 4) return typeof cell === "string" && /^#[a-f0-9]{6}$/i.test(cell);
        if (name === "handles" && index === 0) return Number.isInteger(cell) && cell >= 0 && cell <= 1000;
        if (index === 0 || ((name === "glassOut" || name === "glassIn" || name === "handles") && index === 1))
          return typeof cell === "string" && cell.length > 0 && cell.length <= 300;
        return finitePrice(cell);
      }));
    }) && prices.colors[0][0] === "Без отделки"
      && [10,11,12,13,14,15].every(id => prices.handles.some(row => row[0] === id))
      && ["4","4МФ","4зак","4мат"].every(id => prices.glassOut.some(row => row[0] === id))
      && ["4И","4зак","4мат"].every(id => prices.glassIn.some(row => row[0] === id))
      && prices.colors.every(row => [0,1].includes(row[1]) && [0,1,2].includes(row[3]))
      && prices.glassOut.every(row => row[3] > 0) && prices.glassIn.every(row => row[3] > 0);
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
