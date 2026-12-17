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

// ---------------------------------------------------------------------------
// Casos pequenos, conferidos à mão, para os caminhos que a nota de validação
// não exercita (Lucro Presumido, margem bruta, frete/desconto/IPI, compra
// interestadual e avisos). Um item de R$ 100,00 com ICMS de 18% destacado.
const item = o => ({ id: 'i1', xProd: 'PRODUTO TESTE', cfop: '5102', cstIcms: '000', q: 8, vProd: 100, pICMS: 18, vICMS: 18,
  pisCst: '01', pcVenda: true, pcCredito: true, icmsVenda: 18, margem: '', precoManual: '', ...o });

test('Lucro Presumido: sem crédito de PIS/COFINS, IRPJ/CSLL pela presunção sobre a receita', () => {
  const R = Calc.precificar([item()], { ...CFG, regime: 'pres' });
  const l = R.linhas[0];
  assert.strictEqual(r2(R.tot.custo), 82);      // 100,00 - 18,00 de ICMS; sem crédito de PIS/COFINS
  assert.strictEqual(l.preco, 12.81);            // 10,25 x 1,25 = 12,8125
  assert.strictEqual(r2(R.tot.receita), 102.48); // 8 x 12,81
  assert.strictEqual(r2(R.tot.trib), 21.51);     // ICMS 18% + PIS/COFINS 3,65% sobre o preço sem ICMS
  assert.strictEqual(r2(R.tot.ir), 3.16);        // 3,08% da receita (8% x 25% + 12% x 9%)
  assert.strictEqual(r2(R.tot.ll), -4.19);
  assert.strictEqual(R.tot.prejuizo, 1);
});

test('Lucro Real, margem bruta sobre o preço: crédito de PIS/COFINS sem o ICMS na base', () => {
  const R = Calc.precificar([item()], { ...CFG, tipo: 'margem' });
  assert.strictEqual(r2(R.tot.custo), 74.42);    // 100,00 - 18,00 - (1,35 + 6,23) sobre a base de 82,00
  assert.strictEqual(R.linhas[0].preco, 12.4);   // 9,3025 / 0,75
  assert.strictEqual(r2(R.tot.ir), 0);           // prejuízo: sem IRPJ/CSLL
  assert.strictEqual(r2(R.tot.ll), -0.6);
});

test('custo com desconto, frete e IPI', () => {
  const it = item({ q: 1, vDesc: 10, vFrete: 5, vIPI: 4, vICMS: 17.1 });
  const pres = Calc.precificar([it], { ...CFG, regime: 'pres' });
  assert.strictEqual(r2(pres.tot.pago), 99);     // 100 - 10 + 5 + 4
  assert.strictEqual(r2(pres.tot.custo), 81.9);  // 99,00 - 17,10 de ICMS
  const real = Calc.precificar([it], CFG);
  // O IPI entra no custo, mas não na base do crédito de PIS/COFINS (regra de 17/12/2026):
  // base = 100 - 10 + 5 - 17,10 = 77,90; crédito = 1,29 + 5,92 = 7,21; custo = 99,00 - 17,10 - 7,21
  assert.strictEqual(r2(real.tot.custo), 74.69);
  assert.strictEqual(r2(Calc.custos(it, CFG).credPis), 7.21);
  // sem IPI na nota, nada muda: mesma base e mesmo crédito
  assert.strictEqual(r2(Calc.custos(item({ q: 1, vDesc: 10, vFrete: 5, vICMS: 17.1 }), CFG).credPis), 7.21);
});

