# Precificação a partir da NF-e — Chagas Contábil

Sistema que lê o XML da NF-e de compra, calcula o **custo líquido** de cada produto (descontando os créditos de ICMS e PIS/COFINS), aplica a **margem** e os **tributos sobre o faturamento** e mostra o **lucro líquido por produto**.

Versão atual: protótipo de uma página só (HTML + JavaScript puro), sem servidor. O XML é lido no navegador e nada sai do computador de quem usa.

## Estrutura

| Caminho | O que é |
|---|---|
| `app/index.html` | Tela em 3 passos: enviar a nota, informar empresa e margem, ver preço e lucro |
| `app/exemplo.js` | Nota de exemplo (anonimizada) do botão "Ver um exemplo" |
| `app/calc.js` | Regras de cálculo (funções puras, sem tela). **É o coração do sistema.** |
| `app/historico.js` | Histórico de notas salvo no navegador de quem usa (localStorage) |
| `app/logo.png` | Logomarca negativa (fundo azul-marinho) |
| `app/icone-32.png`, `app/icone-192.png`, `app/icone-apple.png` | Ícone do sistema (aba do navegador, favoritos e atalho no celular): símbolo oficial da Chagas Contábil, só reduzido, sem redesenho |
| `.github/workflows/pages.yml` | Publicação automática no GitHub Pages (testa antes de publicar) |
| `tests/calc.test.js` | Testes automáticos com a NF-e de validação (caso conferido à mão) |
| `tests/historico.test.js` | Testes automáticos do histórico |
| `tests/nfe-exemplo.xml` | XML de teste montado a partir do DANFE, anonimizado: sem fornecedor, sem cliente e com número de nota fictício (000001). Os valores são os da nota conferida. |

## Como usar

```bash
npm install      # só para os testes
npm test         # roda a validação
npm start        # abre o app em http://localhost:8080
```

Ou abra `app/index.html` direto no navegador.

A tela foi feita para o cliente usar sozinho, no computador (no celular ela se adapta):

1. **Envie a nota fiscal de compra.** A página abre em branco. Clique na área tracejada (ou arraste o arquivo) e escolha o XML da NF-e. "Ver um exemplo" carrega uma nota de demonstração (lucro líquido de R$ 192,10 com margem de 25%). Sem XML, dá para digitar os produtos.
2. **Informe a empresa e a margem.** Regime de tributação (Lucro Real, Presumido ou Simples Nacional), margem desejada e como aplicá-la; cada forma mostra um exemplo com um produto de R$ 10,00. As alíquotas e demais parâmetros ficam recolhidos em "Ajustes do contador".
3. **Veja o preço e o lucro.** Uma frase resume o resultado; a tabela mostra, por produto, custo, preço de venda, impostos e lucro. O preço pode ser digitado na própria tabela para testar outro valor (apagar volta ao sugerido). Em vermelho, só o que dá prejuízo.

Outros pontos da tela:

- Se a nota não traz o ICMS da venda (compra de outro estado ou de fornecedor do Simples), aparece um aviso único pedindo a alíquota, que é aplicada a todos os produtos pendentes. O aviso fica no começo do passo 3; enquanto nenhum produto tem preço, os totais não aparecem (antes ficavam em R$ 0,00). A alíquota aplicada fica guardada neste navegador e já vem preenchida na nota seguinte: basta conferir e clicar em "Aplicar". O sistema não aplica sozinho.
- **"ver a conta"**, embaixo do custo de cada produto, abre a memória de cálculo: valor na nota, desconto, frete, IPI, ICMS-ST, cada crédito de imposto (com a base e a alíquota do PIS/COFINS), o custo total e a divisão pela quantidade. Serve para o cliente e para a equipe conferirem de onde saiu o custo por unidade.
- "Copiar para colar no Excel" copia a tabela completa, com ICMS e PIS/COFINS separados.
- "Salvar no histórico" guarda a nota (itens, parâmetros e resultado) **no navegador de quem está usando**. A lista "Notas salvas neste computador" só aparece quando há nota salva; "Abrir" traz a nota de volta e "Excluir" pede um segundo clique.
- **NCM de cada produto.** O sistema lê o NCM e o CST de PIS/COFINS do XML e mostra os dois na tabela do contador. Se o NCM tem alíquota zero de PIS/COFINS pela Lei 10.925/2004 (açúcar, café, óleos vegetais, carnes, peixes, farinha de trigo, manteiga, margarina, papel higiênico e outros), o produto fica sem PIS/COFINS na venda e sem crédito de PIS/COFINS na compra, e o contador vê um aviso com o inciso da lei. Em produto digitado à mão, basta informar o NCM.
- A parte técnica (NCM, CFOP, CST, créditos, ICMS e PIS/COFINS por item, observações da nota) fica recolhida em "Dados da nota e ajustes por produto (para o contador)".
- Avisos e erros não usam vermelho; o vermelho fica reservado para prejuízo.

