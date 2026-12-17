/* Chagas Contábil — histórico de notas calculadas.
   Fica guardado só no navegador de quem usa (localStorage); nada é enviado para fora.
   Usado pela página (index.html) e pelos testes (tests/historico.test.js). */
(function (root) {
  const CHAVE = 'chagas-preco-hist';
  const LIMITE = 50; // guarda as 50 notas mais recentes

  // Lê a lista gravada. Se o navegador bloquear ou o conteúdo estiver corrompido, devolve lista vazia.
  function ler(storage) {
    try {
      const l = JSON.parse(storage.getItem(CHAVE) || '[]');
      return Array.isArray(l) ? l.filter(e => e && e.id && Array.isArray(e.itens)) : [];
    } catch (e) { return []; }
  }

  // Grava a lista. Devolve false se o navegador não deixar (armazenamento cheio ou bloqueado).
  function gravar(storage, lista) {
    try { storage.setItem(CHAVE, JSON.stringify(lista)); return true; } catch (e) { return false; }
  }

  // Monta uma entrada: dados da nota, itens, parâmetros usados e o resumo do resultado.
  function entrada(id, quando, info, itens, cfg, tot) {
    return { id, salvoEm: quando, info: info || {}, itens, cfg,
      resumo: { itens: itens.length, receita: tot.receita, custo: tot.custo, ll: tot.ll, prejuizo: tot.prejuizo, pendentes: tot.pendentes } };
  }

  // Inclui a entrada (ou atualiza, se o id já existe), com as mais recentes primeiro.
  function salvar(lista, e, limite) {
    return [e].concat(lista.filter(x => x.id !== e.id)).slice(0, limite || LIMITE);
  }

  const excluir = (lista, id) => lista.filter(x => x.id !== id);

  const api = { CHAVE, LIMITE, ler, gravar, entrada, salvar, excluir };
  if (typeof module !== 'undefined') module.exports = api; else root.Hist = api;
})(this);
