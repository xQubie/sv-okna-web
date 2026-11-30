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
	var DOOR_UPS = ['Стеклопакет', 'Сэндвич', 'Имитация филенки', 'Филенка'], DOOR_DOWNS = ['Стеклопакет', 'Сэндвич', 'Имитация филенки', 'Филенка', 'Заполнение брусом']; // заполнение верха и низа двери (objWin.DoorUps / DoorDowns)
	var LOCK_K = [0, 1.5, 6, 20, 5], FILL_S = [0, 1000, 10000, 13000, 0]; // замки (LOCK_Q × …) и заполнения двери (SND_S, IMM_S, FLN_S), руб.
	function isDoor(t) { return t > 7; }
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
	function glassOptions(timber, tOut, tIn) {
		tOut = tOut || 4; tIn = tIn || 4;
		var k = ['', 'Ar', 'TSS', 'TSS Ar'];
		function one(f) { return k.map(function (x) { return '-' + f + x + '-'; }); }
		function two(a, m, b) { return k.map(function (x) { return '-' + a + x + '-' + m + '-' + b + x + '-'; }); }
		if (timber === EURO) {
			if (tIn > 6 && tOut > 6) return one(40 - tOut - tIn);
			if (tIn > 4 && tOut > 4) return two(18 - tOut, 6, 16 - tIn);
			return two(18 - tOut, 4, 18 - tIn);
		}
		if (tIn > 4 || tOut > 4) return one(28 - tOut - tIn);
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
	 * Какие типы створки доступны (objWin.SashTypes) — только для тех, что в программе зависят от размера: 4, 5 (форточка), 6 (портальная), 8–11 (двери).
	 * DH — высота по просвету под фрамугой (DownHeight), sw — ширины створок по просвету, i — номер створки с 0.
	 */
	function typeOk(T, DH, sw, i, t) {
		var w = sw[i];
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
		if (fan === 1 || fan === 2) fill(W, Yc);
		if (fan >= 3) for (i = 1; i <= cfg; i++) fill(cells[i - 1], Yc);
		for (i = 1; i <= cfg; i++) {
			if (st[i] === 4 || st[i] === 5) { fill(cells[i - 1], fUp[i]); fill(cells[i - 1], fDn[i]); }
			else if (isDoor(st[i])) { // дверь: стеклопакет — в стекле, остальное — заполнение (как в программе, QgpDn накапливается)
				fill(cells[i - 1], dUp[i], 1); fill(cells[i - 1], dDn[i], 2);
				SqrGP += (DU === 0 ? SqrUp : 0) + (DD === 0 ? SqrDown : 0); if (DU === 0) SqrUp = 0; if (DD === 0 || DD === 4) SqrDown = 0;
				if (DD < 4) Qgp = rnd(Qgp + QgpDn);
			}
			else fill(cells[i - 1], HD);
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
		price = rnd(1e-9 * TH * T * rnd(LTmb * 1000) * WOOD_P * wdK);                                   // WdPrc
		add(QTmb * (euro ? 1 : 0.6) * 100 * choose(mT + 1, [1, 1.3, 1.3, 1.6, 2.2]));                  // соединения
		add((SqrGP + SqrDown + SqrUp) * 3100);                                                           // GP_S
		add(Lgp * 200);                                                                                  // GP_L
		add(Qgp * 150 * 1);                                                                              // GP_Q, штапик «Софтлайн»
		add((SqrSwing + SqrFlap * 1.3 + SqrPortal * 6) * 4000);                                         // FURN_S
		for (i = 0; i < 5; i++) add(locks[i] * 1000 * LOCK_K[i]);                                         // замки (LOCK_Q)
		var ci = o.colorIn, co = o.colorOut, C = P.colors;
		if (ci > 1 || co > 1) {
			var pK = choose(mG + 1, [1, 1, 1.5, 1.5, 2, 1.3]);
			var wPaint = M(T * 2 + TH * 2);
			add(wPaint * LTmb * C[ci - 1][2] * pK * 0.7 + (SqrDown + SqrUp) * C[ci - 1][2] * pK);            // с заполнениями двери
			add(wPaint * LTmb * C[co - 1][2] * pK * 0.3 + (SqrDown + SqrUp) * C[co - 1][2] * pK);
			if (ci !== co) add(((C[ci - 1][1] + C[co - 1][1]) === 0 ? 3 : 1) * LTmb * 300);
		}
		// ручки (objWin.GetHandles): нет такой в таблице — первая строка («Без ручки»); балконная ручка — 100 руб.
		Object.keys(hands).forEach(function (c) { var row = c === 'b' ? [0, '', 100] : (P.handles.filter(function (r) { return r[0] === +c; })[0] || P.handles[0]); add(row[2] * hands[c]); });
		// петли MACO: P.hinges[0] (цена 0) — ничего не добавляют
		var prof = P.profile[o.profileColor || 0] || P.profile[0]; // цвет отлива/FP: номер в P.profile (выбирается в форме)
		if (euro) add(Lfp * prof[2] * 1);                                                               // ProfileFP (у ОСВ выключен)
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
		return { fan: { type: fan, height: h0, imp: imp0, yc: Yc }, one: one, total: one * (o.quant || 1), square: Math.round(W * H / 1e4) / 100, sashWidths: sw.slice(1, cfg + 1), sashCustom: custom, fortH: fortH.slice(1), doorH: doorH.slice(1), doorDown: DD, downHeight: DH, bigGlass: bigGlass(SqrMax), impSum: ig[1] + ig[2] + ig[3], axes: [1, 2, 3].slice(0, cfg - 1).map(impX), warnings: warnings,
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

	root.SvCalc = { HANDLE_TYPES: HANDLE_TYPES, calc: calc, fanOptions: fanOptions, fortOptions: fortOptions, doorOptions: doorOptions, typeOk: typeOk, handleTypes: handleTypes, SASH_TYPES: SASH_TYPES, DOOR_UPS: DOOR_UPS, DOOR_DOWNS: DOOR_DOWNS, FAN_TYPES: ['Нет', 'Глухая', 'Открывная', 'Глухая раздельная', 'Открывная раздельная'], glassOptions: glassOptions, glassThick: glassThick, glassList: glassList, allowedConfigs: allowedConfigs, MATERIALS_BY_TYPE: MATERIALS_BY_TYPE, HANDLE_COLORS: HANDLE_COLORS, EURO: EURO, OSV: OSV };
})(typeof window !== 'undefined' ? window : globalThis);