### Sobre o histórico

- Nada é salvo sozinho: só entra no histórico o que o usuário mandar salvar.
- Fica só naquele navegador, naquele computador. Não aparece em outro computador nem em outro navegador, e some se o usuário limpar os dados de navegação.
- Guarda as 50 notas mais recentes.
- Em computador compartilhado, use "Limpar histórico" ao terminar: quem abrir o site no mesmo navegador vê as notas salvas.

## Site publicado

Endereço: https://chagascontabil.github.io/precificacao-nfe/

- A publicação é automática: a cada envio (push) para a branch `main`, o GitHub Actions roda `npm test` e **só publica a pasta `app/` se os testes passarem** (`.github/workflows/pages.yml`).
- Só a pasta `app/` vai para o site. Testes, README e o restante ficam apenas no repositório.
- O site é público e não tem login. Ele não guarda nada em servidor: o XML é lido no navegador de quem usa.
- Para acompanhar uma publicação: aba **Actions** do repositório no GitHub.

## Regras de cálculo

**Custo líquido** = valor do item + frete + seguro + outras despesas + IPI + ICMS-ST − desconto − créditos.

| Item | Regra |
|---|---|
| Crédito de ICMS | ICMS próprio destacado nos CST 00, 20, 51, 90. Item com ST (CST 10, 30, 60, 70; CSOSN 201, 202, 203, 500) não gera crédito, mesmo com ICMS próprio destacado: o custo é o valor do produto mais o ICMS-ST. FCP só se marcado. |
| Fornecedor do Simples Nacional (CSOSN) | Só há crédito de ICMS quando vem destacado na nota: o sistema lê o campo próprio do XML (`vCredICMSSN`) e mostra as observações da nota; se o valor só estiver nas observações, o usuário informa em "Crédito ICMS Simples". Sem destaque, sem crédito. Com ST (CSOSN 201, 202, 203, 500), sem crédito. O ICMS na venda fica em branco para o usuário informar (a nota não traz a alíquota). |
| Crédito de PIS/COFINS | Só Lucro Real: 1,65% + 7,6% sobre a aquisição sem o ICMS destacado (Lei 14.592/2023), sem o ICMS-ST e sem o IPI (IN RFB 2.121/2022). O IPI continua no custo do produto. Marcado quando o fornecedor usou CST PIS 01, 02 ou 03. |
| PIS/COFINS na venda | Desmarcado quando: (1) o NCM tem alíquota zero pela Lei 10.925/2004, art. 1º, nos incisos definidos só pelo NCM (V, IX, XIV, XV, XIX, XX, XXI, XXII, XXIII, XXIV, XXV, XXVII e XXVIII), mesmo que o fornecedor tenha tributado; (2) o CST do fornecedor é 04 a 09 (monofásico, alíquota zero etc.); ou (3) sem CST, o NCM é de higiene/perfumaria/farmacêutico (Lei 10.147/2000). Nos incisos que dependem de algo além do NCM (XVI e XXVI, "Ex 01" da Tipi; XVIII, massas, por causa do prazo do § 3º; frango em 0210.99.00; miudezas em 0206.80.00) o sistema só avisa. Leite, queijos e soro de leite (XI a XIII) não são reconhecidos pelo NCM. Produto com alíquota zero pelo NCM também fica sem crédito de PIS/COFINS na compra, mesmo que o fornecedor tenha tributado (decisão do responsável técnico em 17/12/2026). Base sem o ICMS da venda (Tema 69 STF). |
| ICMS na venda | Compra interna: alíquota + FCP do fornecedor. Interestadual: em branco, o usuário informa. Item com ST: zero. |
| Bonificação (CFOP x.910) | Custo zero (preço igual ao do produto comprado) ou diluída no produto igual. O ICMS destacado na bonificação é crédito. |
| Empresa do Simples Nacional | Sem crédito de ICMS nem de PIS/COFINS na compra (LC 123/2006, art. 23): o custo é o valor pago, com IPI e ICMS-ST. Na venda, o imposto é o DAS = preço × alíquota efetiva, informada pelo contador (extrato do PGDAS-D). Sai do DAS a parcela do ICMS dos itens com ST e a do PIS + COFINS dos itens marcados como monofásicos (art. 18, § 4º-A, I e II), pelos percentuais de repartição informados em "Ajustes do contador". IRPJ e CSLL já estão no DAS (não há imposto sobre o lucro à parte). Não pede ICMS da venda. |
| Monofásico no Simples | Sugerido na importação quando o fornecedor usou CST PIS 04 ou 05, ou, sem CST, pelo NCM de monofásico (Lei 10.147/2000). Coluna "Monofásico (Simples)" na tabela do contador. Fabricante que vende monofásico costuma usar CST 02: marcar à mão. |
| IRPJ/CSLL | Lucro Real: % sobre o lucro (padrão 34%); no total, sobre o lucro somado. Presumido: presunção 8% IRPJ e 12% CSLL sobre a receita, com adicional opcional. |
| IBS/CBS | Em 2026 não entram (ano de teste, informativo). **O cálculo vale para vendas até 31/12/2026**: a partir de 01/01/2027 a CBS substitui o PIS e a COFINS (LC 214/2025) e o sistema ainda não foi atualizado. A tela mostra um aviso a partir dessa data. |