test('compra interestadual: ICMS na venda fica em branco até o usuário informar', () => {
  const det = (n, grupo, uf) => `<det nItem="${n}"><prod><cProd>P${n}</cProd><cEAN>SEM GTIN</cEAN><xProd>PRODUTO ${n}</xProd><NCM>39241000</NCM><CFOP>${uf}</CFOP><uCom>UN</uCom><qCom>10</qCom><vProd>100</vProd></prod><imposto><ICMS>${grupo}</ICMS><PIS><PISAliq><CST>01</CST></PISAliq></PIS></imposto></det>`;
  const x = `<?xml version="1.0"?><nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe2"><ide><nNF>000002</nNF><dhEmi>2026-12-17T10:00:00-03:00</dhEmi></ide><emit><xNome>FORNECEDOR</xNome><enderEmit><UF>BA</UF></enderEmit></emit><dest><xNome>CLIENTE</xNome><enderDest><UF>SE</UF></enderDest></dest>`
    + det(1, '<ICMS00><orig>0</orig><CST>00</CST><vBC>100</vBC><pICMS>7</pICMS><vICMS>7</vICMS></ICMS00>', '6102')
    + det(2, '<ICMS60><orig>0</orig><CST>60</CST></ICMS60>', '6405')
    + '<total><ICMSTot><vNF>200</vNF></ICMSTot></total></infNFe></NFe></nfeProc>';
  const d = Calc.lerXml(new DOMParser().parseFromString(x, 'text/xml'));
  assert.strictEqual(d.itens[0].icmsVenda, null); // tributado, de outro estado: o usuário informa a alíquota interna
  assert.strictEqual(d.itens[1].icmsVenda, 0);    // com ST: sem ICMS na venda
  let R = Calc.precificar(d.itens, CFG);
  assert.strictEqual(R.tot.pendentes, 1);
  assert.strictEqual(R.linhas[0].preco, null);
  assert.match(R.linhas[0].aviso, /Informe a alíquota de ICMS/);
  d.itens[0].icmsVenda = 19;
  R = Calc.precificar(d.itens, CFG);
  assert.strictEqual(R.tot.pendentes, 0);
});

test('margem impossível gera aviso em vez de linha em branco', () => {
  const m = Calc.precificar([item()], { ...CFG, tipo: 'margem', margem: 100 });
  assert.strictEqual(m.linhas[0].preco, null);
  assert.match(m.linhas[0].aviso, /100%/);
  assert.strictEqual(m.tot.pendentes, 1);
  const d = Calc.precificar([item()], { ...CFG, tipo: 'divisor', margem: 90 });
  assert.strictEqual(d.linhas[0].preco, null);
  assert.match(d.linhas[0].aviso, /passam de 100%/);
});

// Regra definida pelo responsável técnico em 17/12/2026.
test('item com ST (CST 10 e 70): sem crédito de ICMS, custo = valor do produto + ST', () => {
  for (const cst of ['010', '070']) {
    const c = Calc.custos(item({ q: 1, cstIcms: cst, vICMSST: 12, icmsVenda: 0 }), { ...CFG, regime: 'pres' });
    assert.strictEqual(c.credIcms, 0);         // o ICMS próprio de 18,00 destacado não é crédito
    assert.strictEqual(r2(c.liquido), 112);    // 100,00 + 12,00 de ST
  }
  // sem ST (CST 00), o ICMS destacado continua sendo crédito
  assert.strictEqual(Calc.custos(item({ q: 1 }), { ...CFG, regime: 'pres' }).credIcms, 18);
});

// Regra definida pelo responsável técnico em 17/12/2026.
test('fornecedor do Simples: crédito de ICMS só quando destacado na nota', () => {
  const pres = { ...CFG, regime: 'pres' };
  // CSOSN 101 com crédito destacado de R$ 3,50
  assert.strictEqual(r2(Calc.custos(item({ q: 1, cstIcms: '0101', vICMS: 0, vCredICMSSN: 3.5 }), pres).liquido), 96.5);
  // CSOSN 102, sem crédito destacado: custo cheio
  assert.strictEqual(r2(Calc.custos(item({ q: 1, cstIcms: '0102', vICMS: 0 }), pres).liquido), 100);
  // com ST (CSOSN 201): sem crédito, custo = valor do produto + ST
  assert.strictEqual(r2(Calc.custos(item({ q: 1, cstIcms: '0201', vICMS: 0, vCredICMSSN: 3.5, vICMSST: 12 }), pres).liquido), 112);
  // fornecedor do regime normal (CST 00) não usa o campo do Simples
  assert.strictEqual(Calc.custos(item({ q: 1, vCredICMSSN: 3.5 }), pres).credIcms, 18);
});

