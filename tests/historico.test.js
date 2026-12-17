// Histórico de notas no navegador (app/historico.js), com um armazenamento de mentira no lugar do localStorage.
const { test } = require('node:test');
const assert = require('node:assert');
const Hist = require('../app/historico.js');

const armazenamento = () => {
  const dados = {};
  return { getItem: k => (k in dados ? dados[k] : null), setItem: (k, v) => { dados[k] = String(v); }, dados };
};
const TOT = { receita: 2486.32, custo: 1927.14, ll: 192.10, prejuizo: 3, pendentes: 0 };
const nota = (id, n) => Hist.entrada(id, '2026-12-17T10:00:00.000Z', { nNF: n, emit: 'FORNECEDOR' }, [{ id: 'a', xProd: 'PRODUTO', q: 1, vProd: 10 }], { regime: 'real', margem: 25 }, TOT);

test('histórico: salva, lê de volta e mantém a mais recente primeiro', () => {
  const s = armazenamento();
  assert.deepStrictEqual(Hist.ler(s), []);
  let l = Hist.salvar(Hist.ler(s), nota('h1', '000001'));
  l = Hist.salvar(l, nota('h2', '000002'));
  assert.ok(Hist.gravar(s, l));
  const lido = Hist.ler(s);
  assert.deepStrictEqual(lido.map(e => e.id), ['h2', 'h1']);
  assert.strictEqual(lido[1].info.nNF, '000001');
  assert.strictEqual(lido[1].resumo.ll, 192.10);
  assert.strictEqual(lido[1].resumo.itens, 1);
  assert.strictEqual(lido[1].cfg.margem, 25);
});

test('histórico: salvar de novo a mesma nota atualiza, não duplica', () => {
  let l = Hist.salvar([], nota('h1', '000001'));
  l = Hist.salvar(l, nota('h2', '000002'));
  l = Hist.salvar(l, { ...nota('h1', '000001'), resumo: { ...TOT, ll: 250 } });
  assert.deepStrictEqual(l.map(e => e.id), ['h1', 'h2']);
  assert.strictEqual(l[0].resumo.ll, 250);
});

test('histórico: exclui uma nota e respeita o limite de notas guardadas', () => {
  let l = [];
  for (let i = 1; i <= 5; i++) l = Hist.salvar(l, nota('h' + i, String(i)), 3);
  assert.deepStrictEqual(l.map(e => e.id), ['h5', 'h4', 'h3']);
  assert.deepStrictEqual(Hist.excluir(l, 'h4').map(e => e.id), ['h5', 'h3']);
});

test('histórico: conteúdo corrompido ou navegador bloqueado não quebra a página', () => {
  const s = armazenamento();
  s.setItem(Hist.CHAVE, '{isso não é JSON');
  assert.deepStrictEqual(Hist.ler(s), []);
  s.setItem(Hist.CHAVE, JSON.stringify({ a: 1 }));
  assert.deepStrictEqual(Hist.ler(s), []);
  s.setItem(Hist.CHAVE, JSON.stringify([null, { id: 'x' }, nota('h1', '1')]));
  assert.deepStrictEqual(Hist.ler(s).map(e => e.id), ['h1']);
  assert.deepStrictEqual(Hist.ler(null), []);
  assert.strictEqual(Hist.gravar(null, []), false);
  assert.strictEqual(Hist.gravar({ setItem() { throw new Error('cheio'); } }, []), false);
});
