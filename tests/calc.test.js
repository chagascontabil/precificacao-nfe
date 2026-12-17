// Validação com a NF-e de referência (caso conferido manualmente em 16/12/2026).
// O número da nota no XML é fictício (000001): o repositório é público.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { DOMParser } = require('@xmldom/xmldom');
const Calc = require('../app/calc.js');

const xml = fs.readFileSync(path.join(__dirname, 'nfe-exemplo.xml'), 'utf8');
const { info, itens } = Calc.lerXml(new DOMParser().parseFromString(xml, 'text/xml'));
const CFG = { regime: 'real', tipo: 'markup', margem: 25, irReal: 34, credFcp: false, bonif: 'zero',
  pisReal: 1.65, cofReal: 7.6, pisPres: 0.65, cofPres: 3, presIr: 8, presCs: 12, adicional: true };
const r2 = Calc.r2;
const linha = (R, nome) => R.linhas.find(l => l.nome.startsWith(nome) && !l.bonif);

test('lê o XML: 11 itens, total da nota', () => {
  assert.strictEqual(info.nNF, '000001');
  assert.strictEqual(itens.length, 11);
  assert.strictEqual(r2(itens.reduce((s, i) => s + i.vProd, 0)), 2248.11);
});

test('custo líquido unitário (créditos de ICMS e PIS/COFINS)', () => {
  const R = Calc.precificar(itens, CFG);
  assert.strictEqual(r2(linha(R, 'ABS.SEMP.LIVRE ESP.ADAPT').cUn), 3.13);
  assert.strictEqual(r2(linha(R, 'ABS.SEMP.LIVRE ESP.C/AB').cUn), 2.81);
  assert.strictEqual(r2(linha(R, 'ABS.SEMP.LIVRE NOT').cUn), 6.08);
  assert.strictEqual(r2(linha(R, 'ENX BUCAL LISTERINE COOL MINT 500').cUn), 16.50);
  assert.strictEqual(r2(linha(R, 'OLEO MAGICO JOJOBA').cUn), 11.31);
  assert.strictEqual(r2(R.tot.pago), 2181.36); // duplicatas 2 x 1.090,68
  assert.strictEqual(r2(R.tot.custo), 1927.14); // 1.934,21 - 7,07 (ICMS da bonificação do rícino)
});

test('markup 25% sobre o custo: óleos dão prejuízo', () => {
  const R = Calc.precificar(itens, CFG);
  const ab = linha(R, 'OLEO MAGICO ABACATE');
  assert.strictEqual(ab.preco, 12.39);
  assert.ok(ab.ll < 0);
  assert.strictEqual(R.tot.prejuizo, 3);
  assert.strictEqual(r2(R.tot.ll), 192.10);
});

test('markup divisor 25%: sem prejuízo e margem antes do IR = 25%', () => {
  const R = Calc.precificar(itens, { ...CFG, tipo: 'divisor' });
  const ab = linha(R, 'OLEO MAGICO ABACATE');
  assert.strictEqual(ab.preco, 20.23);
  assert.strictEqual(R.tot.prejuizo, 0);
  assert.ok(Math.abs(ab.lai / ab.preco - 0.25) < 0.001);
});

test('bonificação diluída no produto igual', () => {
  const R = Calc.precificar(itens, { ...CFG, bonif: 'diluir' });
  const lv = linha(R, 'ABS.SEMP.LIVRE ESP.C/AB');
  assert.strictEqual(lv.q, 149);
  assert.strictEqual(r2(lv.cUn), 2.72);
});