test('XML de fornecedor do Simples: lê o crédito destacado e as observações; ICMS na venda fica em branco', () => {
  const det = (n, grupo) => `<det nItem="${n}"><prod><cProd>S${n}</cProd><cEAN>SEM GTIN</cEAN><xProd>PRODUTO SIMPLES ${n}</xProd><NCM>39241000</NCM><CFOP>5102</CFOP><uCom>UN</uCom><qCom>1</qCom><vProd>100</vProd></prod><imposto><ICMS>${grupo}</ICMS><PIS><PISOutr><CST>49</CST></PISOutr></PIS></imposto></det>`;
  const x = `<?xml version="1.0"?><nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe3"><ide><nNF>000003</nNF><dhEmi>2026-12-17T10:00:00-03:00</dhEmi></ide><emit><xNome>FORNECEDOR</xNome><enderEmit><UF>SE</UF></enderEmit></emit><dest><xNome>CLIENTE</xNome><enderDest><UF>SE</UF></enderDest></dest>`
    + det(1, '<ICMSSN101><orig>0</orig><CSOSN>101</CSOSN><pCredSN>3.50</pCredSN><vCredICMSSN>3.50</vCredICMSSN></ICMSSN101>')
    + det(2, '<ICMSSN102><orig>0</orig><CSOSN>102</CSOSN></ICMSSN102>')
    + '<total><ICMSTot><vNF>200</vNF></ICMSTot></total><infAdic><infCpl>PERMITE O APROVEITAMENTO DO CREDITO DE ICMS NO VALOR DE R$ 3,50</infCpl></infAdic></infNFe></NFe></nfeProc>';
  const d = Calc.lerXml(new DOMParser().parseFromString(x, 'text/xml'));
  assert.strictEqual(d.itens[0].vCredICMSSN, 3.5);
  assert.strictEqual(d.itens[1].vCredICMSSN, 0);
  assert.strictEqual(d.itens[0].icmsVenda, null); // a nota do Simples não traz alíquota: o usuário informa
  assert.match(d.info.infCpl, /APROVEITAMENTO DO CREDITO/);
  assert.strictEqual(Calc.citaCreditoSimples(d.info.infCpl), true);
  assert.strictEqual(Calc.citaCreditoSimples('ENTREGA NA SEGUNDA-FEIRA'), false);
  const R = Calc.precificar(d.itens.map(i => ({ ...i, icmsVenda: 19 })), { ...CFG, regime: 'pres' });
  assert.strictEqual(r2(R.tot.custo), 196.5); // 200,00 - 3,50 de crédito destacado
});

test('memória de cálculo: as parcelas somadas dão o custo de cada produto', () => {
  const soma = m => r2(m.parcelas.reduce((s, p) => s + p.valor, 0));
  // nota de validação, nas duas formas de tratar a bonificação e nos dois regimes
  for (const cfg of [CFG, { ...CFG, bonif: 'diluir' }, { ...CFG, regime: 'pres' }]) {
    const R = Calc.precificar(itens, cfg);
    assert.strictEqual(R.linhas.length > 0, true);
    for (const l of R.linhas) {
      assert.strictEqual(soma(l.mem), r2(l.mem.total), l.nome);
      assert.strictEqual(r2(l.mem.total / l.mem.q), r2(l.cUn), l.nome);
    }
    assert.strictEqual(r2(R.linhas.reduce((s, l) => s + l.mem.total, 0)), r2(R.tot.custo));
  }
  // conferido à mão: R$ 100,00 - 10,00 de desconto + 5,00 de frete + 4,00 de IPI,
  // - 17,10 de crédito de ICMS - 7,21 de crédito de PIS/COFINS (9,25% sobre 77,90) = 74,69
  const it = item({ q: 1, vDesc: 10, vFrete: 5, vIPI: 4, vICMS: 17.1 });
  const m = Calc.precificar([it], CFG).linhas[0].mem;
  assert.deepStrictEqual(m.parcelas.map(p => [p.rotulo, r2(p.valor)]), [
    ['Valor do produto na nota', 100], ['Desconto', -10], ['Frete', 5], ['IPI', 4],
    ['Crédito de ICMS destacado na nota', -17.1], ['Crédito de PIS/COFINS', -7.21]]);
  assert.strictEqual(r2(m.parcelas[5].base), 77.9);
  assert.strictEqual(r2(m.parcelas[5].aliq), 9.25);
  assert.strictEqual(r2(m.total), 74.69);
  // bonificação diluída: o crédito de ICMS da bonificação aparece separado e a quantidade soma as duas
  const dil = Calc.precificar(itens, { ...CFG, bonif: 'diluir' }).linhas.find(l => l.bonifQ > 0);
  assert.strictEqual(dil.mem.q, 149);
  assert.strictEqual(dil.mem.bonifQ, 5);
});

