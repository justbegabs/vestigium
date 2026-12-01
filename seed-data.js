/* Casos iniciais — gravados em data/cases.json na primeira execução */
const t = (name, text) => ({
  id: Math.random().toString(36).slice(2, 10),
  name,
  type: 'text/plain',
  size: text.length,
  data: 'data:text/plain;charset=utf-8,' + encodeURIComponent(text)
});

module.exports = [
  {
    id: 'seed1',
    title: 'O Último Álibi',
    price: 0,
    free: true,
    category: 'Homicídio',
    status: 'unsolved',
    solution: 'Testemunha',
    solutionNote: 'A testemunha "confirmou" uma versão que não poderia ter presenciado — ela estava na cena, não do lado de fora. Ela é a cúmplice.',
    description: 'Fragmentos de uma história inconclusiva.\n\nO suspeito apresentou três versões diferentes do mesmo álibi em depoimentos separados por apenas 40 minutos. A única testemunha confirma uma das versões — mas não deveria poder ter visto nada.\n\nReconstrua a linha do tempo e encontre a contradição.',
    createdAt: Date.now() - 86400000 * 6,
    attachments: [
      t('depoimento_1.txt', 'DEPOIMENTO #1 — "Eu estava no teatro das 20h às 23h. Vi a peça inteira. Tenho o ingresso comigo."'),
      t('depoimento_2.txt', 'DEPOIMENTO #2 — "Cheguei ao teatro às 20h30. Perdi o começo da peça porque o trânsito estava parado."')
    ]
  },
  {
    id: 'seed2',
    title: 'Quarto 07',
    price: 9.90,
    free: false,
    category: 'Quarto trancado',
    status: 'progress',
    solution: 'Camareira',
    solutionNote: 'A camareira tinha a cópia da chave mestra e entrou antes do check-in. "Sr. Ninguém" já estava morto quando a porta foi trancada por dentro.',
    description: 'Um ambiente. Diversas inconsistências.\n\nO corpo foi encontrado no quarto 07 do hotel decaído. Porta trancada por dentro, janelas lacradas. Ainda assim, alguém saiu — ou nunca entrou.\n\nAnalise a planta e os registros para resolver.',
    createdAt: Date.now() - 86400000 * 4,
    attachments: [
      t('registro_hotel.txt', 'REGISTRO DO HOTEL — Quarto 07 ocupado por "Sr. Ninguém" (documento falso). Pagamento em dinheiro. Último serviço de quarto: 19h40.')
    ]
  },
  {
    id: 'seed3',
    title: 'Vozes no Arquivo',
    price: 0,
    free: true,
    category: 'Evidência sonora',
    status: 'solved',
    solution: 'O sócio',
    solutionNote: 'O sócio da vítima era quem "sabia demais" sobre o depósito. O áudio 03 gravou a própria confissão.',
    description: 'Mensagens que revelam mais do que parecem.\n\nTrês gravações recuperadas de um celular danificado. A voz da vítima fala de "encontros" e de alguém que "sabia demais".\n\nCaso resolvido — confira a resolução nos anexos.',
    createdAt: Date.now() - 86400000 * 2,
    attachments: [
      t('transcricao.txt', 'TRANSCRIÇÃO — Áudio 03\n\n"...ele descobriu o que eu fazia no depósito. Se ele abrir a boca, eu perco tudo. Amanhã eu resolvo isso."')
    ]
  },
  {
    id: 'seed4',
    title: 'Sem Testemunhas',
    price: 14.90,
    free: false,
    category: 'Homicídio',
    status: 'unsolved',
    solution: 'Moradora do 302',
    solutionNote: 'A moradora do 302 descreveu o cheiro de perfume na cena — algo que só quem entrou no apartamento saberia.',
    description: 'Quatro relatos. Uma verdade.\n\nQuatro moradores do prédio alegam não ter visto nada — mas cada um descreve um detalhe impossível de conhecer sem ter estado na cena.\n\nCruze os depoimentos e descubra quem mente.',
    createdAt: Date.now() - 86400000,
    attachments: []
  }
];