**Formas de aplicar a margem:**
- Markup sobre o custo: `preço = custo × (1 + m)`.
- Margem bruta sobre o preço: `preço = custo ÷ (1 − m)`.
- Markup divisor: `preço = custo ÷ (1 − ICMS − PIS/COFINS × (1 − ICMS) − IR presumido − m)`. Sobra a margem `m` antes do IRPJ/CSLL.

## Validação

Caso de referência: NF-e de compra de 16/12/2026, Lucro Real, conferida manualmente. O número da nota, o fornecedor e o cliente não aparecem no repositório nem no site; os valores são os mesmos.

| Conferência | Esperado | Resultado |
|---|---|---|
| Total dos produtos | R$ 2.248,11 | ok |
| Valor pago (duplicatas 2 × R$ 1.090,68) | R$ 2.181,36 | ok |
| Custo líquido total | R$ 1.927,14 | ok |
| Markup 25%: lucro líquido | R$ 192,10 (3 itens com prejuízo) | ok |
| Markup divisor 25%: óleo abacate | R$ 20,23, margem 25% antes do IR | ok |
| Bonificação diluída LV8PG7 | 149 un a R$ 2,72 | ok |

Além da nota de referência, os testes têm casos pequenos conferidos à mão (um item de R$ 100,00 com ICMS de 18%) para o que ela não exercita: Lucro Presumido, margem bruta sobre o preço, desconto/frete/IPI no custo, compra interestadual e avisos de margem impossível.

## Pendências fiscais para confirmar

Pontos encontrados na conferência de 17/12/2026.

1. **CST 10 e 70 (ST com ICMS próprio destacado) — resolvido em 17/12/2026.** Decisão do responsável técnico: não gera crédito; o custo é o valor do produto mais o ST. O cálculo tomava o crédito do ICMS próprio nesses dois CST e foi corrigido. Exemplo: item de R$ 100,00 + R$ 12,00 de ST, com R$ 18,00 de ICMS próprio, saía com custo de R$ 94,00 e agora sai com R$ 112,00. Os resultados da nota de validação não mudam (ela só tem CST 60 e 00).
2. **Fornecedor do Simples Nacional (CSOSN) — resolvido em 17/12/2026.** Decisão do responsável técnico: só usar o crédito de ICMS quando estiver destacado na nota (geralmente nas observações). O sistema agora lê o valor do campo próprio do XML, mostra as observações da nota e avisa quando elas citam crédito sem valor nos itens; o usuário informa em "Crédito ICMS Simples". O ICMS na venda desses itens deixou de ser sugerido como 0% e fica em branco para o usuário informar.

Ponto a confirmar: apliquei ao Simples a mesma regra do item 1 — com ST (CSOSN 201, 202, 203, 500) não há crédito, mesmo que a nota destaque um valor.

## Conferência com a legislação (17/12/2026)

As regras do cálculo foram relidas contra a legislação. Situação de cada ponto (os itens 1 e 3 foram apresentados ao responsável técnico em 17/12/2026, que ficou ciente; os itens 4 e 5 seguem para conferência):

