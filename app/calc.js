/* Chagas Contábil — cálculo de custo líquido, preço de venda e lucro por produto.
   Funções puras: usadas pela página (index.html) e pelos testes (test.js). */
(function (root) {
  const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
  const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0; };

  // CST de ICMS com ST (cobrado antes ou retido na nota) e CSOSN equivalentes
  const CST_ST = ['10', '30', '60', '70', '201', '202', '203', '500'];
  // CST de ICMS em que o ICMS próprio destacado gera crédito.
  // Item com ST (inclusive CST 10 e 70) não gera crédito: o custo é o valor do produto mais o ICMS-ST.
  const CST_CRED = ['00', '20', '51', '90'];
  // PIS/COFINS do fornecedor: tributado (gera crédito no lucro real)
  const PIS_TRIB = ['01', '02', '03'];
  // Sem incidência na revenda (monofásico, alíquota zero, isenta, sem incidência, suspensão)
  const PIS_ZERO = ['04', '05', '06', '07', '08', '09'];
  // NCM de produtos monofásicos usados como apoio quando o CST não define (Lei 10.147/2000)
  const NCM_MONO = ['3001', '3003', '3004', '3303', '3304', '3305', '3306', '3307', '340111', '340120', '96032100'];

  const ehBonif = cfop => /910$/.test(String(cfop || ''));
  // código do ICMS sem a origem: "560" -> "60", "0500" -> "500", "60" -> "60"
  const cod = it => { const c = String(it.cstIcms || '').replace(/\D/g, ''); return c.length >= 3 ? c.slice(1) : c; };
  const ehST = it => CST_ST.includes(cod(it));
  // CSOSN (3 dígitos) em vez de CST (2 dígitos): fornecedor do Simples Nacional
  const ehSimples = it => cod(it).length === 3;
  const normaliza = s => String(s || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9]/g, '');
  const ncmMono = ncm => { const n = String(ncm || '').replace(/\D/g, ''); return NCM_MONO.some(p => n.startsWith(p)); };

  // NCM com alíquota zero de PIS/COFINS na venda: Lei 10.925/2004, art. 1º, conferido no texto do Planalto em 17/12/2026.
  // p: começo do NCM (só dígitos), como está na lei. exc: códigos que a lei exclui.
  // cond: a lei exige algo além do NCM; nesses casos o sistema só avisa e não altera o cálculo.
  // Ficam de fora os incisos definidos pelo tipo do produto e não pelo NCM (XI leite, XII queijos, XIII soro de leite)
  // e os insumos agropecuários (I a IV, VI, VII e X).
  const NCM_ZERO = [
    { inc: 'V', p: ['07133319', '07133329', '07133399', '100620', '100630', '110620'] },
    { inc: 'IX', nome: 'farinha, grumos, sêmolas e flocos de milho', p: ['110220', '110313', '110419'] },
    { inc: 'XIV', nome: 'farinha de trigo', p: ['11010010'] },
    { inc: 'XV', nome: 'trigo', p: ['1001'] },
    { inc: 'XVI', nome: 'pré-mistura para pão comum e pão comum', p: ['19012000', '19059090'], cond: 'mas só para o "Ex 01" da Tipi (pão comum)' },
    { inc: 'XVIII', nome: 'massas alimentícias', p: ['1902'], cond: 'mas o § 3º do artigo fala em prazo até 30/06/2012' },
    { inc: 'XIX', nome: 'carnes', p: ['0201', '0202', '02061000', '02062', '02102000', '05069000', '05100010', '1502101', '0203', '02063000', '02064', '0207', '0209', '02101', '0204'] },
    { inc: 'XIX, b', nome: 'carne de frango', p: ['02109900'], cond: 'mas só para carne de frango' },
    { inc: 'XIX, c', nome: 'miudezas de ovinos e caprinos', p: ['02068000'], cond: 'mas só para miudezas de ovinos e caprinos' },
    { inc: 'XX', nome: 'peixes', p: ['0302', '0303', '0304'], exc: ['03029000'] },
    { inc: 'XXI', nome: 'café', p: ['0901', '21011'] },
    { inc: 'XXII', nome: 'açúcar', p: ['17011400', '17019900'] },
    { inc: 'XXIII', nome: 'óleo de soja e outros óleos vegetais', p: ['1507', '1508', '1509', '1510', '1511', '1512', '1513', '1514'] },
    { inc: 'XXIV', nome: 'manteiga', p: ['04051000'] },
    { inc: 'XXV', nome: 'margarina', p: ['15171000'] },
    { inc: 'XXVI', nome: 'sabões de toucador', p: ['34011190'], cond: 'mas só para o "Ex 01" da Tipi' },
    { inc: 'XXVII', nome: 'higiene bucal ou dentária', p: ['3306'] },
    { inc: 'XXVIII', nome: 'papel higiênico', p: ['48181000'] }
  ];
  const fmtNcm = ncm => { const n = String(ncm || '').replace(/\D/g, ''); return n.length === 8 ? n.slice(0, 4) + '.' + n.slice(4, 6) + '.' + n.slice(6) : n; };
  // O NCM tem alíquota zero de PIS/COFINS na venda? Devolve null ou { certo, base, nome, cond }.
  // certo = a lei define só pelo NCM: sai o PIS/COFINS da venda e o crédito da compra. Com condição (cond), o sistema só avisa.
  function ncmZero(ncm) {
    const n = String(ncm || '').replace(/\D/g, '');
    if (n.length !== 8) return null;
    const r = NCM_ZERO.find(x => x.p.some(p => n.startsWith(p)) && !(x.exc || []).includes(n));
    return r ? { certo: !r.cond, base: 'Lei 10.925/2004, art. 1º, ' + r.inc, nome: r.nome || '', cond: r.cond || '' } : null;
  }
  // Simples Nacional: receita de produto monofásico de PIS/COFINS sai da parcela de PIS/COFINS do DAS
  // (LC 123/2006, art. 18, § 4º-A, I). Sugestão na importação: CST do fornecedor 04 (monofásico, revenda
  // a alíquota zero) ou 05 (substituição tributária) ou, sem CST, NCM de monofásico (Lei 10.147/2000).
  // Fabricante que vende monofásico costuma usar CST 02: nesse caso o contador marca à mão.
  function monoSN(it) {
    const pis = String(it.pisCst || '').replace(/\D/g, '');
    if (pis) return ['04', '05'].includes(pis.padStart(2, '0'));
    return ncmMono(it.ncm);
  }

  // Aviso para o contador sobre o PIS/COFINS de um item conforme o NCM ('' quando não há o que avisar)
  function avisoNcm(it, regime) {
    const z = ncmZero(it.ncm), pis = String(it.pisCst || '').padStart(2, '0');
    if (!z || PIS_ZERO.includes(pis)) return ''; // o fornecedor já informou que não há PIS/COFINS
    const oque = 'NCM ' + fmtNcm(it.ncm) + (z.nome ? ' (' + z.nome + ')' : '');
    if (regime === 'sn') return oque + ': tem alíquota zero de PIS/COFINS (' + z.base + ') no Lucro Real e no Presumido. No Simples Nacional o sistema mantém o PIS/COFINS dentro do DAS: confira se cabe segregar e, se for o caso, marque "Monofásico (Simples)".';
    if (!z.certo) return oque + ': pode ter alíquota zero de PIS/COFINS na venda (' + z.base + '), ' + z.cond + '. O sistema não alterou nada: confira e, se for o caso, desmarque "PIS/COF venda".';
    return oque + ': alíquota zero de PIS/COFINS na venda (' + z.base + '). O sistema tirou o PIS/COFINS da venda.'
      + (PIS_TRIB.includes(pis) ? ' O fornecedor tributou a nota (CST ' + pis + '), mas o sistema também tirou o crédito de PIS/COFINS da compra.' : '');
  }

  // Sugestões automáticas de cada item na importação
  function sugerir(it, uf) {
    const st = ehST(it);
    const pis = String(it.pisCst || '').padStart(2, '0');
    let pcVenda;
    const zero = ncmZero(it.ncm);
    if (zero && zero.certo) pcVenda = false; // alíquota zero pelo NCM, mesmo que o fornecedor tenha tributado
    else if (PIS_TRIB.includes(pis)) pcVenda = true;
    else if (PIS_ZERO.includes(pis)) pcVenda = false;
    else pcVenda = !ncmMono(it.ncm);
    let icmsVenda = 0;
    // interestadual ou fornecedor do Simples (a nota não traz a alíquota): o usuário preenche
    if (!st) icmsVenda = (!ehSimples(it) && uf.emit && uf.dest && uf.emit === uf.dest) ? num(it.pICMS) + num(it.pFCP) : null;
    return { pcVenda, icmsVenda, st };
  }

  // Custos e créditos de um item (totais do item)
  function custos(it, cfg) {
    const bonif = ehBonif(it.cfop);
    const st = ehST(it);
    const vProd = num(it.vProd), vDesc = num(it.vDesc), vFrete = num(it.vFrete), vSeg = num(it.vSeg), vOutro = num(it.vOutro), vIPI = num(it.vIPI);
    const vST = num(it.vICMSST) + num(it.vFCPST);
    const mercadoria = vProd - vDesc + vFrete + vSeg + vOutro + vIPI + vST; // valor se fosse comprado
    const pago = bonif ? 0 : mercadoria;
    // Fornecedor do Simples Nacional: só o crédito destacado na nota (campo vCredICMSSN do XML
    // ou valor das observações, informado pelo usuário). Sem destaque, não há crédito.
    // Empresa do Simples Nacional não aproveita crédito de ICMS nem de PIS/COFINS na compra (LC 123/2006, art. 23).
    const sn = cfg.regime === 'sn';
    const credSimples = !sn && ehSimples(it) ? num(it.vCredICMSSN) : 0;
    const credIcms = st || sn ? 0 : (CST_CRED.includes(cod(it)) ? num(it.vICMS) + (cfg.credFcp ? num(it.vFCP) : 0) : 0) + credSimples;
    const pisCredita = cfg.regime === 'real' && (it.pcCredito || (bonif && it.pcVenda));
    // Base do crédito de PIS/COFINS: aquisição sem ICMS-ST, sem o ICMS destacado (Lei 14.592/2023)
    // e sem o IPI (IN RFB 2.121/2022; decisão do responsável técnico em 17/12/2026).
    // O IPI continua no custo do produto; só não entra na base do crédito.
    const baseCred = Math.max(0, vProd - vDesc + vFrete + vSeg + vOutro - num(it.vICMS));
    const credPisR = pisCredita ? r2(baseCred * cfg.pisReal / 100) + r2(baseCred * cfg.cofReal / 100) : 0;
    const credPis = bonif ? 0 : credPisR;
    const liquido = pago - credIcms - credPis;          // custo efetivo
    const reposicao = mercadoria - credIcms - credPisR;  // custo se tivesse sido comprado (base de preço da bonificação)
    // parc: parcelas usadas na memória de cálculo do custo (ver memoria)
    const parc = { vProd, vDesc, vFrete, vSeg, vOutro, vIPI, vST, credSimples: st ? 0 : credSimples, baseCred, aliqPc: cfg.pisReal + cfg.cofReal };
    return { bonif, st, pago, credIcms, credPis, liquido, reposicao, parc };
  }

  // Memória de cálculo do custo de uma linha do resultado: as parcelas somadas dão o custo total
  // (l.liquido), que dividido pela quantidade é o custo por unidade. Só explica; não calcula nada novo.
  function memoria(l) {
    const p = l.parc, ps = [];
    const add = (rotulo, valor, extra) => { if (Math.abs(valor) >= 0.005) ps.push({ rotulo, valor, ...extra }); };
    if (l.bonif) ps.push({ rotulo: 'Bonificação: nada foi pago ao fornecedor', valor: 0 });
    else {
      ps.push({ rotulo: 'Valor do produto na nota', valor: p.vProd });
      add('Desconto', -p.vDesc); add('Frete', p.vFrete); add('Seguro', p.vSeg); add('Outras despesas', p.vOutro);
      add('IPI', p.vIPI); add('ICMS-ST (substituição tributária)', p.vST);
    }
    add('Crédito de ICMS destacado na nota', -(l.credIcms - l.bonifCred - p.credSimples));
    add('Crédito de ICMS do fornecedor do Simples', -p.credSimples);
    add('Crédito de PIS/COFINS', -l.credPis, { base: p.baseCred, aliq: p.aliqPc });
    add('Crédito de ICMS da bonificação recebida', -l.bonifCred);
    return { parcelas: ps, total: l.liquido, q: l.q, bonifQ: l.bonifQ };
  }

  // Monta as linhas de resultado (aplica a regra da bonificação)
  function linhas(itens, cfg) {
    let ls = itens.filter(i => num(i.q) > 0).map(it => ({ it, q: num(it.q), ...custos(it, cfg), bonifQ: 0, bonifCred: 0 }));
    const compras = ls.filter(l => !l.bonif);
    const chave = it => it.cEAN && it.cEAN !== 'SEM GTIN' ? 'E' + it.cEAN : it.cProd ? 'C' + normaliza(it.cProd) : 'D' + normaliza(it.xProd);
    const par = l => compras.find(c => chave(c.it) === chave(l.it) || normaliza(c.it.xProd) === normaliza(l.it.xProd));
    // custo zero: a bonificação usa o mesmo preço-base do produto igual comprado na nota
    ls.forEach(l => { const a = l.bonif && par(l); if (a) l.reposicao = a.reposicao / a.q * l.q; });
    if (cfg.bonif === 'diluir') {
      ls = ls.filter(l => {
        if (!l.bonif) return true;
        const alvo = par(l);
        if (!alvo) return true;
        alvo.q += l.q; alvo.bonifQ += l.q; alvo.liquido += l.liquido; alvo.credIcms += l.credIcms; alvo.bonifCred += l.credIcms;
        alvo.reposicao = alvo.liquido; // preço sobre o custo diluído
        return false;
      });
    }
    return ls;
  }

  function precificar(itens, cfg) {
    const real = cfg.regime === 'real', sn = cfg.regime === 'sn';
    // Simples Nacional: alíquota efetiva do DAS e percentuais de repartição do ICMS e do PIS + COFINS,
    // informados pelo contador (extrato do PGDAS-D / Anexo I da LC 123/2006). Nenhum valor é presumido.
    const snAliq = num(cfg.snAliq) / 100, snIcms = num(cfg.snIcms) / 100, snPc = num(cfg.snPc) / 100;
    let semSeg = 0; // itens com ST ou monofásicos sem o percentual de repartição informado
    const pcAliq = real ? (cfg.pisReal + cfg.cofReal) / 100 : (cfg.pisPres + cfg.cofPres) / 100;
    const irPres = real ? 0 : (cfg.presIr / 100 * (0.15 + (cfg.adicional ? 0.10 : 0)) + cfg.presCs / 100 * 0.09);
    const out = linhas(itens, cfg).map(l => {
      const it = l.it;
      const m = (it.margem === '' || it.margem == null ? cfg.margem : num(it.margem)) / 100;
      const icms = sn ? 0 : it.icmsVenda == null || it.icmsVenda === '' ? null : num(it.icmsVenda) / 100;
      const pc = sn ? 0 : it.pcVenda ? pcAliq : 0;
      // DAS do item: alíquota efetiva menos a parcela do ICMS (item com ST) e a do PIS/COFINS (monofásico),
      // LC 123/2006, art. 18, § 4º-A, I e II
      let das = 0;
      if (sn) {
        const segIcms = l.st, segPc = !!it.snMono;
        if ((segIcms && !snIcms) || (segPc && !snPc)) semSeg++;
        das = snAliq * (1 - (segIcms ? snIcms : 0) - (segPc ? snPc : 0));
      }
      const cBase = l.reposicao / l.q; // base do preço por unidade
      const cUn = l.liquido / l.q;     // custo efetivo por unidade
      let preco = null, aviso = '';
      if (sn && !(snAliq > 0)) aviso = 'Informe a alíquota efetiva do DAS';
      else if (icms == null) aviso = 'Informe a alíquota de ICMS na venda';
      else if (cfg.tipo === 'markup') preco = cBase * (1 + m);
      else if (cfg.tipo === 'margem') { preco = m < 1 ? cBase / (1 - m) : null; if (m >= 1) aviso = 'Margem de 100% ou mais: não existe preço que atenda'; }
      else { const d = sn ? 1 - das - m : 1 - icms - pc * (1 - icms) - irPres - m; preco = d > 0 ? cBase / d : null; if (d <= 0) aviso = 'Tributos + margem passam de 100%'; }
      if (preco != null) preco = r2(preco);
      if (it.precoManual !== '' && it.precoManual != null && num(it.precoManual) > 0) preco = num(it.precoManual);
      let icmsV = 0, pcV = 0, dasV = 0, lai = 0;
      if (preco != null) {
        icmsV = preco * icms;
        pcV = (preco - icmsV) * pc; // ICMS fora da base (Tema 69 STF)
        dasV = preco * das;         // Simples: DAS sobre a receita bruta
        lai = preco - icmsV - pcV - dasV - cUn;
      }
      // Simples: IRPJ e CSLL já estão dentro do DAS
      const irUn = preco == null || sn ? 0 : real ? Math.max(0, lai) * cfg.irReal / 100 : preco * irPres;
      return { id: it.id, nome: it.xProd, bonif: l.bonif, bonifQ: l.bonifQ, st: l.st, q: l.q, cUn, cBase, preco, icmsV, pcV, dasV, das, lai, irUn, ll: lai - irUn, aviso,
        credIcms: l.credIcms, credPis: l.credPis, pago: l.pago, mem: memoria(l) };
    });
    const ok = out.filter(o => o.preco != null);
    const sum = f => ok.reduce((s, o) => s + f(o) * o.q, 0);
    const receita = sum(o => o.preco), custo = sum(o => o.cUn), trib = sum(o => o.icmsV + o.pcV + o.dasV), lai = sum(o => o.lai);
    const ir = sn ? 0 : real ? Math.max(0, lai) * cfg.irReal / 100 : sum(o => o.irUn); // IR/CS sobre o lucro somado
    return { linhas: out, tot: { receita, custo, trib, ir, ll: lai - ir, lai, pago: out.reduce((s, o) => s + o.pago, 0),
      prejuizo: ok.filter(o => o.ll < 0).length, pendentes: out.length - ok.length, semSeg } };
  }

  // Leitura do XML da NF-e (recebe um Document já parseado)
  function lerXml(doc) {
    const q = (el, tag) => { const x = el.getElementsByTagNameNS ? el.getElementsByTagNameNS('*', tag)[0] : null; return x || el.getElementsByTagName(tag)[0] || null; };
    const t = (el, tag) => { const x = el && q(el, tag); return x ? x.textContent.trim() : ''; };
    const all = (el, tag) => Array.from(el.getElementsByTagNameNS ? el.getElementsByTagNameNS('*', tag) : el.getElementsByTagName(tag));
    const el1 = el => Array.from(el.childNodes).find(n => n.nodeType === 1) || null;
    const infNFe = q(doc, 'infNFe');
    if (!infNFe) throw new Error('Arquivo não é um XML de NF-e');
    const emit = q(infNFe, 'emit'), dest = q(infNFe, 'dest'), ide = q(infNFe, 'ide');
    const info = { nNF: t(ide, 'nNF'), dhEmi: (t(ide, 'dhEmi') || t(ide, 'dEmi')).slice(0, 10), emit: t(emit, 'xNome'), dest: t(dest, 'xNome'),
      ufEmit: t(q(emit, 'enderEmit'), 'UF'), ufDest: t(q(dest, 'enderDest'), 'UF'), vNF: num(t(q(infNFe, 'ICMSTot'), 'vNF')),
      infCpl: t(q(infNFe, 'infAdic'), 'infCpl') }; // observações da nota (onde o Simples costuma informar o crédito)
    const itens = all(infNFe, 'det').map((det, i) => {
      const prod = q(det, 'prod'), imp = q(det, 'imposto');
      const icmsGrp = q(imp, 'ICMS'); const g = icmsGrp && el1(icmsGrp);
      const pisGrp = q(imp, 'PIS'); const pg = pisGrp && el1(pisGrp);
      const orig = t(g, 'orig'), cst = t(g, 'CST') || t(g, 'CSOSN');
      return { id: 'x' + i + '_' + Date.now(), cProd: t(prod, 'cProd'), cEAN: t(prod, 'cEAN'), xProd: t(prod, 'xProd'), ncm: t(prod, 'NCM'), cfop: t(prod, 'CFOP'),
        q: num(t(prod, 'qCom')), uCom: t(prod, 'uCom'), vProd: num(t(prod, 'vProd')), vDesc: num(t(prod, 'vDesc')), vFrete: num(t(prod, 'vFrete')),
        vSeg: num(t(prod, 'vSeg')), vOutro: num(t(prod, 'vOutro')), vIPI: num(t(q(imp, 'IPI') || det, 'vIPI')),
        cstIcms: (orig || '0') + cst, pICMS: num(t(g, 'pICMS')), vICMS: num(t(g, 'vICMS')), pFCP: num(t(g, 'pFCP')), vFCP: num(t(g, 'vFCP')),
        vICMSST: num(t(g, 'vICMSST')), vFCPST: num(t(g, 'vFCPST')), vCredICMSSN: num(t(g, 'vCredICMSSN')), pisCst: t(pg, 'CST') };
    });
    itens.forEach(it => { const s = sugerir(it, { emit: info.ufEmit, dest: info.ufDest }); it.pcVenda = s.pcVenda;
      // NCM com alíquota zero (Lei 10.925/2004): sem crédito de PIS/COFINS na compra, mesmo que o fornecedor
      // tenha tributado a nota (decisão do responsável técnico em 17/12/2026)
      const zero = (ncmZero(it.ncm) || {}).certo;
      it.snMono = monoSN(it);
      it.pcCredito = !zero && (PIS_TRIB.includes(String(it.pisCst).padStart(2, '0')) || (!it.pisCst && s.pcVenda)); it.icmsVenda = s.icmsVenda; it.margem = ''; it.precoManual = ''; });
    return { info, itens };
  }

  // A observação da nota cita crédito de ICMS do Simples? (só avisa; não extrai valor do texto)
  const citaCreditoSimples = txt => /cr[eé]dito\s+(de|do)\s+icms|aproveitamento\s+d[eo]\s+cr[eé]dito|art(igo)?\.?\s*23\b.*123|\b123\s*\/\s*(20)?06/i.test(String(txt || ''));

  const api = { precificar, lerXml, sugerir, custos, ehBonif, ehST, ehSimples, citaCreditoSimples, ncmZero, avisoNcm, monoSN, fmtNcm, num, r2 };
  if (typeof module !== 'undefined') module.exports = api; else root.Calc = api;
})(this);
