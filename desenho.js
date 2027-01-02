// Desenho compartilhado pelo cartão e pela agenda em imagem
let ctx; // cada página escolhe o canvas em que desenha
const aviso = document.getElementById('aviso'), botao = document.getElementById('baixar');
const param = new URLSearchParams(location.search).get('data');
const data = /^\d{4}-\d{2}-\d{2}$/.test(param) && !isNaN(Date.parse(param)) ? param : amanhaStr();

const fonte = (tam, peso = 700) => ctx.font = `${peso} ${tam}px 'Segoe UI', system-ui, sans-serif`;
function escrever(txt, x, y, cor, tam, alinhar = 'left') {
  fonte(tam); ctx.fillStyle = cor; ctx.textAlign = alinhar; ctx.textBaseline = 'middle';
  ctx.fillText(txt, x, y);
}
function caixa(x, y, l, a, cor, raio = 16) {
  ctx.fillStyle = cor; ctx.beginPath(); ctx.roundRect(x, y, l, a, raio); ctx.fill();
}
// Reduz a fonte até caber; se ainda não couber, corta com reticências
function ajustar(txt, x, y, largura, max, min, cor = '#fff', alinhar = 'left') {
  let tam = max, t = String(txt || '');
  for (fonte(tam); tam > min && ctx.measureText(t).width > largura; fonte(--tam));
  if (ctx.measureText(t).width > largura) {
    while (t && ctx.measureText(t + '…').width > largura) t = t.slice(0, -1);
    t = t.trim() + '…';
  }
  escrever(t, x, y, cor, tam, alinhar);
}

// Sempre com crossOrigin: imagem sem permissão falha, em vez de "contaminar" o canvas e travar o download
function tentar(url) {
  return new Promise(ok => {
    const img = new Image();
    const fim = r => { clearTimeout(prazo); ok(r); };
    const prazo = setTimeout(() => fim(null), 6000);
    img.crossOrigin = 'anonymous';
    img.onload = () => fim(img);
    img.onerror = () => fim(null);
    img.src = url;
  });
}
// Tenta a origem; se falhar, usa o proxy público wsrv.nl, que entrega o escudo com permissão (CORS)
const escudos = new Map(); // cada endereço é carregado uma vez só
function carregar(url) {
  if (!url) return Promise.resolve(null);
  if (!escudos.has(url)) {
    escudos.set(url, tentar(url).then(img => img || (/^https?:\/\//i.test(url)
      ? tentar(`https://wsrv.nl/?url=${encodeURIComponent(url)}&w=160&h=160&fit=inside&output=png`)
      : null)));
  }
  return escudos.get(url);
}
function escudo(img, nome, x, y) {
  const L = 76;
  if (img) {
    const w = img.width || L, h = img.height || L, e = Math.min(L / w, L / h);
    ctx.shadowColor = 'rgba(255,255,255,.6)'; ctx.shadowBlur = 3;
    ctx.drawImage(img, x + (L - w * e) / 2, y - h * e / 2, w * e, h * e);
    ctx.shadowBlur = 0;
  } else {
    caixa(x, y - L / 2, L, L, '#334155', L / 2);
    const iniciais = String(nome || '?').split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase();
    escrever(iniciais, x + L / 2, y, '#fff', 30, 'center');
  }
}

// Esporte individual/duplas: nome já vem com bandeira; só bandeira + nome, sem círculo
const ESPORTES_INDIVIDUAIS = /^(tenis)$/;
function separarBandeira(nome) {
  const m = String(nome || '').trim().match(/^(\p{Regional_Indicator}\p{Regional_Indicator}|\p{Extended_Pictographic}\uFE0F?)\s+(.+)$/u);
  return m ? { bandeira: m[1], nome: m[2] } : { bandeira: '', nome: String(nome || '') };
}
function lado(j, img, nomeCompleto, xEscudo, xNome, larguraNome, meio, imgsEmoji) {
  const individual = ESPORTES_INDIVIDUAIS.test(normalizar(j.esporte)) || normalizar(j.esporte) === 'tenis';
  const { bandeira, nome } = separarBandeira(nomeCompleto);
  if (individual || bandeira) {
    let x = xEscudo;
    if (bandeira) {
      const imgB = imgsEmoji && imgsEmoji.get(bandeira);
      if (imgB) ctx.drawImage(imgB, x, meio - 22, 44, 44);
      else { ctx.font = "40px 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif"; ctx.fillStyle='#fff'; ctx.textAlign='left'; ctx.textBaseline='middle'; ctx.fillText(bandeira, x, meio, 52); }
      x += 58;
    }
    ajustar(nome, x, meio, larguraNome + (xNome - x), 46, 30);
  } else {
    escudo(img, nomeCompleto, xEscudo, meio);
    ajustar(nomeCompleto, xNome, meio, larguraNome, 46, 30);
  }
}

function linha(j, imgs, y, alt, imgsEmoji) {
  const meio = y + alt / 2;
  const madrugada = j.horario < '06:00';
  caixa(40, y, 1520, alt, '#1c2230');
  caixa(40, y, 8, alt, '#e85d04', 4);
  escrever(j.horario, 140, meio - (madrugada ? 15 : 0), '#fff', 50, 'center');
  if (madrugada) {
    caixa(72, meio + 17, 136, 30, '#312e81', 8);
    escrever('madrugada', 140, meio + 32, '#c7d2fe', 22, 'center');
  }
  lado(j, imgs[0], j.mandante, 235, 327, 390, meio, imgsEmoji);
  escrever('x', 746, meio, '#94a3b8', 36, 'center');
  lado(j, imgs[1], j.visitante, 776, 868, 374, meio, imgsEmoji);
  // Canal principal: primeiro cadastrado, já em ordem de acessibilidade
  const canais = listaCanais(j);
  const canal = canais[0] || 'Sem transmissão oficial confirmada no Brasil';
  const chave = Object.keys(MARCAS).find(k => normalizar(canal) === k || normalizar(canal).startsWith(k + ' '));
  const [cor, texto = '#fff'] = MARCAS[chave] || ['#374151'];
  caixa(1260, meio - 33, 276, 66, cor, 12);
  ajustar(canal, 1398, meio, 252, 36, 24, texto, 'center');
}

function rodape(y) {
  caixa(0, y, 1600, 94, '#e85d04', 0);
  escrever('Agenda completa: devautos.github.io/onde-vai-passar', 800, y + 48, '#fff', 46, 'center');
}