1. **CBS em 2027.** PIS e COFINS deixam de existir em 01/01/2027 e entram a CBS e o IBS (LC 214/2025). Todo o tratamento de PIS/COFINS deste sistema (crédito na compra, débito na venda, monofásicos) vale só para vendas de 2026. Atualizar para a CBS exige definir alíquota, créditos e regimes diferenciados; nada foi presumido.
2. **IPI na base do crédito de PIS/COFINS — resolvido em 17/12/2026.** Decisão do responsável técnico: retirar. O cálculo incluía o IPI destacado na base do crédito (Lucro Real); agora o IPI fica só no custo do produto (IN RFB 2.121/2022, com a IN 2.152/2023). Exemplo: item de R$ 100,00 com R$ 10,00 de desconto, R$ 5,00 de frete, R$ 4,00 de IPI e R$ 17,10 de ICMS tinha crédito de R$ 7,57 e passa a ter R$ 7,21. A nota de validação não tem IPI, então seus resultados não mudam.
3. **Lucro Presumido acima de R$ 5 milhões por ano.** A LC 224/2025 acrescenta 10% aos percentuais de presunção de IRPJ e CSLL sobre a receita que passar desse limite (de 8% para 8,8% e de 12% para 13,2% no comércio). O sistema usa 8% e 12% por padrão; para empresa acima do limite, ajustar em "Ajustes do contador".
4. **Monofásicos pelo NCM.** Quando a nota não traz o CST de PIS/COFINS, o sistema usa uma lista de NCM (Lei 10.147/2000) mais ampla que a lei na posição 3401 (a lei cita só 3401.11.90 e 3401.20.10). Conferir item a item nesses casos.
5. **Bonificação.** O sistema não trata a bonificação recebida como receita tributável de PIS/COFINS (ponto controvertido).
6. **Crédito na compra de produto com alíquota zero pelo NCM — resolvido em 17/12/2026.** Decisão do responsável técnico: retirar. Quando o NCM tem alíquota zero (Lei 10.925/2004) mas o fornecedor tributou a nota (CST 01 a 03), o sistema tira o PIS/COFINS da venda e também o crédito da compra, com aviso para o contador. Exemplo: açúcar de R$ 154,00 com R$ 18,48 de ICMS, 20 unidades: o custo por unidade passa de R$ 6,15 (com crédito) para R$ 6,78 (sem crédito). Nos casos em que o sistema só avisa ("Ex 01" da Tipi, massas etc.), nada é alterado.
7. **Outras leis de alíquota zero.** Só a lista do art. 1º da Lei 10.925/2004 foi carregada (lida no texto do Planalto em 17/12/2026). Outras reduções a zero, como a do art. 28 da Lei 10.865/2004, não são reconhecidas pelo NCM: nesses casos vale o CST do fornecedor.

8. **Simples Nacional — incluído em 17/12/2026, a conferir.** O sistema não traz a tabela do Anexo I da LC 123/2006: a alíquota efetiva e os percentuais de repartição do ICMS e do PIS + COFINS são informados pelo contador. Motivo: a tabela não pôde ser conferida na fonte oficial (o site do Planalto e o da Receita não abriram no ambiente de desenvolvimento), e a regra é não presumir alíquota. Próximo passo: conferir o Anexo I no Planalto e, se aprovado, calcular a alíquota efetiva e a repartição a partir da RBT12.
9. **Alíquota zero (Lei 10.925/2004) no Simples.** O sistema mantém o PIS/COFINS no DAS para esses NCM e só avisa o contador; não presume que a alíquota zero permita segregar no Simples. Confirmar o entendimento.

## Limitações conhecidas

- Não considera ICMS antecipado nem diferencial de alíquotas pagos à parte na compra de outro estado.

- Desconto, frete, seguro, outras despesas e FCP-ST vêm do XML e entram no custo, mas não aparecem na tabela "Itens da nota" (não dá para conferir nem editar na tela).

- Simples Nacional: só comércio (revenda de mercadorias). Não cobre empresa que recolhe o ICMS fora do DAS (acima do sublimite), indústria (Anexo II) nem serviços. A alíquota efetiva não é calculada pela RBT12: o contador informa a do PGDAS-D do mês.
- Uma nota por vez; não há cadastro de empresas. O histórico existe, mas é local (só no navegador de quem salvou), sem login e sem cópia de segurança.
- A classificação de PIS/COFINS depende do CST do fornecedor; conferir item a item.
- Não inclui despesas operacionais.
- A conferência fiscal de cada caso continua sendo do responsável técnico.

## Segurança e LGPD

- Nenhum XML, planilha ou dado real de cliente entra no repositório (ver `.gitignore`).
- O repositório é **público** (decisão de 17/12/2026, para publicar pelo GitHub Pages no plano gratuito). Tudo o que for gravado nele, inclusive o histórico de commits, fica visível para qualquer pessoa. Por isso o exemplo embutido e o XML de teste não têm número de nota, fornecedor nem cliente.
- O XML importado no site é lido só no navegador de quem usa; nada é enviado para servidor.
- O histórico (opcional) grava dados da nota no navegador do usuário, inclusive o nome do fornecedor. Não sai do computador, mas fica visível para quem usar o mesmo navegador: limpar ao terminar em computador compartilhado.
- Sem senhas, tokens ou certificados no código.
