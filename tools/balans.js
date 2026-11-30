'use strict';
// Roditeljska stranica: ubaci mjerni kod u iframe s igrom (tamo vidi CONFIG, klase levela...) i crta tablice koje stignu
const frame = document.getElementById('game'), out = document.getElementById('out');
const status = document.getElementById('status'), runBtn = document.getElementById('run');

frame.addEventListener('load', () => {
  const s = frame.contentDocument.createElement('script');
  s.src = '../tools/balans-bot.js';
  s.onload = () => { status.textContent = 'spremno'; runBtn.disabled = false; };
  frame.contentDocument.body.appendChild(s);
});
runBtn.addEventListener('click', () => {
  out.innerHTML = ''; runBtn.disabled = true;
  frame.contentWindow.postMessage({ type: 'run' }, '*');
});

const cell = v => (typeof v === 'object' && v ? `<td class="${v.cls || ''}">${v.v}</td>` : `<td>${v}</td>`);
window.addEventListener('message', e => {
  const m = e.data;
  if (m.type === 'status') status.textContent = m.text;
  else if (m.type === 'done') { status.textContent = 'gotovo'; runBtn.disabled = false; }
  else if (m.type === 'table') {
    const h = `<h2>${m.title}</h2>${m.note ? `<p class="note">${m.note}</p>` : ''}`;
    const head = `<tr>${m.cols.map(c => `<th>${c}</th>`).join('')}</tr>`;
    out.insertAdjacentHTML('beforeend', h + `<table>${head}${m.rows.map(r => `<tr>${r.map(cell).join('')}</tr>`).join('')}</table>`);
  }
});
