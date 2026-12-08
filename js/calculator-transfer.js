(function () {
  'use strict';
  const MAGIC = 'svokna-calculator-backup';
  const KEYS = Object.freeze(['svokna-web-calculator:orders:v1', 'svokna-web-calculator:prices:v1']);
  const BACKUP_KEY = 'svokna-web-calculator:transfer-backup:v1';
  const MAX_BYTES = 8 * 1024 * 1024;
  const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
  const fail = text => { throw new Error(text); };
  function bounded(text) {
    if (typeof text !== 'string' || text.length > MAX_BYTES || new TextEncoder().encode(text).length > MAX_BYTES) fail('Файл переноса слишком большой.');
    return text;
  }
  function tree(value, depth = 0, budget = {nodes:0}) {
    if (++budget.nodes > 250000 || depth > 32) fail('Слишком сложные данные переноса.');
    if (typeof value === 'number' && !Number.isFinite(value)) fail('Некорректное число в данных.');
    if (typeof value === 'string' && value.length > 1024 * 1024) fail('Слишком длинное поле в данных.');
    if (value && typeof value === 'object') for (const key of Object.keys(value)) {
      if (['__proto__', 'prototype', 'constructor'].includes(key)) fail('Недопустимое поле в данных.');
      tree(value[key], depth + 1, budget);
    }
  }
  function parse(text) {
    bounded(text);
    let value;
    try { value = JSON.parse(text); } catch { fail('Не удалось прочитать JSON-файл.'); }
    tree(value);
    return value;
  }
  function svg(text) {
    if (typeof text !== 'string' || !text.trim() || text.length > 1024 * 1024) fail('Некорректный чертёж изделия.');
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) fail('Чертёж содержит неподдерживаемые объявления.');
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    if (doc.querySelector('parsererror') || doc.documentElement.localName !== 'svg') fail('Не удалось прочитать чертёж изделия.');
    const allowed = new Set(['svg','g','rect','path','line','polyline','polygon','circle','ellipse','text','tspan','defs','clipPath','mask','pattern','linearGradient','radialGradient','stop','title','desc']);
    for (const node of doc.querySelectorAll('*')) {
      if (!allowed.has(node.localName)) fail('Чертёж содержит неподдерживаемые элементы.');
      for (const attr of node.attributes) {
        const name = attr.localName.toLowerCase(), value = attr.value;
        if (name.startsWith('on') || ['href','src','style','base'].includes(name)) fail('Чертёж содержит внешние или активные элементы.');
        if (/url\s*\(/i.test(value) && !/^url\(\s*#[A-Za-z0-9_:.\-]+\s*\)$/.test(value)) fail('Чертёж содержит внешние ресурсы.');
      }
    }
  }
  function order(value) {
    if (!plain(value) || !Array.isArray(value.items) || value.items.length > 1000) fail('Некорректный список изделий.');
    for (const key of ['customer','contact','address','notes']) if (own(value,key) && typeof value[key] !== 'string') fail('Некорректные данные заказа.');
    for (const key of ['delivery','discount']) if (own(value,key) && (!Number.isFinite(value[key]) || Math.abs(value[key]) > 1e12)) fail('Некорректная сумма заказа.');
    if (own(value,'proposal') && (!plain(value.proposal) || ['prefix','date','suffix'].some(k => own(value.proposal,k) && typeof value.proposal[k] !== 'string'))) fail('Некорректный номер предложения.');
    for (const item of value.items) {
      if (!plain(item) || !plain(item.config)) fail('Некорректное изделие.');
      const c = item.config;
      if (![70,78].includes(c.type) || !Number.isFinite(c.width) || c.width <= 0 || c.width > 100000 || !Number.isFinite(c.height) || c.height <= 0 || c.height > 100000 || !Number.isInteger(c.quant) || c.quant < 1 || c.quant > 100000) fail('Некорректные размеры или количество изделий.');
      if (!Array.isArray(c.sashes) || c.sashes.length < 1 || c.sashes.length > 4 || c.sashes.some(s => !plain(s) || !Number.isInteger(s.type) || s.type < 0 || s.type > 11)) fail('Некорректные створки изделия.');
      if (!plain(c.fan) || !Number.isInteger(c.fan.type) || c.fan.type < 0 || c.fan.type > 4 || !Number.isFinite(c.fan.height)) fail('Некорректная фрамуга изделия.');
      for (const key of ['material','glass','glassOut','glassIn','handleColor']) if (typeof c[key] !== 'string') fail('Некорректные параметры изделия.');
      for (const key of ['one','goods','mount','demo']) if (!Number.isFinite(item[key]) || item[key] < 0 || item[key] > 1e15) fail('Некорректная стоимость изделия.');
      svg(item.svg);
      for (const key of ['hardwareSpecs','additionalSpecs']) if (own(item,key) && (!Array.isArray(item[key]) || item[key].length > 100 || item[key].some(row => !Array.isArray(row) || row.length !== 2 || row.some(cell => typeof cell !== 'string')))) fail('Некорректная спецификация изделия.');
    }
  }
  function orders(text) {
    const value = parse(text);
    if (!plain(value) || (!own(value,'draft') && !own(value,'archive') && !own(value,'business'))) fail('В файле нет заказов калькулятора.');
    if (own(value,'draft')) order(value.draft);
    if (own(value,'archive')) {
      if (!Array.isArray(value.archive) || value.archive.length > 1000) fail('Некорректный архив заказов.');
      value.archive.forEach(order);
    }
    if (own(value,'business')) {
      if (!plain(value.business)) fail('Некорректные реквизиты.');
      for (const key of ['prefix','name','address','phone','messengerPhone']) if (own(value.business,key) && typeof value.business[key] !== 'string') fail('Некорректные реквизиты.');
      if (own(value.business,'showLogo') && typeof value.business.showLogo !== 'boolean') fail('Некорректные настройки логотипа.');
    }
    return value;
  }
  function prices(text) {
    const value = parse(text);
    if (!plain(value) || !/^[a-f0-9]{64}$/i.test(value.version || '') || !plain(value.prices) || !Number.isFinite(value.prices.coeff) || value.prices.coeff <= 0 || value.prices.coeff > 100) fail('Некорректный кэш прайса.');
    for (const name of ['colors','glassOut','glassIn','profile','handles','hinges']) {
      const rows = value.prices[name];
      if (!Array.isArray(rows) || !rows.length || rows.length > 2000 || rows.some(row => !Array.isArray(row) || row.length < 2 || row.length > 12 || row.some(cell => cell !== null && typeof cell !== 'string' && typeof cell !== 'number'))) fail('Некорректная таблица кэша прайса.');
    }
    if (value.checkedAt != null && (typeof value.checkedAt !== 'string' || !Number.isFinite(Date.parse(value.checkedAt)))) fail('Некорректная дата кэша.');
    // Imported data is only a cache. PriceData and PriceGate retain their own live-network validation.
    return {...value, fresh:false, provenance:'cache'};
  }
  function validateRecords(records) {
    if (!plain(records) || Object.keys(records).length !== KEYS.length || KEYS.some(key => !own(records,key))) fail('Файл содержит неподдерживаемые хранилища.');
    const result = {};
    for (const key of KEYS) {
      const raw = records[key];
      if (raw !== null && typeof raw !== 'string') fail('Некорректный формат записи хранилища.');
      result[key] = raw === null ? null : key === KEYS[0] ? (orders(raw), raw) : JSON.stringify(prices(raw));
    }
    return result;
  }
  function decode(text) {
    const value = parse(text);
    if (!plain(value) || value.magic !== MAGIC || value.version !== 1 || typeof value.createdAt !== 'string' || value.createdAt.length > 40 || !Number.isFinite(Date.parse(value.createdAt)) || Object.keys(value).some(k => !['magic','version','createdAt','records'].includes(k))) fail('Это не резервная копия калькулятора версии 1.');
    return {magic:MAGIC, version:1, createdAt:value.createdAt, records:validateRecords(value.records)};
  }
  function rawRecords(storage) { return Object.fromEntries(KEYS.map(key => [key,storage.getItem(key)])); }
  function capture(storage = localStorage) {
    const records = rawRecords(storage), warnings = [];
    if (records[KEYS[0]] !== null) orders(records[KEYS[0]]);
    if (records[KEYS[1]] !== null) try { records[KEYS[1]] = JSON.stringify(prices(records[KEYS[1]])); } catch {
      records[KEYS[1]] = null; warnings.push('Повреждённый кэш прайса не включён. Цены будут проверены заново.');
    }
    const envelope = {magic:MAGIC,version:1,createdAt:new Date().toISOString(),records};
    const text = JSON.stringify(envelope); bounded(text);
    return {envelope,text,warnings,empty:KEYS.every(k=>records[k]===null)};
  }
  function summary(records) {
    const data = records[KEYS[0]] === null ? {} : orders(records[KEYS[0]]);
    return {draftItems:data.draft?.items?.length || 0,archivedOrders:data.archive?.length || 0};
  }
  async function replace(text, options = {}) {
    const imported = decode(text), storage = options.storage || localStorage, before = rawRecords(storage);
    if (KEYS.some(key => before[key] !== null)) {
      const count = summary(imported.records);
      const accepted = await (options.confirm || window.confirm)('На новом адресе уже есть данные калькулятора. Заменить их данными из файла/старого адреса?\nИзделий в черновике: '+count.draftItems+'; заказов в архиве: '+count.archivedOrders+'.\nТекущие данные будут сохранены в резервной копии.');
      if (!accepted) return {success:false,cancelled:true};
    }
    if (options.isActive && !options.isActive()) return {success:false,cancelled:true};
    if (KEYS.some(key => storage.getItem(key) !== before[key])) fail('Данные изменились во время переноса. Повторите попытку.');
    const backup = JSON.stringify({magic:MAGIC,version:1,createdAt:new Date().toISOString(),records:before});
    // A backup must fit before either of the two destination records is touched.
    try { storage.setItem(BACKUP_KEY,backup); }
    catch { fail('Не удалось создать резервную копию. Освободите место и повторите перенос. Текущие данные не изменены.'); }
    try {
      for (const key of KEYS) imported.records[key] === null ? storage.removeItem(key) : storage.setItem(key,imported.records[key]);
      if (KEYS.some(key => storage.getItem(key) !== imported.records[key])) fail('Не удалось проверить сохранение данных.');
    } catch (error) {
      try {
        for (const key of KEYS) storage.removeItem(key);
        for (const key of KEYS) if (before[key] !== null) storage.setItem(key,before[key]);
        if (KEYS.some(key => storage.getItem(key) !== before[key])) throw Error('Rollback verification failed');
      } catch {
        fail('Перенос не завершён. Резервная копия сохранена; исходные данные на старом адресе не изменены.');
      }
      fail('Не удалось записать данные. Прежние данные восстановлены. Освободите место и повторите перенос.');
    }
    return {success:true,cancelled:false,backupKey:BACKUP_KEY,summary:summary(imported.records)};
  }
  let downloadUrl;
  function download(storage = localStorage) {
    const copy = capture(storage);
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    downloadUrl = URL.createObjectURL(new Blob([copy.text],{type:'application/json;charset=utf-8'}));
    const link = document.createElement('a'); link.href=downloadUrl; link.download='svokna-calculator-backup-'+new Date().toISOString().slice(0,10)+'.json';
    document.body.append(link); link.click(); link.remove(); return copy;
  }
  function installSettings() {
    const settings = document.getElementById('settings');
    if (!settings || document.getElementById('calculator-storage-tools')) return;
    const section = document.createElement('section');section.id='calculator-storage-tools';section.style.cssText='display:grid;gap:12px;margin:20px 0';
    const title=document.createElement('strong');title.textContent='Резервная копия заказов';
    const save=document.createElement('button');save.type='button';save.textContent='Сохранить резервную копию';
    const load=document.createElement('button');load.type='button';load.textContent='Импортировать заказы';load.id='calculator-import';
    const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.hidden=true;input.id='calculator-import-file';
    const status=document.createElement('p');status.setAttribute('role','status');status.style.cssText='margin:0;line-height:1.45';
    save.onclick=()=>{try{const result=download();status.textContent=result.warnings.join(' ') || 'Сохраните JSON-файл в безопасном месте.';}catch(e){status.textContent=e.message;}};
    load.onclick=()=>input.click();
    input.onchange=async()=>{
      const file=input.files?.[0];if(!file)return;
      try{if(file.size>MAX_BYTES)fail('Файл переноса слишком большой.');load.disabled=true;const result=await replace(await file.text());if(result.success){status.textContent='Данные перенесены. Открываем калькулятор…';location.replace(cleanUrl());}else status.textContent='Импорт отменён. Текущие данные сохранены.';}catch(e){status.textContent=e.message;}finally{load.disabled=false;input.value='';}
    };
    section.append(title,save,load,input,status);settings.append(section);
  }
  function cleanUrl() { const url=new URL(location.href);url.searchParams.delete('transfer');return url.href; }
  window.StorageTransfer=Object.freeze({MAGIC,KEYS,BACKUP_KEY,MAX_BYTES,capture,decode,replace,download,installSettings,cleanUrl});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',installSettings,{once:true});else installSettings();
})();