// Lista conferida no texto da Lei 10.925/2004, art. 1º (Planalto), em 17/12/2026.
test('NCM: leitura do XML e alíquota zero de PIS/COFINS pela Lei 10.925/2004', () => {
  // a nota de validação traz NCM de 8 dígitos e CST de PIS em todos os itens
  assert.strictEqual(itens.every(i => /^\d{8}$/.test(i.ncm)), true);
  assert.strictEqual(itens.every(i => /^\d{2}$/.test(i.pisCst)), true);
  assert.strictEqual(Calc.fmtNcm('17011400'), '1701.14.00');

  // açúcar: só os dois códigos do inciso XXII
  assert.deepStrictEqual(Calc.ncmZero('17011400'), { certo: true, base: 'Lei 10.925/2004, art. 1º, XXII', nome: 'açúcar', cond: '' });
  assert.strictEqual(Calc.ncmZero('1701.99.00').certo, true);
  assert.strictEqual(Calc.ncmZero('17011300'), null);
  // outros incisos definidos só pelo NCM
  assert.strictEqual(Calc.ncmZero('15079011').base, 'Lei 10.925/2004, art. 1º, XXIII'); // óleo de soja
  assert.strictEqual(Calc.ncmZero('15159090'), null);   // posição 15.15 não está na lei
  assert.strictEqual(Calc.ncmZero('09012100').certo, true);  // café
  assert.strictEqual(Calc.ncmZero('48181000').certo, true);  // papel higiênico
  assert.strictEqual(Calc.ncmZero('03021100').certo, true);  // peixes, posição 03.02
  assert.strictEqual(Calc.ncmZero('03029000'), null);        // exceção expressa do inciso XX
  // incisos com condição além do NCM: o sistema só avisa
  assert.strictEqual(Calc.ncmZero('34011190').certo, false);
  assert.strictEqual(Calc.ncmZero('19021100').certo, false);
  // NCM incompleto ou vazio não é reconhecido
  assert.strictEqual(Calc.ncmZero('1701'), null);
  assert.strictEqual(Calc.ncmZero(''), null);

  // na importação: NCM com alíquota zero tira o PIS/COFINS da venda mesmo com CST 01 do fornecedor
  const uf = { emit: 'SP', dest: 'SE' };
  assert.strictEqual(Calc.sugerir({ ncm: '17011400', pisCst: '01', cstIcms: '000' }, uf).pcVenda, false);
  assert.strictEqual(Calc.sugerir({ ncm: '17011300', pisCst: '01', cstIcms: '000' }, uf).pcVenda, true);
  assert.strictEqual(Calc.sugerir({ ncm: '34011190', pisCst: '01', cstIcms: '000' }, uf).pcVenda, true); // condição: só avisa
  // avisos para o contador
  assert.match(Calc.avisoNcm({ ncm: '17011400', pisCst: '01' }), /NCM 1701\.14\.00 \(açúcar\): alíquota zero.*XXII.*CST 01.*tirou o crédito de PIS\/COFINS da compra/);

  // na leitura do XML: o mesmo item da nota de validação, trocado para açúcar 1701.14.00 (fornecedor com CST 01),
  // fica sem PIS/COFINS na venda e sem crédito na compra (decisão do responsável técnico em 17/12/2026)
  const ler = x => Calc.lerXml(new DOMParser().parseFromString(x, 'text/xml')).itens[0];
  const antes = ler(xml), depois = ler(xml.replace('<NCM>96190000</NCM>', '<NCM>17011400</NCM>'));
  assert.deepStrictEqual([antes.pisCst, antes.pcVenda, antes.pcCredito], ['01', true, true]);
  assert.deepStrictEqual([depois.pisCst, depois.pcVenda, depois.pcCredito], ['01', false, false]);
  assert.strictEqual(r2(Calc.custos(antes, CFG).liquido), 450.84);  // 496,80 - 45,96 de crédito
  assert.strictEqual(r2(Calc.custos(depois, CFG).liquido), 496.8);  // sem crédito: custo = valor da nota
  // conferido à mão: R$ 154,00 com R$ 18,48 de ICMS (12%), 20 unidades.
  // Com crédito de PIS/COFINS: 154 - 18,48 - 12,54 = 122,98. Sem crédito: 154 - 18,48 = 135,52 (R$ 6,78 por unidade)
  const ac = { id: 'a', xProd: 'ACUCAR', cfop: '6102', cstIcms: '000', q: 20, vProd: 154, pICMS: 12, vICMS: 18.48, pcVenda: false, icmsVenda: 19 };
  assert.strictEqual(r2(Calc.custos({ ...ac, pcCredito: true }, CFG).liquido), 122.98);
  assert.strictEqual(r2(Calc.custos({ ...ac, pcCredito: false }, CFG).liquido), 135.52);
  assert.strictEqual(r2(135.52 / 20), 6.78);
  assert.match(Calc.avisoNcm({ ncm: '34011190', pisCst: '01' }), /pode ter alíquota zero.*não alterou nada/);
  assert.strictEqual(Calc.avisoNcm({ ncm: '17011400', pisCst: '06' }), ''); // fornecedor já informou alíquota zero
  assert.strictEqual(Calc.avisoNcm({ ncm: '17011300', pisCst: '01' }), '');
});

