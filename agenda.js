// Agenda completa em imagem: 1600px de largura, legibilidade primeiro, quantas partes forem necessárias
const esporte = new URLSearchParams(location.search).get('esporte');
const TOPO = 190, BASE = 114, MAXIMA = 2400;   // acima de 2400px o texto fica pequeno no celular
const ALT_GRUPO = 72, ALT_JOGO = 122;          // já incluem o espaçamento

const altura = itens => itens.reduce((t, i) => t + (i.jogo ? ALT_JOGO : ALT_GRUPO), 0);

// Bloco único por campeonato, ordenado pelo primeiro jogo; dentro, por horário
function montarItens(jogos) {
  const grupos = new Map();
  [...jogos].sort((a, b) => inicio(a) - inicio(b) || String(a.campeonato).localeCompare(String(b.campeonato), 'pt-BR')).forEach(j => {
    const chave = String(j.campeonato || '');
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(j);
  });
  return [...grupos.values()]
    .sort((a, b) => inicio(a[0]) - inicio(b[0]) || String(a[0].campeonato).localeCompare(String(b[0].campeonato), 'pt-BR'))
    .flatMap(lista => {
      const rodadas = [...new Set(lista.map(j => j.rodada).filter(Boolean))];
      const titulo = rodadas.length === 1 ? [lista[0].campeonato, rodadas[0]].filter(Boolean).join(' • ') : String(lista[0].campeonato || '');
      return [
        { esporte: lista[0].esporte, bandeiraCampeonato: lista[0].bandeiraCampeonato, titulo },
        ...lista.map(jogo => ({ jogo }))
      ];
    });
}

// Divide em quantas partes forem necessárias, preferindo cortar entre blocos
function dividir(itens) {
  const limite = MAXIMA - TOPO - BASE;
  if (altura(itens) <= limite) return [itens];
  // Agrupa cabeçalho + jogos para não deixar cabeçalho órfão
  const blocos = [];
  itens.forEach(item => {
    if (!item.jogo) blocos.push([item]);
    else if (blocos.length) blocos[blocos.length - 1].push(item);
    else blocos.push([item]);
  });
  const partes = [];
  let atual = [];
  const fechar = () => { if (atual.length) { partes.push(atual); atual = []; } };
  blocos.forEach(bloco => {
    if (altura(bloco) <= limite) {
      if (altura(atual) + altura(bloco) > limite) fechar();
      atual.push(...bloco);
    } else {
      // Bloco sozinho maior que uma parte: corta dentro, com continuação
      fechar();
      let resto = bloco;
      let primeira = true;
      while (altura(resto) > limite) {
        const cabecalho = resto[0] && !resto[0].jogo ? resto[0] : null;
        let corte = 1, acc = cabecalho ? ALT_GRUPO : 0;
        while (corte < resto.length && acc + ALT_JOGO <= limite) { acc += ALT_JOGO; corte++; }
        if (corte <= 1) corte = Math.min(2, resto.length);
        partes.push(resto.slice(0, corte));
        const sobra = resto.slice(corte);
        resto = cabecalho ? [{ ...cabecalho, titulo: cabecalho.titulo.replace(/ \(continuação\)$/, '') + ' (continuação)' }, ...sobra] : sobra;
        primeira = false;
      }
      atual = resto;
    }
  });
  fechar();
  return partes.length ? partes : [itens];
}

function desenhar(itens, imagens, emojis, numero, total) {
  const tela = document.createElement('canvas');
  tela.width = 1600;
  tela.height = TOPO + BASE + (altura(itens) || 300);
  ctx = tela.getContext('2d');
  caixa(0, 0, 1600, tela.height, '#0d1117', 0);
  escrever('ONDE VAI PASSAR', 40, 62, '#ff6b35', 52);
  const dias = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const diaSemana = dias[new Date(data + 'T12:00:00').getDay()];
  const titulo = ['Agenda completa', esporte, `${data.slice(8)}/${data.slice(5, 7)} (${diaSemana})`].filter(Boolean).join(' • ');
  ajustar(titulo + (total > 1 ? ` (${numero}/${total})` : ''), 40, 132, 1520, 54, 34);
  if (!itens.length) escrever('Nenhum jogo cadastrado para esta seleção.', 800, TOPO + 150, '#94a3b8', 54, 'center');
  let y = TOPO;
  itens.forEach(item => {
    if (item.jogo) {
      linha(item.jogo, imagens.get(item.jogo), y, ALT_JOGO - 10, emojis);
      y += ALT_JOGO;
    } else {
      // Bandeira e bola: imagem do emoji; se não carregar, o próprio emoji em texto
      let x = 40;
      emojisDoGrupo(item).forEach(e => {
        const img = emojis.get(e);
        if (img) ctx.drawImage(img, x, y + 16, 44, 44);
        else {
          ctx.font = "40px 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif";
          ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.fillText(e, x, y + 38, 52);
        }
        x += 58;
      });
      ajustar(item.titulo, x, y + 38, 1560 - x, 40, 28, '#ff6b35');
      y += ALT_GRUPO;
    }
  });
  rodape(tela.height - 94);
  document.getElementById('imagens').append(tela);
  criarBotao(tela, numero, total);
  return tela;
}

async function gerar() {
  const snap = await db.ref('jogos').once('value');
  const jogos = Object.values(snap.val() || {}).filter(j => j && j.data === data && j.horario &&
    (!esporte || normalizar(j.esporte) === normalizar(esporte)));
  const imagens = new Map(await Promise.all(jogos.map(async j =>
    [j, await Promise.all([carregar(j.logoMandante), carregar(j.logoVisitante)])])));
  const bandeirasJogadores = jogos.flatMap(j => [separarBandeira(j.mandante).bandeira, separarBandeira(j.visitante).bandeira]).filter(Boolean);
  const emojis = new Map(await Promise.all([...new Set([...jogos.flatMap(emojisDoGrupo), ...bandeirasJogadores])]
    .map(async e => [e, await carregar(urlEmoji(e))])));
  const partes = dividir(montarItens(jogos));
  const telas = partes.map((p, i) => desenhar(p, imagens, emojis, i + 1, partes.length));

  const falhas = [...new Set(jogos.flatMap(j => [j.logoMandante && !imagens.get(j)[0] && j.mandante,
    j.logoVisitante && !imagens.get(j)[1] && j.visitante]).filter(Boolean))];
  const avisos = [falhas.length ? 'Escudos trocados por iniciais: ' + falhas.join(', ') : 'Imagem pronta.'];
  if (telas.some(t => t.height > MAXIMA)) avisos.push('Muitos jogos: a imagem ficou alta e o texto pode ficar pequeno. Considere gerar por esporte.');
  aviso.textContent = avisos.join(' ');

}

// Um botão por imagem: o navegador costuma bloquear o segundo download do mesmo clique
function criarBotao(tela, numero, total) {
  const b = document.createElement('button');
  b.textContent = total > 1 ? `Baixar parte ${numero}` : 'Baixar imagem';
  b.style.margin = '8px 0 24px';
  b.onclick = () => tela.toBlob(blob => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const sufixo = esporte ? '-' + normalizar(esporte).replace(/\s+/g, '-') : '';
    a.download = `agenda-${data}${sufixo}${total > 1 ? '-' + numero : ''}.png`;
    a.click();
  });
  const bloco = document.createElement('div');
  bloco.append(b);
  document.getElementById('imagens').append(bloco);
}
gerar().catch(() => aviso.textContent = 'Não foi possível gerar a agenda. Verifique a conexão e recarregue.');
