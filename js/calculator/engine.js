/*
 * Расчёт цены прямоугольного окна — перенос свойства objWin.Price из программы
 * «СВ Окна. Проектирование» (VB.NET) для частного случая:
 * прямоугольник, верхняя фрамуга (нет / глухая / открывная / глухая раздельная / открывная раздельная),
 * 1–4 створки в ряд, створки Г/П/ПО/О, с форточкой, форточка/глухая, портальная, двери,
 * без раскладки, без москитных сеток и микропроветривания, петли MACO,
 * обычная ручка, порог/профиль по умолчанию, без монтажа.
 */
(function (root) {
	'use strict';
	var OSV = 70, EURO = 78, D_TIMBER = 15, WOOD_P = 100000, MIN_BLANK = 200, MIN_SASH_HEIGHT = 240, MIN_DOOR_HEIGHT = 1650, P_SASH_EURO = 22;
	var MATERIALS = ['Сосна сращенная', 'Сосна цельноламельная', 'Лиственница сращенная', 'Лиственница цельноламельная', 'Дуб цельноламельный', 'Липа'];
	var MATERIALS_BY_TYPE = {
		78: ['Сосна сращенная', 'Сосна цельноламельная', 'Лиственница сращенная', 'Лиственница цельноламельная', 'Дуб цельноламельный'],
		70: ['Сосна сращенная', 'Липа']
	};
	var HANDLE_COLORS = ['Белый', 'Коричневый', 'Бронза', 'Серебро', 'Титан', 'Шампань'];
	var HANDLE_TYPES = ['Нет', 'Есть', 'С обратной стороны', 'С двух сторон', 'Нажимной гарнитур', 'Нажимной гарнитур от личинки', 'Замок с личинкой']; // как в программе (dicHandleTypes); у окна — 0–3, у двери — 0–4 и 6, у портальной — 0–3 и 6 (objWin.HandleTypes)
	var SASH_TYPES = ['Глухая', 'Поворотная', 'Поворотно-откидная', 'Откидная', 'С форточкой', 'Форточка/Глухая', 'Портальная', 'Штульповая', 'Балконная дверь', 'Балконная дверь штульповая', 'Входная дверь', 'Входная дверь штульповая']; // objWin dicSashTypes
	var BEADS = ['Софтлайн', 'Рим', 'Венеция']; // штапик (RunProc.arrBead, без «Калевки»): только у ЕВРО; цена GP_Q × 1; 1,5; 2 (objWin.Price)
	var DOOR_UPS = ['Стеклопакет', 'Сэндвич', 'Имитация филенки', 'Филенка'], DOOR_DOWNS = ['Стеклопакет', 'Сэндвич', 'Имитация филенки', 'Филенка', 'Заполнение брусом']; // заполнение верха и низа двери (objWin.DoorUps / DoorDowns)
	var LOCK_K = [0, 1.5, 6, 20, 5], FILL_S = [0, 1000, 10000, 13000, 0]; // замки (LOCK_Q × …) и заполнения двери (SND_S, IMM_S, FLN_S), руб.
	function isDoor(t) { return t > 7; }
	// петли (как в программе — dicHingeTypes, objWin.HingeTypes / HingeColors): MACO — всегда; с дверью — «Усиленные», у ЕВРО ещё «ВАКА» («Скрытые» не предлагаются)
	var HINGE_TYPES = ['MACO', 'Скрытые', 'Усиленные', 'ВАКА'];
	function hingeTypes(T, types) { return types.some(isDoor) ? (T === EURO ? [0, 2, 3] : [0, 2]) : [0]; }
	// цвета петель: у портальной — белый и коричневый; MACO — белый…титан; усиленные — белый, коричневый; ВАКА — белый…серебро; выбранного нет — последний
	function hingeColors(hg, portal) { var C = HANDLE_COLORS; return portal ? C.slice(0, 2) : (hg === 2 ? C.slice(0, 2) : (hg === 3 ? C.slice(0, 4) : C.slice(0, 5))); }
	// типы ручек: у окна с дверью — и дверные, у окна с портальной — и замок с личинкой (objWin.HandleTypes)
	function handleTypes(types) { return types.some(isDoor) ? [0, 1, 2, 3, 4, 6] : (types.indexOf(6) >= 0 ? [0, 1, 2, 3, 6] : [0, 1, 2, 3]); }

	// VB.NET: присваивание дробного значения целому (Long/Integer) — банковское округление
	function rnd(x) {
		var f = Math.floor(x), d = x - f;
		if (Math.abs(d - 0.5) < 1e-9) return (f % 2 === 0) ? f : f + 1;
		return Math.round(x);
	}
	function M(mm) { return rnd(mm) / 1000; }                 // M(Integer)
	function idx(arr, v) { var i = arr.indexOf(v); return i; }   // ArrPosition(…, -1)
	function choose(i, list) { return list[i - 1]; }             // VB Choose (1-based)

	// формулы стеклопакета по толщинам наружного и внутреннего стекла, как в программе (objWin.Glasss); первая — по умолчанию
	function glassOptions(timber, tOut, tIn, ft) {
		tOut = tOut || 4; tIn = tIn || 4;
		var k = ['', 'Ar', 'TSS', 'TSS Ar'];
		function one(f) { return k.map(function (x) { return '-' + f + x + '-'; }); }
		function two(a, m, b) { return k.map(function (x) { return '-' + a + x + '-' + m + '-' + b + x + '-'; }); }
		if (timber === EURO) {
			if (tIn > 6 && tOut > 6) return one(40 - tOut - tIn);
			if (tIn > 4 && tOut > 4) return two(18 - tOut, 6, 16 - tIn);
			return two(18 - tOut, 4, 18 - tIn);
		}
		if ((ft == null ? 3 : ft) > 4 || tIn > 4 || tOut > 4) return one(28 - tOut - tIn); // фальшпереплёт внутри стеклопакета (вид > 4) — только однокамерный
		return one(28 - tOut - tIn).concat(two(12 - tOut, 4, 12 - tIn).slice(0, 2));
	}
	// толщина стекла по коду (P.glassOut / P.glassIn: [код, название, цена за м², толщина])
	function glassThick(list, code) { var r = list.filter(function (x) { return x[0] === code; })[0]; return r ? r[3] : 0; }
	// стёкла, допустимые для окна: толщина не меньше bigGlass (как в программе — objWin.GlassOuts / GlassIns); первое — по умолчанию
	function glassList(list, big) { return list.filter(function (x) { return x[3] >= (big || 4); }).map(function (x) { return x[0]; }); }
	// минимальная толщина стекла по наибольшему заполнению, м² (objWin.qGlass)
	function bigGlass(sqrMax) { return sqrMax < 2.2 ? 4 : (sqrMax < 4.8 ? 6 : (sqrMax < 8 ? 8 : 10)); }
	function instrCnt(s, sub) { return s.split(sub).length - 1; }

	function allowedConfigs(timber, width) {
		if (width < MIN_BLANK * 2 + timber * 3) return 1;
		if (width < MIN_BLANK * 3 + timber * 4) return 2;
		if (width < MIN_BLANK * 4 + timber * 5) return 3;
		return 4;
	}
	function sashCheck(h, w) { // objWin.funSashCheck
		if (h < MIN_SASH_HEIGHT || w < MIN_SASH_HEIGHT) return false;
		if (h < 700 && w < 700) return true;
		return (h < 871 && w < h * 1.58 - 74) || (h > 870 && h < 1801 && w < 1300) || (h > 1800 && h < 2500 && w < 2108 - h * 0.45);
	}

	function tooSmall(h, w) { return h < MIN_SASH_HEIGHT || w < MIN_SASH_HEIGHT; } // почему не прошла sashCheck: мала (иначе — велика)

	/**
	 * Какие типы створки доступны по размеру (objWin.SashTypes): 1, 2 — створка открывается (funSashCheck по высоте и ширине), 3 (откидная) — то же с шириной вместо высоты,
	 * 7 (штульповая) — как 1 и соседняя створка открывается, 4, 5 (форточка), 6 (портальная), 8–11 (двери); 0 (глухая) — всегда.
	 * DH — высота по просвету под фрамугой (DownHeight), sw — ширины створок по просвету, i — номер створки с 0.
	 */
	function typeOk(T, DH, sw, i, t) {
		var w = sw[i];
		if (t === 1 || t === 2) return sashCheck(DH, w);
		if (t === 3) return sashCheck(w, DH);
		if (t === 7) return sashCheck(DH, w) && [i - 1, i + 1].some(function (j) { return j >= 0 && j < sw.length && sashCheck(DH, sw[j]); });
		if (t === 4 || t === 5) return sashCheck((DH - impFort(T)) / 2, w);
		if (t === 6) return sashCheck(DH, w) && DH > 840 && DH < 2450 && w > 620 && w < 1650 && DH / w < 2.5;
		if (t > 7) return sashCheck(DH, w) && DH > MIN_DOOR_HEIGHT && (t === 8 || t === 10 || sw.length > 1);
		return true;
	}
	/**
	 * Высота верха двери (8–11) по просвету (objWin.SashHeights / SashHeight): heights — список, def — по умолчанию, fix(h) — допустимая,
	 * solid(h) — низ слишком мал: заполнение низа — брусом (DoorDown = 4).
	 */
	function doorOptions(T, DH, t) {
		var ex = t > 9 ? D_TIMBER * 4 : 0, dsh = T > OSV ? 67 : 82, mx = DH + dsh - T * 2 - ex, max = Math.floor(mx / 50) * 50, list = [], h;
		if (max > MIN_BLANK) { for (h = MIN_BLANK; h <= max; h += 50) list.push(h); if (mx > max) list.push(mx); }
		function fix(v) { var x = Math.round(+v) || 0; if (x < MIN_BLANK) x = MIN_BLANK; if (x > mx - 55) x = mx; return x; }
		return { heights: list, def: fix(rnd((DH + dsh - T * 3 - ex) * 0.62 / 10) * 10), fix: fix, solid: function (v) { return v > DH + dsh - T * 3 - ex - MIN_BLANK; } };
	}

	// импост под форточкой (objWin.ImpFort): ЕВРО — 78, ОСВ — 100 мм
	function impFort(T) { return T + D_TIMBER * (T === EURO ? 0 : 2); }
	/**
	 * Форточка (тип 4 «С форточкой» — внизу поворотная створка, 5 «Форточка/Глухая» — внизу стекло): форточка — поворотная, вверху створки, над горизонтальным импостом.
	 * DH — высота по просвету под фрамугой (objWin.DownHeight), w — ширина створки по просвету, t — 4 или 5.
	 * ok — можно ли (objWin.SashTypes), heights — высоты форточки по просвету (SashHeights), def — по умолчанию, fix(h) — допустимая высота, как при вводе (SashHeight).
	 */
	function fortOptions(T, DH, t, w) {
		var IF = impFort(T), dh = DH - IF, low = t === 4 ? MIN_SASH_HEIGHT : MIN_BLANK, hh;
		var ck = function (h) { return sashCheck(h, w) && (t !== 4 || sashCheck(dh - h, w)); };
		var min = Math.ceil(MIN_SASH_HEIGHT / 100) * 100, max = Math.floor((dh - low) / 50) * 50, list = [];
		if (max > min) for (hh = min; hh <= max; hh += 50) list.push(hh);
		if (max > min && dh - low > max) list.push(dh - low);
		list = list.filter(ck);
		for (hh = dh - low; hh >= MIN_SASH_HEIGHT; hh--) if (ck(hh)) { if (list.indexOf(hh) < 0) list.push(hh); break; }
		list.sort(function (a, b) { return a - b; });
		function fix(v) {
			var h = Math.max(Math.round(+v) || 0, MIN_SASH_HEIGHT), mid = rnd(dh / 2), k;
			if (dh - h < low) h = dh - low;
			if (!ck(h)) {
				var found = false;
				if (h >= mid) { for (k = h; k >= MIN_SASH_HEIGHT; k--) if (ck(k)) { h = k; found = true; break; } }
				else { for (k = h; k <= mid; k++) if (ck(k)) { h = k; found = true; break; } }
				if (!found) h = mid;
			}
			return h;
		}
		return { ok: sashCheck(dh / 2, w), heights: list, def: fix(rnd((DH + (T > OSV ? 67 : 82) - T * 3) * 0.38 / 10) * 10), fix: fix, imp: IF };
	}

	/**
	 * o: {type:78|70, material, width, height, sashes:[{type:0..11, left:bool, h: высота форточки у 4 и 5, верха двери у 8–11}], colorIn, colorOut (1-based),
	 *     glass, glassOut, glassIn, handleColor, handleType, doorUp, doorDown (заполнение двери), quant}
	 */
	function calc(o, P) {
		var T = o.type, euro = T === EURO, TH = euro ? 78 : 60;
		var W = o.width | 0, H = o.height | 0, cfg = o.sashes.length;
		var st = [0], dir = [false];
		for (var s = 0; s < cfg; s++) { st.push(o.sashes[s].type); dir.push(o.sashes[s].type === 3 ? true : !!o.sashes[s].left); }
		st.push(0); dir.push(false);
		var fan = o.fan && o.fan.type ? o.fan.type | 0 : 0, fanOpen = fan === 2 || fan === 4;
		var blankDown = st.slice(1, cfg + 1).every(function (t) { return t === 0; }), portal = st.indexOf(6) >= 0;
		var imp0 = fan ? T + D_TIMBER * ((fanOpen ? 1 : 0) * (blankDown ? (euro ? 0 : 1) : (euro ? 1 : 3)) + (portal ? 2 : 0)) : 0;
		var h0 = fan ? (o.fan.height | 0) : 0;
		var Yc = fan ? T + h0 + imp0 / 2 : 0;      // ось горизонтального импоста
		var HL = H - Yc;                           // высота нижней части (по осям)

		// --- импосты и ширины створок (subChangeWidth) ---
		var imp = [0, 0, 0, 0, 0];
		for (var i = 1; i <= cfg - 1; i++) {
			var a = st[i], b = st[i + 1];
			var v = T + D_TIMBER * ((a + b) === 0 ? 0 : 1) * (a * b === 0 ? (dir[i + 1] ? 1 : (!dir[i] ? ((a === 0 || a === 3 || a === 6) ? 0 : 1) : 0)) : 2);
			if (fan === 4 && v < T + D_TIMBER * (euro ? 1 : 2)) v = T + D_TIMBER * (euro ? 1 : 2);
			if (a === 6 && b === 6) v = 56; // две портальные рядом — без импоста
			if (!dir[i] && dir[i + 1] && b !== 0 && b !== 3 && a !== 0 && a !== 3) v += D_TIMBER * (euro ? 1 : 2);
			if (!euro && b !== 0 && b !== 3 && a !== 0 && a !== 3 && dir[i] === dir[i + 1]) v += D_TIMBER;
			if ((o.hingeType | 0) > 1 && !dir[i]) v += D_TIMBER; // усиленные петли и ВАКА: импост шире, если у левой створки петли справа (objWin.subChangeWidth)
			imp[i] = v;
		}
		if (cfg === 3 && euro && imp[1] !== imp[2] && imp[1] !== 56 && imp[2] !== 56) { imp[1] = Math.max(imp[1], imp[2]); imp[2] = imp[1]; }
		// штульп: импоста нет — ширины створок считаются до оси штульпа (импост нулевой ширины); в цене штульповая пока как поворотная (imp)
		var ig = imp.slice(); for (var si = 0; si < cfg; si++) if (o.sashes[si].stulp) ig[o.sashes[si].left ? si + 1 : si] = 0;
		var sw = [0, 0, 0, 0, 0];
		sw[1] = Math.trunc((W - T * 2 - ig[1] - ig[2] - ig[3]) / cfg);
		if (cfg === 2) sw[2] = sw[1];
		if (cfg === 3) { sw[3] = sw[1]; sw[2] = sw[1]; }
		if (cfg === 4) { sw[4] = sw[1]; sw[3] = sw[1]; sw[2] = sw[1]; }
		// в программе остаток от деления уходит во 2-ю створку при последующем пересчёте; на цену влияет в пределах 1–3 мм
		// ширины створок, заданные вручную (objWin.SashWidth): 1-я, 3-я и 4-я — как введены (не меньше MIN_BLANK), 2-я — остаток; если остаток меньше MIN_BLANK — поровну
		var custom = false, u = o.sashWidths;
		if (cfg > 1 && u && u.length === cfg) {
			var cw = sw.slice();
			for (var k = 1; k <= cfg; k++) if (k !== 2) cw[k] = Math.max(MIN_BLANK, +u[k - 1] | 0);
			cw[2] = W - T * 2 - ig[1] - ig[2] - ig[3] - cw[1] - cw[3] - cw[4];
			if (cw[2] >= MIN_BLANK) { sw = cw; custom = true; }
		}
		// форточки: высота по просвету (как введена, приведённая к допустимой), ось импоста под ней — от верха окна; верх и низ — высоты частей по осям
		var DH = H - T * 2 - imp0 - h0, IF = impFort(T), fortH = [0], fUp = [0], fDn = [0];
		for (i = 1; i <= cfg; i++) {
			var fo4 = st[i] === 4 || st[i] === 5 ? fortOptions(T, DH, st[i], sw[i]) : null, fh4 = fo4 ? fo4.fix(o.sashes[i - 1].h || fo4.def) : 0, yf = T + h0 + imp0 + fh4 + IF / 2;
			fortH.push(fh4); fUp.push(fo4 ? yf - Yc : 0); fDn.push(fo4 ? H - yf : 0);
		}
		// двери: высота верха по просвету (приведённая к допустимой); ось перехода верх/низ — как у форточки (objWin.qGlass); заполнение низа — брусом, если низ мал
		var doorH = [0], dUp = [0], dDn = [0], DU = o.doorUp | 0, DD = o.doorDown == null ? 1 : o.doorDown | 0;
		for (i = 1; i <= cfg; i++) {
			var dO = isDoor(st[i]) ? doorOptions(T, DH, st[i]) : null, dh8 = dO ? dO.fix(o.sashes[i - 1].h || dO.def) : 0, yd = T + h0 + imp0 + dh8 + IF / 2;
			if (dO && dO.solid(dh8)) DD = 4;
			doorH.push(dh8); dUp.push(dO ? yd - Yc : 0); dDn.push(dO ? H - yd : 0);
		}
		function impX(k) {
			if (k <= 0) return 0;
			if (k >= cfg) return W;
			var x = T;
			for (var j = 1; j < k; j++) x += sw[j] + ig[j];
			return x + sw[k] + ig[k] / 2;
		}

		// --- фальшпереплёты (objWin.arrFalse): FH — ширина бруска (P.grilling, ЕВРО / ОСВ); деления по высоте и ширине — у створок (falseHor / falseVert) и у фрамуги (falseFanHor / falseFanVert)
		// оси брусков — от левого верхнего угла окна (как в программе: у фрамуги — по светлому проёму её створки, у створок — по DownHeight и ширинам по просвету)
		var FT = o.falseType == null ? 3 : o.falseType | 0, GR = (P.grilling || [])[FT], FH = GR ? +GR[euro ? 3 : 4] : 0;
		var nH = Math.max(1, o.falseHor | 0), nV = Math.max(1, o.falseVert | 0), nFH = Math.max(1, o.falseFanHor | 0), nFV = Math.max(1, o.falseFanVert | 0);
		var blankExist = false; for (i = 1; i <= cfg; i++) if (st[i] === 0 || st[i] === 5) blankExist = true;
		var stepBad = function (s) { return (FH > 40 && s < MIN_BLANK) || (FH <= 40 && s < MIN_BLANK / 2); };
		var xOff = function (k) { var x = 0; for (var m = 1; m < k; m++) x += sw[m] + ig[m]; return x; };
		var FFan = [null], FSash = [null];
		for (var fk = 1; fk <= cfg; fk++) {
			var ys = [], xs = [], sF, dF, jF, A, t = st[fk], r0 = 0, r1 = 0;
			sF = (h0 - (fanOpen ? T * 2 - (euro ? 67 : 82) : 0) + FH) / nFH;
			if (!stepBad(sF - FH)) { dF = T - FH / 2 + (fanOpen ? T - 41 : 0); for (jF = 1; jF < nFH; jF++) ys.push(dF + sF * jF); }
			A = (fan > 2 || (fan > 0 && st[1] > 0 && cfg === 1)) && nFV === nV;
			sF = A ? (sw[fk] - (t === 0 ? 0 : T * 2 - 82) + FH) / nV : ((fan < 3 ? W - T * 2 : sw[fk]) - (fanOpen && !blankDown ? T * 2 - 82 : 0) + FH) / nFV;
			if (!stepBad(sF - FH)) { dF = T - FH / 2 + (A ? (t === 0 ? 0 : T - 41) : (fanOpen && !blankDown ? T - 41 : 0)) + xOff(fk); if (fan > 2 || fk === 1) for (jF = 1; jF < nFV; jF++) xs.push(dF + sF * jF); }
			FFan.push({ ys: ys, xs: xs });
			ys = []; xs = [];
			sF = (DH - (blankExist ? (blankDown || !euro ? 0 : 18) : T * 2 - (euro ? 67 : 82)) + FH) / nH;
			if (!stepBad(sF - FH - (t > 0 ? T - (euro ? 26 : 41) : 0))) {
				dF = T + h0 + imp0 - FH / 2 + (blankExist ? 0 : T - 41);
				if (t === 3 || t === 4 || t > 7) { r0 = T + h0 + imp0 + (t === 4 ? fortH[fk] : (t > 7 ? doorH[fk] : 0)) + (t === 3 || t === 4 ? (euro ? 26 : 41) - T : T + (t > 9 ? 30 : 0) - 41) - MIN_BLANK / (FH > 40 ? 1 : 2) - FH / 2; r1 = r0 + (t > 7 ? T : T * 3 - 41 - (euro ? 26 : 41 - 60)) + MIN_BLANK * (FH > 40 ? 2 : 1) + FH; } // у ручки откидной / с форточкой и у перехода двери брусков нет
				for (jF = 1; jF < nH; jF++) { var yF = dF + sF * jF; if (yF < r0 || yF > r1) ys.push(yF); }
			}
			sF = (sw[fk] - (t === 0 ? 0 : T * 2 - 82) + FH) / nV;
			if (!stepBad(sF - FH)) { dF = T - FH / 2 + (t === 0 ? 0 : T - 41) + xOff(fk); for (jF = 1; jF < nV; jF++) xs.push(dF + sF * jF); }
			FSash.push({ ys: ys, xs: xs });
		}
		// qFalse: горизонтальные бруски — на всю ширину поля, вертикальные — между горизонтальными
		var LFls = 0, QFls = 0;
		function qFalse(x0, x1, y0, y1, F) {
			var n = F.ys.length;
			for (var qi = 0; qi <= n; qi++) {
				var b0 = qi === 0 ? y0 : Math.max(y0, F.ys[qi - 1]), b1 = qi === n ? y1 : Math.min(y1, F.ys[qi]);
				if (b1 > b0) F.xs.forEach(function (x) { if (x > x0 && x < x1) { LFls += M(b1 - b0); QFls += 1; } });
				if (qi < n && F.ys[qi] > y0 && F.ys[qi] < y1) { LFls += M(x1 - x0); QFls += 1; }
			}
		}

		// --- qTimber ---
		var LTmb = 0, QTmb = 0;
		function shape(w, h, kp) { // ShapeParameters для прямоугольника: n += 4; P += M(perimeter) × Kp
			QTmb = rnd(QTmb + 4);
			LTmb += M(rnd(w) * 2 + rnd(h) * 2) * (kp || 1);
		}
		shape(W, H);
		var cells = [];
		for (i = 1; i <= cfg; i++) cells.push(impX(i) - impX(i - 1));
		if (fan) {
			var k0 = imp0 > T ? 1.5 : 1;
			LTmb += M(W * k0); QTmb = rnd(QTmb + k0);                 // горизонтальный импост
			if (fan === 2) shape(W, Yc);
			if (fan >= 3) {
				for (i = 1; i <= cfg; i++) {
					if (imp[i] > 0 && !(imp[i] < 60 && fan === 4)) { var kf = imp[i] > T ? 1.5 : 1; LTmb += M(Yc * kf); QTmb = rnd(QTmb + kf); }
					if (fan === 4) shape(cells[i - 1], Yc);
				}
			}
		}
		for (i = 1; i <= cfg; i++) {
			if (imp[i] > 60) {
				var k = imp[i] > T ? 1.5 : 1;
				LTmb += M((fan ? HL : H) * k);
				QTmb = rnd(QTmb + k);
			}
			if ((st[i] >= 1 && st[i] <= 3) || st[i] === 6) shape(cells[i - 1], fan ? HL : H);
			if (isDoor(st[i])) { // дверь: входная — брус в 1,5 раза больше; поперечные бруски (arrFalse(i + 20)): над низом, при заполнении брусом — по всему низу
				shape(cells[i - 1], fan ? HL : H, st[i] > 9 ? 1.5 : 1);
				var bars = [], ps = euro ? P_SASH_EURO : 15, y0d = T + h0 + imp0 + T + (st[i] > 9 ? 30 : 0) - 41 + doorH[i];
				if (DD > 3) {
					var num = DH - T * 2 - (st[i] > 9 ? 60 : 0) + 41 + (euro ? 26 : 41) - doorH[i], nb = Math.trunc(num / (T - ps)) + 1; if (nb < 1) nb = 1;
					var a00 = num / nb;
					if (a00 > 0) { a00 = Math.round((a00 + ps) * 10) / 10; for (var bi = 1; bi <= nb; bi++) bars.push(y0d + a00 / 2 + (a00 - ps) * (bi - 1)); }
				} else bars.push(y0d + T / 2);
				bars.forEach(function (y) { if (y > Yc && y < H) { LTmb += M(cells[i - 1]); QTmb = rnd(QTmb + 1); } });
			}
			if (st[i] === 4 || st[i] === 5) { var kF = IF > T ? 1.5 : 1; LTmb += M(cells[i - 1] * kF); QTmb = rnd(QTmb + kF); shape(cells[i - 1], fUp[i]); if (st[i] === 4) shape(cells[i - 1], fDn[i]); } // импост под форточкой, форточка, нижняя створка
		}
		// фальшпереплёты (qTimber → qFalse): фрамуга, поля створок (у форточки — обе части)
		if (fan === 1 || fan === 2) qFalse(0, W, 0, Yc, FFan[1]);
		if (fan >= 3) for (i = 1; i <= cfg; i++) qFalse(impX(i - 1), impX(i), 0, Yc, FFan[i]);
		for (i = 1; i <= cfg; i++) { if (st[i] === 4 || st[i] === 5) { qFalse(impX(i - 1), impX(i), Yc, Yc + fUp[i], FSash[i]); qFalse(impX(i - 1), impX(i), Yc + fUp[i], H, FSash[i]); } else qFalse(impX(i - 1), impX(i), Yc, H, FSash[i]); }
		var HD = fan ? HL : H;

		// --- qGlass (Filling) ---
		var SqrGP = 0, Lgp = 0, Qgp = 0, Lfp = 0, SqrMax = 0, SqrUp = 0, SqrDown = 0, QgpDn = 0;
		function fill(w1, h1, part) { // part: 1 — верх двери, 2 — низ двери (objWin.Filling в SqrUp / SqrDown)
			var sq = Math.max(w1 * h1 / 1e6, 0.6), k = sq * (sq < 3 ? 1 : (sq < 5 ? 1.2 : 1.5)); SqrMax = Math.max(SqrMax, sq);
			if (part === 1) SqrUp += k; else if (part === 2) SqrDown += k; else SqrGP += k;
			Lgp += M(rnd(w1) * 2 + rnd(h1) * 2);
			if (part === 2) QgpDn = rnd(QgpDn + 4); else Qgp = rnd(Qgp + 4);
			Lfp += Math.max(0.6, M(w1));
		}
		// Filling: при ширине бруска больше 30 мм (расстекловка импостом) — стекло по частям (как в программе, у столбцов левая граница — по номеру ряда)
		function fillF(x0, x1, y0, y1, F, part) {
			if (!(FH > 30)) return fill(x1 - x0, y1 - y0, part);
			var ys = F.ys.concat([0]), xs = F.xs, h2 = FH / 2, xa = function (k) { return k >= 1 && k <= xs.length ? xs[k - 1] : 0; };
			for (var j = 1; j <= ys.length; j++) {
				var yv = ys[j - 1], yA = j === 1 ? -100 : ys[j - 2] + h2, yB = yv - h2;
				if (y1 > yA && (y0 < yB || yv === 0)) for (var ii = 1; ii <= xs.length + 1; ii++) {
					var X1 = j === 1 ? -100 : xa(j - 1) + h2, X2 = xa(ii) - h2, a0 = y0, a1 = y1, c0 = x0, c1 = x1;
					if (a0 < yB) a1 = Math.min(a1, yB); if (a1 > yA) a0 = Math.max(a0, yA); if (c1 > X1) c0 = Math.max(c0, X1); if (c0 < X2) c1 = Math.min(c1, X2);
					fill(c1 - c0, a1 - a0, part);
					if (xa(ii) === 0) break;
				}
				if (yv === 0) break;
			}
		}
		if (fan === 1 || fan === 2) fillF(0, W, 0, Yc, FFan[1]);
		if (fan >= 3) for (i = 1; i <= cfg; i++) fillF(impX(i - 1), impX(i), 0, Yc, FFan[i]);
		for (i = 1; i <= cfg; i++) {
			if (st[i] === 4 || st[i] === 5) { fillF(impX(i - 1), impX(i), Yc, Yc + fUp[i], FSash[i]); fillF(impX(i - 1), impX(i), Yc + fUp[i], H, FSash[i]); }
			else if (isDoor(st[i])) { // дверь: стеклопакет — в стекле, остальное — заполнение (как в программе, QgpDn накапливается)
				fillF(impX(i - 1), impX(i), Yc, Yc + dUp[i], FSash[i], 1); fillF(impX(i - 1), impX(i), Yc + dUp[i], H, FSash[i], 2);
				SqrGP += (DU === 0 ? SqrUp : 0) + (DD === 0 ? SqrDown : 0); if (DU === 0) SqrUp = 0; if (DD === 0 || DD === 4) SqrDown = 0;
				if (DD < 4) Qgp = rnd(Qgp + QgpDn);
			}
			else fillF(impX(i - 1), impX(i), Yc, H, FSash[i]);
		}

		// --- qSashes ---
		var SqrSwing = 0, SqrFlap = 0, SqrPortal = 0, Lprof = 0;
		// ручки (код: тип × 10 + цвет; у портальной + 100; у окна дверные типы — как «Есть») и замки (номер в LOCK_K) — как в программе
		var hPos = Math.max(0, HANDLE_COLORS.indexOf(o.handleColor)), hT = o.handleType == null ? 1 : o.handleType, hWin = hT ? (hT > 3 ? 1 : hT) * 10 + hPos : 0;
		var hands = {}, locks = [0, 0, 0, 0, 0], hand = function (code, q) { hands[code] = (hands[code] || 0) + q; }, LW = [0, 0, 1, 1, 0, 0, 0][hT] || 0;
		if (fan === 2) { SqrFlap += Math.max(W * Yc / 1e6, 0.6); hand(hWin, 1); locks[LW]++; Lprof += Math.max(0.6, M(W)); }
		if (fan === 4) for (i = 1; i <= cfg; i++) { SqrFlap += Math.max(cells[i - 1] * Yc / 1e6, 0.6); locks[LW]++; Lprof += Math.max(0.6, M(cells[i - 1])); }
		if (fan === 4) hand(hWin, cfg);
		for (i = 1; i <= cfg; i++) {
			var w2 = cells[i - 1], sq2 = Math.max(w2 * HD / 1e6, 0.6);
			if (st[i] === 4 || st[i] === 5) { // форточка и нижняя створка — поворотные
				[fUp[i]].concat(st[i] === 4 ? [fDn[i]] : []).forEach(function (hh) { SqrSwing += Math.max(w2 * hh / 1e6, 0.6); locks[LW]++; Lprof += Math.max(0.6, M(w2)); });
				hand(hWin, st[i] === 4 ? 2 : 1); continue;
			}
			if (st[i] === 6) { SqrPortal += Math.max(sq2, 2); hand(hT ? 100 + hT * 10 + hPos : 0, 1); locks[[0, 0, 1, 1, 4, 4, 4][hT] || 0]++; Lprof += Math.max(0.6, M(w2)); continue; } // портальная
			if (isDoor(st[i])) { // дверь: штульповая — с оконной ручкой (как в программе); у балконной/входной при «Нет» и «Есть» — ещё балконная ручка
				SqrSwing += sq2 * 1.2; locks[[0, 0, 1, 1, 2, 3, 4][hT] || 0]++;
				if (st[i] === 9 || st[i] === 11) hand(10, 1); else { hand(hT ? hT * 10 + hPos : 0, 1); if (hT < 2) hand('b', 1); }
				continue;
			}
			if (st[i] < 1 || st[i] > 3) continue;
			hand(hWin, 1); locks[LW]++;
			if (st[i] === 2 || st[i] === 3) SqrFlap += sq2; else SqrSwing += sq2;
			Lprof += Math.max(0.6, M(w2));
		}

		// --- Price ---
		var matsT = MATERIALS_BY_TYPE[T], mT = idx(matsT, o.material), mG = idx(MATERIALS, o.material);
		var price = 0;
		function add(x) { price = rnd(price + x); }
		var wdK = choose(mG + 1, [1, 1.3, 1.3, 1.8, (TH < 60 ? 3.7 : 2.2), 1.3]);
		price = rnd(1e-9 * TH * T * rnd((LTmb + (FH > 40 ? LFls * (FH === T ? 1 : 1.2) : 0)) * 1000) * WOOD_P * wdK);  // расстекловка импостом — брус                                   // WdPrc
		add((QTmb + (FH > 40 ? QFls * (FH === T ? 1 : 1.5) : 0)) * (euro ? 1 : 0.6) * 100 * choose(mT + 1, [1, 1.3, 1.3, 1.6, 2.2]));                  // соединения
		add((SqrGP + SqrDown + SqrUp) * 3100);                                                           // GP_S
		add(Lgp * 200);                                                                                  // GP_L
		// петли (objWin.qSashes / funQntHinges): комплект на открывную створку, у створки с форточкой — два, у портальной нет; фрамуга — MACO (цена 0)
		var hSets = 0; for (i = 1; i <= cfg; i++) hSets += [0, 1, 1, 1, 2, 1, 0, 1, 1, 1, 1, 1][st[i]] || 0;
		var hRow = (P.hinges || [])[o.hingeType | 0]; if (hRow) add(hSets * hRow[1]);
		add(Qgp * 150 * [1, 1.5, 2, 3][euro && BEADS[o.bead | 0] ? o.bead | 0 : 0]);                    // GP_Q × штапик (Софтлайн, Рим, Венеция)
		add((SqrSwing + SqrFlap * 1.3 + SqrPortal * 6) * 4000);                                         // FURN_S
		for (i = 0; i < 5; i++) add(locks[i] * 1000 * LOCK_K[i]);                                         // замки (LOCK_Q)
		var ci = o.colorIn, co = o.colorOut, C = P.colors;
		if (ci > 1 || co > 1) {
			var pK = choose(mG + 1, [1, 1, 1.5, 1.5, 2, 1.3]);
			var wPaint = M(T * 2 + TH * 2);
			add(wPaint * (LTmb + (FT < 2 ? LFls : 0)) * C[ci - 1][2] * pK * 0.7 + (SqrDown + SqrUp) * C[ci - 1][2] * pK);            // с заполнениями двери
			add(wPaint * (LTmb + (FT < 2 ? LFls : 0)) * C[co - 1][2] * pK * 0.3 + (SqrDown + SqrUp) * C[co - 1][2] * pK);
			if (ci !== co) add(((C[ci - 1][1] + C[co - 1][1]) === 0 ? 3 : 1) * (LTmb + (FH > 40 ? LFls : 0)) * 300);
		}
		// ручки (objWin.GetHandles): нет такой в таблице — первая строка («Без ручки»); балконная ручка — 100 руб.
		Object.keys(hands).forEach(function (c) { var row = c === 'b' ? [0, '', 100] : (P.handles.filter(function (r) { return r[0] === +c; })[0] || P.handles[0]); add(row[2] * hands[c]); });
		// петли MACO: P.hinges[0] (цена 0) — ничего не добавляют
		var prof = P.profile[o.profileColor || 0] || P.profile[0]; // цвет отлива/FP: номер в P.profile (выбирается в форме)
		if (o.profileFP == null ? euro : o.profileFP) add(Lfp * prof[2] * (euro ? 1 : 2));              // ProfileFP: галочка (по умолчанию у ЕВРО), у ОСВ — FP18 × 2
		add(Lprof * (euro ? prof[1] : prof[3]));                                                         // отлив створок
		var gOut = P.glassOut.filter(function (r) { return r[0] === o.glassOut; })[0] || P.glassOut[0];
		var gIn = P.glassIn.filter(function (r) { return r[0] === o.glassIn; })[0] || P.glassIn[0];
		add(SqrGP * gOut[2]);
		add(SqrGP * gIn[2]);
		var g = o.glass;
		add(SqrGP * (instrCnt(g, 'TSS') * 330 + instrCnt(g, 'Ar') * 100 + (instrCnt(g, '-') - 3) * 700 + instrCnt(g, '-6-') * 660));
		var fK = [1, 1, 1.3, 1.3, 1.5][mT] || 0;                                                         // заполнения двери (у липы в программе — 0)
		add(SqrDown * FILL_S[DD] * fK);
		add(SqrUp * FILL_S[DU] * fK);
		// москитные сетки (objWin.qSashes): площадь поля открывной створки 1–5 (у форточки — форточки) и открывной фрамуги; цена NET_P = 1300 за м², у цветной × 4
		var SqrNet = 0, oS = o.sashes || [];
		if (o.fanNet && fan === 2) SqrNet += Math.max(W * Yc / 1e6, 0.6);
		if (o.fanNet && fan === 4) for (i = 1; i <= cfg; i++) SqrNet += Math.max(cells[i - 1] * Yc / 1e6, 0.6);
		for (i = 1; i <= cfg; i++) { if (!oS[i - 1] || !oS[i - 1].net) continue; if (st[i] >= 1 && st[i] <= 3) SqrNet += Math.max(cells[i - 1] * HD / 1e6, 0.6); else if (st[i] === 4 || st[i] === 5) SqrNet += Math.max(cells[i - 1] * fUp[i] / 1e6, 0.6); }
		add(SqrNet * 1300 * ((o.netColor | 0) > 1 ? 4 : 1));
		if (GR && FH < 40) add(QFls * 150 + LFls * GR[2]);                                               // фальшпереплёт: FLS_Q за брусок + цена вида за метр

		var one = Math.ceil(price * P.coeff / 100) * 100;
		var warnings = [];
		for (i = 1; i <= cfg; i++) {
			if (st[i] === 0) { if (sw[i] < MIN_BLANK) warnings.push('Створка ' + i + ' слишком маленькая.'); continue; }
			if (st[i] === 4 || st[i] === 5) {
				var fl = DH - IF - fortH[i];
				if (!sashCheck(fortH[i], sw[i])) warnings.push('Форточка створки ' + i + ' слишком ' + (tooSmall(fortH[i], sw[i]) ? 'маленькая' : 'большая') + ' для открывания.');
				else if (st[i] === 4 && !sashCheck(fl, sw[i])) warnings.push('Створка ' + i + ' под форточкой слишком ' + (tooSmall(fl, sw[i]) ? 'маленькая' : 'большая') + ' для открывания.');
				continue;
			}
			var sh = H - T * 2 - imp0 - h0;
			if (!sashCheck(sh, sw[i])) warnings.push('Створка ' + i + (tooSmall(sh, sw[i]) ? ' слишком маленькая для открывания — увеличьте размер окна, уменьшите число створок или сделайте её глухой.' : ' слишком большая для открывания — увеличьте число створок или сделайте её глухой.'));
		}
		if (fan === 2 && !sashCheck(W - T * 2, h0)) warnings.push(tooSmall(W - T * 2, h0) ? 'Фрамуга слишком маленькая для открывания — увеличьте её или сделайте глухой.' : 'Фрамуга слишком большая для открывания — сделайте её глухой или раздельной.');
		if (fan === 4) for (i = 1; i <= cfg; i++) if (!sashCheck(sw[i], h0)) { warnings.push('Фрамуга над створкой ' + i + ' слишком ' + (tooSmall(sw[i], h0) ? 'маленькая' : 'большая') + ' для открывания.'); break; }
		return { fan: { type: fan, height: h0, imp: imp0, yc: Yc }, one: one, sqrNet: SqrNet, total: one * (o.quant || 1), square: Math.round(W * H / 1e4) / 100, sashWidths: sw.slice(1, cfg + 1), sashCustom: custom, fortH: fortH.slice(1), doorH: doorH.slice(1), doorDown: DD, downHeight: DH, bigGlass: bigGlass(SqrMax), impSum: ig[1] + ig[2] + ig[3], axes: [1, 2, 3].slice(0, cfg - 1).map(impX), fl: { f: FFan.slice(1), s: FSash.slice(1) } /* оси фальшпереплёта (для 3D) */, warnings: warnings,
			debug: { LTmb: LTmb, QTmb: QTmb, SqrGP: SqrGP, Lgp: Lgp, Qgp: Qgp, Lfp: Lfp, SqrSwing: SqrSwing, SqrFlap: SqrFlap, SqrPortal: SqrPortal, SqrUp: SqrUp, SqrDown: SqrDown, hands: hands, locks: locks, Lprof: Lprof, imp: imp, raw: price } };
	}

	/** Доступные типы фрамуги и высоты (objWin.FanTypes / FanHeights). sashTypes — типы створок 1..cfg, sw — ширины створок. */
	function fanOptions(T, W, H, sashTypes, sw) {
		var cfg = sashTypes.length, blankDown = sashTypes.every(function (t) { return t === 0; }), euro = T === EURO;
		var types = [0], downMin = blankDown ? MIN_BLANK : MIN_SASH_HEIGHT;
		if (H - T * 3 - downMin > MIN_BLANK) { types.push(1); if (cfg > 1) types.push(3); }
		var hOk = H - T * 3 - (T > OSV ? 0 : D_TIMBER) - downMin > MIN_SASH_HEIGHT;
		if (sashCheck(W - T * 2, MIN_SASH_HEIGHT) && hOk) types.push(2);
		if (cfg > 1 && hOk && sw.every(function (w) { return sashCheck(w, MIN_SASH_HEIGHT); })) types.push(4);
		types.sort();
		function heights(fan) {
			if (!fan) return [];
			var open = fan === 2 || fan === 4, min = open ? Math.ceil(MIN_SASH_HEIGHT / 100) * 100 : MIN_BLANK;
			var max = Math.trunc((H - T * 3 - D_TIMBER * (open ? 1 : 0) * (blankDown ? (euro ? 0 : 1) : (euro ? 1 : 3)) - downMin) / 50) * 50;
			var r = []; for (var h = min; h <= max; h += 50) r.push(h); return r;
		}
		function defHeight(fan) { var h = rnd((H - T * 3) / 150) * 50; if ((fan === 2 || fan === 4) && h < MIN_SASH_HEIGHT) h = MIN_SASH_HEIGHT; return h; }
		return { types: types, heights: heights, defHeight: defHeight };
	}

	root.SvCalc = { HANDLE_TYPES: HANDLE_TYPES, calc: calc, fanOptions: fanOptions, fortOptions: fortOptions, doorOptions: doorOptions, typeOk: typeOk, handleTypes: handleTypes, HINGE_TYPES: HINGE_TYPES, hingeTypes: hingeTypes, hingeColors: hingeColors, SASH_TYPES: SASH_TYPES, DOOR_UPS: DOOR_UPS, DOOR_DOWNS: DOOR_DOWNS, BEADS: BEADS, FAN_TYPES: ['Нет', 'Глухая', 'Открывная', 'Глухая раздельная', 'Открывная раздельная'], glassOptions: glassOptions, glassThick: glassThick, glassList: glassList, allowedConfigs: allowedConfigs, MATERIALS_BY_TYPE: MATERIALS_BY_TYPE, HANDLE_COLORS: HANDLE_COLORS, EURO: EURO, OSV: OSV };
})(typeof window !== 'undefined' ? window : globalThis);