// ---------------------------------------------------------------------------
// Simples Nacional. Alíquota efetiva e repartição são valores fictícios de teste
// (10%, ICMS 30% e PIS + COFINS 15% do DAS), escolhidos para a conta ficar redonda.
const SN = { ...CFG, regime: 'sn', snAliq: 10, snIcms: 30, snPc: 15 };

test('Simples: sem crédito de ICMS e PIS/COFINS na compra, DAS sobre o preço, sem IR à parte', () => {
  const R = Calc.precificar([item({ vCredICMSSN: 5 })], SN);
  const l = R.linhas[0];
  assert.strictEqual(l.cUn, 12.5);             // 100,00 / 8: nenhum crédito (LC 123/2006, art. 23)
  assert.strictEqual(l.preco, 15.63);          // 12,50 x 1,25 = 15,625
  assert.strictEqual(r2(l.dasV), 1.56);        // 10% de 15,63
  assert.strictEqual(l.irUn, 0);
  assert.strictEqual(r2(R.tot.receita), 125.04);
  assert.strictEqual(r2(R.tot.trib), 12.5);    // 8 x 1,563
  assert.strictEqual(R.tot.ir, 0);
  assert.strictEqual(r2(R.tot.ll), 12.54);     // 125,04 - 12,504 - 100,00
});

test('Simples: item com ST sai da parcela do ICMS; monofásico sai da do PIS/COFINS', () => {
  const st = item({ cstIcms: '060', vICMS: 0, pICMS: 0, vICMSST: 12, snMono: false });
  const l1 = Calc.precificar([st], SN).linhas[0];
  assert.strictEqual(l1.cUn, 14);               // (100,00 + 12,00 de ST) / 8
  assert.strictEqual(l1.preco, 17.5);
  assert.ok(Math.abs(l1.das - 0.07) < 1e-12);   // 10% x (1 - 30%)
  const l2 = Calc.precificar([{ ...st, snMono: true }], SN).linhas[0];
  assert.ok(Math.abs(l2.das - 0.055) < 1e-12);  // 10% x (1 - 30% - 15%)
  const l3 = Calc.precificar([item({ snMono: true })], SN).linhas[0];
  assert.ok(Math.abs(l3.das - 0.085) < 1e-12);  // 10% x (1 - 15%)
});

test('Simples: preço que cobre os impostos deixa 25% antes do lucro', () => {
  const l = Calc.precificar([item()], { ...SN, tipo: 'divisor' }).linhas[0];
  assert.strictEqual(l.preco, 19.23);           // 12,50 / (1 - 10% - 25%)
  assert.ok(Math.abs(l.lai / l.preco - 0.25) < 0.001);
});

test('Simples: sem a alíquota efetiva não calcula; sem repartição, avisa', () => {
  const R = Calc.precificar([item()], { ...SN, snAliq: '' });
  assert.strictEqual(R.linhas[0].preco, null);
  assert.strictEqual(R.linhas[0].aviso, 'Informe a alíquota efetiva do DAS');
  const R2 = Calc.precificar([item({ cstIcms: '060', vICMS: 0 })], { ...SN, snIcms: '' });
  assert.strictEqual(R2.tot.semSeg, 1);
  assert.ok(Math.abs(R2.linhas[0].das - 0.10) < 1e-12); // sem o percentual, nada é segregado
  // a compra interestadual não pede ICMS na venda no Simples (o ICMS está no DAS)
  assert.ok(Calc.precificar([item({ icmsVenda: null })], SN).linhas[0].preco > 0);
});

test('Simples: sugestão de monofásico na importação', () => {
  assert.strictEqual(Calc.monoSN({ pisCst: '04' }), true);
  assert.strictEqual(Calc.monoSN({ pisCst: '01', ncm: '33051000' }), false);
  assert.strictEqual(Calc.monoSN({ pisCst: '', ncm: '33051000' }), true);
  assert.strictEqual(Calc.monoSN({ pisCst: '06', ncm: '17019900' }), false);
  assert.ok(itens.every(i => typeof i.snMono === 'boolean'));
});
