(function () {
  'use strict';

  const THEME_KEY = 'acak_kelompok_theme_v1';
  const savedTheme = localStorage.getItem(THEME_KEY) || 'light';
  document.documentElement.setAttribute('data-theme', savedTheme);

  const themeBtn = document.getElementById('btn-calc-theme');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      const current = document.documentElement.getAttribute('data-theme') || 'light';
      const next = current === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem(THEME_KEY, next);
      try { localStorage.setItem('rapidok-theme', next); } catch (_) {}
    });
  }

  // --- Safe Recursive-Descent Math Parser (No eval) ---
  function factorial(n) {
    if (!Number.isFinite(n) || n < 0 || Math.floor(n) !== n || n > 170) {
      throw new Error('Faktorial hanya untuk bilangan bulat 0–170');
    }
    let res = 1;
    for (let i = 2; i <= n; i++) res *= i;
    return res;
  }

  function nPr(n, r) {
    if (n < 0 || r < 0 || Math.floor(n) !== n || Math.floor(r) !== r || r > n) {
      throw new Error('Argumen nPr tidak valid');
    }
    let res = 1;
    for (let i = 0; i < r; i++) res *= (n - i);
    return res;
  }

  function nCr(n, r) {
    if (n < 0 || r < 0 || Math.floor(n) !== n || Math.floor(r) !== r || r > n) {
      throw new Error('Argumen nCr tidak valid');
    }
    r = Math.min(r, n - r);
    let res = 1;
    for (let i = 0; i < r; i++) {
      res = (res * (n - i)) / (i + 1);
    }
    return Math.round(res);
  }

  function tokenize(expr) {
    const normalized = expr
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/−/g, '-')
      .replace(/π/g, 'pi')
      .replace(/√/g, 'sqrt');

    const tokens = [];
    let i = 0;

    while (i < normalized.length) {
      const ch = normalized[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }

      if (/[0-9.]/.test(ch)) {
        let numStr = '';
        let dots = 0;
        while (i < normalized.length && /[0-9.]/.test(normalized[i])) {
          if (normalized[i] === '.') dots++;
          if (dots > 1) throw new Error('Format angka tidak valid');
          numStr += normalized[i++];
        }
        // Scientific notation like 1e-5
        if (i < normalized.length && (normalized[i] === 'e' || normalized[i] === 'E')) {
          const nextCh = normalized[i + 1];
          if (/[0-9]/.test(nextCh) || ((nextCh === '+' || nextCh === '-') && /[0-9]/.test(normalized[i + 2]))) {
            numStr += normalized[i++];
            if (normalized[i] === '+' || normalized[i] === '-') numStr += normalized[i++];
            while (i < normalized.length && /[0-9]/.test(normalized[i])) numStr += normalized[i++];
          }
        }
        const val = parseFloat(numStr);
        if (!Number.isFinite(val)) throw new Error('Angka tidak valid');
        tokens.push({ type: 'num', value: val });
        continue;
      }

      if (/[a-zA-Z]/.test(ch)) {
        let id = '';
        while (i < normalized.length && /[a-zA-Z0-9_]/.test(normalized[i])) {
          id += normalized[i++];
        }
        tokens.push({ type: 'id', value: id.toLowerCase() });
        continue;
      }

      if ('+-*/^%!,()'.includes(ch)) {
        tokens.push({ type: 'op', value: ch });
        i++;
        continue;
      }

      if (ch === '|') {
        tokens.push({ type: 'op', value: '|' });
        i++;
        continue;
      }

      throw new Error('Karakter tidak dikenal: ' + ch);
    }

    // Insert implicit multiplication where appropriate
    const out = [];
    for (let j = 0; j < tokens.length; j++) {
      const cur = tokens[j];
      if (j > 0) {
        const prev = tokens[j - 1];
        const prevEndsValue =
          prev.type === 'num' ||
          (prev.type === 'op' && (prev.value === ')' || prev.value === '!' || prev.value === '%')) ||
          (prev.type === 'id' && (prev.value === 'pi' || prev.value === 'e' || prev.value === 'ans'));

        const curStartsValue =
          cur.type === 'num' ||
          cur.type === 'id' ||
          (cur.type === 'op' && cur.value === '(');

        if (prevEndsValue && curStartsValue) {
          out.push({ type: 'op', value: '*' });
        }
      }
      out.push(cur);
    }
    return out;
  }

  function evaluateExpression(expr, angleMode, lastAns) {
    if (!expr || !expr.trim()) return null;
    const tokens = tokenize(expr);
    if (!tokens.length) return null;

    let pos = 0;
    const toRad = function (deg) { return (deg * Math.PI) / 180; };
    const fromRad = function (rad) { return (rad * 180) / Math.PI; };

    function peek() { return tokens[pos]; }
    function consume() { return tokens[pos++]; }

    function parseExpr() {
      let left = parseTerm();
      while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }

    function parseTerm() {
      let left = parsePower();
      while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
        const op = consume().value;
        const right = parsePower();
        if (op === '/') {
          if (right === 0) throw new Error('Tidak bisa membagi dengan 0');
          left = left / right;
        } else {
          left = left * right;
        }
      }
      return left;
    }

    function parsePower() {
      let base = parseUnary();
      if (peek() && peek().type === 'op' && peek().value === '^') {
        consume();
        const exp = parsePower();
        base = Math.pow(base, exp);
      }
      return base;
    }

    function parseUnary() {
      if (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const val = parseUnary();
        return op === '-' ? -val : val;
      }
      return parsePostfix();
    }

    function parsePostfix() {
      let val = parsePrimary();
      while (peek() && peek().type === 'op' && (peek().value === '!' || peek().value === '%')) {
        const op = consume().value;
        val = op === '!' ? factorial(val) : val / 100;
      }
      return val;
    }

    function parseArgs() {
      const args = [];
      if (peek() && peek().type === 'op' && peek().value === ')') {
        consume();
        return args;
      }
      args.push(parseExpr());
      while (peek() && peek().type === 'op' && peek().value === ',') {
        consume();
        args.push(parseExpr());
      }
      if (!peek() || peek().type !== 'op' || peek().value !== ')') {
        throw new Error('Kurung tutup ) kurang');
      }
      consume();
      return args;
    }

    function callFunction(name, args) {
      const isDeg = angleMode === 'DEG';
      switch (name) {
        case 'sin': return Math.sin(isDeg ? toRad(args[0]) : args[0]);
        case 'cos': return Math.cos(isDeg ? toRad(args[0]) : args[0]);
        case 'tan': {
          const rad = isDeg ? toRad(args[0]) : args[0];
          const cosVal = Math.cos(rad);
          if (Math.abs(cosVal) < 1e-12) throw new Error('Tak terdefinisi');
          return Math.sin(rad) / cosVal;
        }
        case 'asin': return isDeg ? fromRad(Math.asin(args[0])) : Math.asin(args[0]);
        case 'acos': return isDeg ? fromRad(Math.acos(args[0])) : Math.acos(args[0]);
        case 'atan': return isDeg ? fromRad(Math.atan(args[0])) : Math.atan(args[0]);
        case 'sqrt':
          if (args[0] < 0) throw new Error('Akar bilangan negatif');
          return Math.sqrt(args[0]);
        case 'cbrt': return Math.cbrt(args[0]);
        case 'nthroot': {
          if (args.length < 2) throw new Error('Butuh 2 argumen: nthroot(n, x)');
          return Math.pow(args[1], 1 / args[0]);
        }
        case 'abs': return Math.abs(args[0]);
        case 'ln':
          if (args[0] <= 0) throw new Error('Logaritma harus > 0');
          return Math.log(args[0]);
        case 'log':
          if (args[0] <= 0) throw new Error('Logaritma harus > 0');
          return Math.log10(args[0]);
        case 'exp': return Math.exp(args[0]);
        case 'round': return Math.round(args[0]);
        case 'floor': return Math.floor(args[0]);
        case 'ceil': return Math.ceil(args[0]);
        case 'npr':
          if (args.length < 2) throw new Error('Butuh 2 argumen: nPr(n, r)');
          return nPr(args[0], args[1]);
        case 'ncr':
          if (args.length < 2) throw new Error('Butuh 2 argumen: nCr(n, r)');
          return nCr(args[0], args[1]);
        case 'mean': {
          if (!args.length) throw new Error('Butuh minimal 1 angka');
          const sum = args.reduce(function (a, b) { return a + b; }, 0);
          return sum / args.length;
        }
        case 'stdev': {
          if (args.length < 2) throw new Error('Butuh minimal 2 angka');
          const mean = args.reduce(function (a, b) { return a + b; }, 0) / args.length;
          const sq = args.reduce(function (a, b) { return a + Math.pow(b - mean, 2); }, 0);
          return Math.sqrt(sq / (args.length - 1));
        }
        default:
          throw new Error('Fungsi tidak dikenal: ' + name);
      }
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new Error('Ekspresi belum lengkap');

      if (tok.type === 'num') {
        consume();
        return tok.value;
      }

      if (tok.type === 'id') {
        consume();
        if (tok.value === 'pi') return Math.PI;
        if (tok.value === 'e') return Math.E;
        if (tok.value === 'ans') return lastAns;

        if (peek() && peek().type === 'op' && peek().value === '(') {
          consume();
          const args = parseArgs();
          return callFunction(tok.value, args);
        }
        throw new Error('Gunakan tanda kurung untuk ' + tok.value + '(...)');
      }

      if (tok.type === 'op' && tok.value === '(') {
        consume();
        const val = parseExpr();
        if (!peek() || peek().type !== 'op' || peek().value !== ')') {
          throw new Error('Kurung tutup ) kurang');
        }
        consume();
        return val;
      }

      if (tok.type === 'op' && tok.value === '|') {
        consume();
        const val = parseExpr();
        if (!peek() || peek().type !== 'op' || peek().value !== '|') {
          throw new Error('Tanda mutlak | penutup kurang');
        }
        consume();
        return Math.abs(val);
      }

      throw new Error('Sintaks tidak valid');
    }

    const result = parseExpr();
    if (pos < tokens.length) {
      throw new Error('Ekspresi tidak valid');
    }
    if (!Number.isFinite(result)) {
      throw new Error('Hasil tak terdefinisi');
    }
    return Math.abs(result) < 1e-12 ? 0 : result;
  }

  function formatNumber(num) {
    if (num === null || num === undefined) return '';
    if (Math.abs(num) >= 1e12 || (num !== 0 && Math.abs(num) < 1e-9)) {
      return num.toExponential(6).replace(/\.?0+e/, 'e');
    }
    const rounded = parseFloat(num.toPrecision(12));
    return String(rounded);
  }

  // --- UI Controller ---
  let angleMode = 'DEG';
  let activeTab = 'main';
  let lastAns = 0;
  let historyRows = [];

  const historyList = document.getElementById('calc-history');
  const activeInput = document.getElementById('calc-active-input');
  const liveOutput = document.getElementById('calc-live-output');
  const angleBtns = document.querySelectorAll('[data-angle]');
  const tabBtns = document.querySelectorAll('[data-keypad-tab]');
  const keypadMain = document.getElementById('keypad-main');
  const keypadFunc = document.getElementById('keypad-func');

  function updateLiveEvaluation() {
    const expr = activeInput.value;
    if (!expr.trim()) {
      liveOutput.textContent = '';
      liveOutput.classList.remove('is-error');
      return null;
    }

    try {
      const val = evaluateExpression(expr, angleMode, lastAns);
      if (val === null) {
        liveOutput.textContent = '';
        return null;
      }
      liveOutput.textContent = '= ' + formatNumber(val);
      liveOutput.classList.remove('is-error');
      return val;
    } catch (_) {
      liveOutput.textContent = '';
      return null;
    }
  }

  function renderHistory() {
    historyList.innerHTML = '';
    if (!historyRows.length) {
      const empty = document.createElement('div');
      empty.className = 'desmos-empty';
      empty.textContent = 'Ketik ekspresi matematika atau gunakan tombol di bawah.';
      historyList.appendChild(empty);
      return;
    }

    historyRows.forEach(function (row, index) {
      const item = document.createElement('div');
      item.className = 'desmos-row';

      const exprBtn = document.createElement('button');
      exprBtn.type = 'button';
      exprBtn.className = 'desmos-row-expr';
      exprBtn.title = 'Klik untuk edit ulang ekspresi ini';
      exprBtn.textContent = row.expr;
      exprBtn.addEventListener('click', function () {
        activeInput.value = row.expr;
        activeInput.focus();
        updateLiveEvaluation();
      });

      const resWrap = document.createElement('div');
      resWrap.className = 'desmos-row-right';

      const resBtn = document.createElement('button');
      resBtn.type = 'button';
      resBtn.className = 'desmos-row-res' + (row.isError ? ' is-error' : '');
      resBtn.textContent = row.isError ? row.errorMsg : '= ' + row.formatted;
      if (!row.isError) {
        resBtn.title = 'Klik untuk memasukkan hasil ke baris aktif';
        resBtn.addEventListener('click', function () {
          insertText(row.formatted);
        });
      }

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'desmos-row-del';
      delBtn.setAttribute('aria-label', 'Hapus baris');
      delBtn.textContent = '×';
      delBtn.addEventListener('click', function () {
        historyRows.splice(index, 1);
        renderHistory();
      });

      resWrap.appendChild(resBtn);
      resWrap.appendChild(delBtn);
      item.appendChild(exprBtn);
      item.appendChild(resWrap);
      historyList.appendChild(item);
    });

    historyList.scrollTop = historyList.scrollHeight;
  }

  function commitExpression() {
    const expr = activeInput.value.trim();
    if (!expr) return;

    try {
      const val = evaluateExpression(expr, angleMode, lastAns);
      if (val === null) return;
      const formatted = formatNumber(val);
      lastAns = val;
      historyRows.push({ expr: expr, formatted: formatted, isError: false });
      activeInput.value = '';
      liveOutput.textContent = '';
      renderHistory();
    } catch (err) {
      liveOutput.textContent = err.message || 'Ekspresi tidak valid';
      liveOutput.classList.add('is-error');
    }
  }

  function insertText(str) {
    const start = activeInput.selectionStart || activeInput.value.length;
    const end = activeInput.selectionEnd || activeInput.value.length;
    const val = activeInput.value;
    activeInput.value = val.slice(0, start) + str + val.slice(end);
    const nextPos = start + str.length;
    activeInput.setSelectionRange(nextPos, nextPos);
    activeInput.focus();
    updateLiveEvaluation();
  }

  function backspace() {
    const start = activeInput.selectionStart || 0;
    const end = activeInput.selectionEnd || 0;
    const val = activeInput.value;
    if (start !== end) {
      activeInput.value = val.slice(0, start) + val.slice(end);
      activeInput.setSelectionRange(start, start);
    } else if (start > 0) {
      activeInput.value = val.slice(0, start - 1) + val.slice(start);
      activeInput.setSelectionRange(start - 1, start - 1);
    }
    activeInput.focus();
    updateLiveEvaluation();
  }

  angleBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      angleMode = btn.getAttribute('data-angle');
      angleBtns.forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      updateLiveEvaluation();
    });
  });

  tabBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      activeTab = btn.getAttribute('data-keypad-tab');
      tabBtns.forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      keypadMain.classList.toggle('hidden', activeTab !== 'main');
      keypadFunc.classList.toggle('hidden', activeTab !== 'func');
    });
  });

  document.querySelectorAll('[data-insert]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      insertText(btn.getAttribute('data-insert'));
    });
  });

  document.getElementById('btn-backspace').addEventListener('click', backspace);
  document.getElementById('btn-equals').addEventListener('click', commitExpression);
  document.getElementById('btn-clear-active').addEventListener('click', function () {
    activeInput.value = '';
    liveOutput.textContent = '';
    liveOutput.classList.remove('is-error');
    activeInput.focus();
  });

  document.getElementById('btn-clear-all').addEventListener('click', function () {
    historyRows = [];
    lastAns = 0;
    activeInput.value = '';
    liveOutput.textContent = '';
    liveOutput.classList.remove('is-error');
    renderHistory();
    activeInput.focus();
  });

  activeInput.addEventListener('input', updateLiveEvaluation);
  activeInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitExpression();
    }
  });

  renderHistory();
})();

