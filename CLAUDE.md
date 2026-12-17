# CLAUDE.md — Precificação a partir da NF-e (Chagas Contábil)

Regras deste repositório. As regras gerais do escritório (Z:\CLAUDE.md) continuam valendo.

## Regras
- Português do Brasil em código, telas, mensagens e documentação. Valores em R$ 1.234,56, datas em DD/MM/AAAA.
- `app/calc.js` (ou o módulo de cálculo que o substituir) é a fonte das regras fiscais. Toda mudança nele precisa de teste em `tests/` e não pode quebrar os casos já validados (NF-e de validação, `tests/nfe-exemplo.xml`).
- Não invente alíquota, CST, base de cálculo ou dispositivo legal. Na dúvida, deixe o campo para o usuário preencher e registre a pendência no README.
- Nunca grave XML, planilha ou dado real de cliente no repositório. Dados de teste são anonimizados.
- Sem senhas, tokens, chaves ou certificados no código; use variáveis de ambiente e `.env` fora do git.
- Passos pequenos e reversíveis: um commit por mudança, com mensagem em português.
- Rode `npm test` antes de cada commit e mostre o resultado.
- Telas seguem a identidade visual da Chagas Contábil: azul-marinho #052460, azul royal #08267B, verde #8AE57C, azul-céu #71C7D8, verde-menta #CAF1CE, petróleo #48778B, branco; fonte Montserrat. Verde e azul-céu nunca como texto em fundo claro. Vermelho só para alerta (prejuízo).
- Documente no README o que mudou, como usar e as limitações, em linguagem simples para a equipe.
