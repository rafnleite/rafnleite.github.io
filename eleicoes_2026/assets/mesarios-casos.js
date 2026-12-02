/* Consulta local à base de presenças confirmadas do relatório de mesários. */
(() => {
  "use strict";
  const id = (nome) => document.getElementById(nome);
  const elemento = (tipo, texto, classe) => {
    const no = document.createElement(tipo);
    if (texto !== undefined) no.textContent = texto;
    if (classe) no.className = classe;
    return no;
  };
  const menu = id("indice-mesarios");
  const botaoMenu = id("abrir-indice-mesarios");
  function abrirMenu(aberto) {
    menu.classList.toggle("open", aberto);
    botaoMenu.setAttribute("aria-expanded", String(aberto));
  }
  botaoMenu.addEventListener("click", () => abrirMenu(!menu.classList.contains("open")));
  document.addEventListener("click", (evento) => {
    if (!menu.contains(evento.target) && !botaoMenu.contains(evento.target)) abrirMenu(false);
  });
  document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape" && menu.classList.contains("open")) {
      abrirMenu(false);
      botaoMenu.focus();
    }
  });

  const porPagina = 25;
  const numerar = new Intl.NumberFormat("pt-BR");
  const comparar = new Intl.Collator("pt-BR").compare;
  const rotulo = (desfecho) => desfecho === "Mesmo local" ? "Mesmo local de votação" : desfecho;
  const normalizar = (texto) => String(texto).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const dataBR = (iso) => iso.slice(0, 10).split("-").reverse().join("/");
  const municipio = (secao) => secao.municipio + "/" + secao.uf;
  const zonaSecao = (s) => "Zona " + s.zona + " · Seção " + s.secao;
  let secoes = [];
  let casos = [];
  let filtrados = [];
  let pagina = 1;

  function intervalo(segundos) {
    const horas = Math.floor(segundos / 3600);
    const minutos = Math.floor(segundos % 3600 / 60);
    const resto = segundos % 60;
    if (horas) return horas + " h " + minutos + " min " + resto + " s";
    return minutos ? minutos + " min " + resto + " s" : resto + " s";
  }

  function agruparRegistros(caso) {
    const grupos = new Map();
    for (const registro of caso.registros) {
      const indice = registro[0];
      if (!grupos.has(indice)) grupos.set(indice, []);
      grupos.get(indice).push(registro);
    }
    return grupos;
  }

  function mostrarSecao(indice, registros, maisDeUmaData) {
    const s = secoes[indice];
    const bloco = elemento("div", undefined, "local-registros");
    bloco.append(elemento("strong", municipio(s) + " · " + zonaSecao(s)));
    if (s.local) bloco.append(elemento("span", s.local, "estabelecimento"));
    if (s.endereco) bloco.append(elemento("span", s.endereco, "estabelecimento"));
    const log = elemento("a", "Log do TSE");
    log.href = s.url;
    log.setAttribute("aria-label", "Log do TSE de " + municipio(s) + ", " + zonaSecao(s));
    bloco.append(log);
    const horarios = elemento("div", undefined, "secao-registros");
    registros.forEach(([, instante, linha, membro = "logd.dat"]) => {
      const hora = instante.slice(11);
      const data = dataBR(instante);
      const tempo = elemento("time", (maisDeUmaData ? data + " " : "") + hora);
      tempo.dateTime = instante.replace(" ", "T");
      const presenca = elemento("div", undefined, "log-presenca");
      presenca.append(tempo, " · linha " + linha);
      if (membro !== "logd.dat") presenca.append(" · " + membro);
      horarios.append(presenca);
    });
    bloco.append(horarios);
    return bloco;
  }

  function locais(caso) {
    const td = elemento("td");
    td.dataset.label = "Onde e quando apareceu";
    const grupos = [...agruparRegistros(caso)];
    const maisDeUmaData = caso.datas.length > 1;
    const restantes = elemento("details");
    if (grupos.length > 2) {
      const total = grupos.length - 2;
      restantes.append(elemento("summary", total === 1 ? "Ver mais 1 seção" : "Ver mais " + total + " seções"));
    }
    grupos.forEach(([indice, registros], i) => {
      (i < 2 ? td : restantes).append(mostrarSecao(indice, registros, maisDeUmaData));
    });
    if (grupos.length > 2) td.append(restantes);
    return td;
  }

  function menorIntervalo(caso) {
    const td = elemento("td");
    td.dataset.label = "Menor intervalo entre seções";
    td.append(elemento("strong", intervalo(caso.intervalo), "intervalo"));
    const par = elemento("div", undefined, "par-intervalo");
    const registros = caso.par.map((indice) => caso.registros[indice]);
    const duasCidades = municipio(secoes[registros[0][0]]) !== municipio(secoes[registros[1][0]]);
    for (const [indice, instante] of registros) {
      const s = secoes[indice];
      const onde = (duasCidades ? municipio(s) + " · " : "") + "Z" + s.zona + " S" + s.secao;
      const quando = (caso.datas.length > 1 ? dataBR(instante) + " " : "") + instante.slice(11);
      par.append(elemento("span", onde + " · " + quando));
    }
    td.append(par);
    return td;
  }

  function fontesDaExplicacao(mesas) {
    const detalhes = elemento("details");
    detalhes.append(elemento("summary", "Conferir os títulos nos logs"));
    for (const mesa of mesas) {
      const bloco = elemento("div", undefined, "mesa-comparada");
      bloco.append(elemento("strong", municipio(mesa) + " · " + zonaSecao(mesa) + " · " + mesa.turno + "º turno"));
      const log = elemento("a", "Log do TSE");
      log.href = mesa.url;
      log.setAttribute("aria-label", "Log do TSE de " + municipio(mesa) + ", " + zonaSecao(mesa) + ", " + mesa.turno + "º turno");
      bloco.append(log);
      for (const r of mesa.registros) {
        const registro = elemento("div", undefined, "registro-comparado");
        registro.append(elemento("span", r.titulo, "numero-titulo"), " · " + r.etapa);
        const origem = r.membro === "logd.dat" ? "" : r.membro + " · ";
        registro.append(elemento("span", r.dataHora + " · " + origem + "linha " + r.linha + " · urna " + r.urna, "estabelecimento"));
        bloco.append(registro);
      }
      detalhes.append(bloco);
    }
    return detalhes;
  }

  function linha(caso) {
    const tr = elemento("tr");
    const identificacao = elemento("th");
    identificacao.scope = "row";
    identificacao.append(elemento("span", caso.titulo, "numero-titulo"));
    identificacao.append(elemento("span", caso.turno + "º turno · " + caso.datas.map(dataBR).join(" e "), "data-caso"));
    const conclusao = elemento("td");
    conclusao.dataset.label = "Desfecho";
    const nome = elemento("strong", rotulo(caso.desfecho), "desfecho");
    if (caso.explicacao) nome.dataset.grupo = "digitacao";
    if (caso.grupo) nome.dataset.grupo = "aberto";
    conclusao.append(nome);
    if (caso.grupo) conclusao.append(elemento("span", caso.grupo, "detalhe-desfecho"));
    if (caso.explicacao) conclusao.append(elemento("span", caso.explicacao, "detalhe-desfecho"));
    if (caso.fontesExplicacao?.length) conclusao.append(fontesDaExplicacao(caso.fontesExplicacao));
    tr.append(identificacao, locais(caso), menorIntervalo(caso), conclusao);
    return tr;
  }

  function exibir() {
    const total = filtrados.length;
    const paginas = Math.ceil(total / porPagina);
    pagina = Math.min(Math.max(1, pagina), paginas || 1);
    const inicio = (pagina - 1) * porPagina;
    const fim = Math.min(inicio + porPagina, total);
    id("linhas-casos").replaceChildren(...filtrados.slice(inicio, fim).map(linha));
    id("resultados-casos").hidden = !total;
    id("paginacao").hidden = id("seletor-pagina").hidden = paginas <= 1;
    id("anterior").disabled = pagina === 1;
    id("proxima").disabled = pagina >= paginas;
    if (id("pagina").length !== paginas) {
      const opcoes = Array.from({length: paginas}, (_, i) => new Option(i + 1, String(i + 1)));
      id("pagina").replaceChildren(...opcoes);
    }
    id("pagina").value = String(pagina);
    id("paginas-total").textContent = "de " + paginas;
    id("pagina-rodape").textContent = "Página " + pagina + " de " + paginas;
    let contagem = total === 1 ? "1 caso" : numerar.format(total) + " casos";
    if (total !== casos.length) contagem += " de " + numerar.format(casos.length);
    if (total > porPagina) contagem += " · Exibindo " + numerar.format(inicio + 1) + " a " + numerar.format(fim);
    id("estado-casos").textContent = total ? contagem : "Nenhum caso encontrado. Confira o título ou altere os filtros.";
  }

  function salvarConsulta() {
    const url = new URL(location.href);
    for (const campo of ["busca", "turno", "desfecho", "ordem", "pagina"]) {
      const valor = id(campo).value;
      if (!valor || (campo === "ordem" && valor === "local") || (campo === "pagina" && pagina === 1)) {
        url.searchParams.delete(campo);
      } else {
        url.searchParams.set(campo, valor);
      }
    }
    history.replaceState(null, "", url);
  }

  function filtrar() {
    const busca = id("busca").value.trim();
    const digitos = busca.replace(/\D/g, "");
    // Permite colar um título com os separadores usados em documentos.
    const termos = digitos.length === 12 && /^[\d\s./-]+$/.test(busca)
      ? [digitos] : normalizar(busca).split(/\s+/).filter(Boolean);
    const turno = Number(id("turno").value);
    const desfecho = id("desfecho").value;
    filtrados = casos.filter((c) => (!turno || turno === c.turno) &&
      (!desfecho || c.desfecho === desfecho) && termos.every((t) => c.busca.includes(t)));
    const ordem = id("ordem").value;
    filtrados.sort((a, b) => {
      if (ordem === "menor" || ordem === "maior") {
        const diff = a.intervalo - b.intervalo;
        if (diff) return ordem === "menor" ? diff : -diff;
      }
      if (ordem === "titulo") return comparar(a.titulo, b.titulo) || a.turno - b.turno;
      return a.turno - b.turno || comparar(a.municipio, b.municipio) || comparar(a.titulo, b.titulo);
    });
    exibir();
    salvarConsulta();
  }

  function preparar(dados) {
    secoes = dados.secoes;
    const buscaSecoes = secoes.map((s) => normalizar([municipio(s), s.local, s.endereco,
      "zona " + s.zona, "seção " + s.secao, "z" + s.zona, "s" + s.secao].join(" ")));
    casos = dados.casos.map((c) => {
      const indices = [...new Set(c.registros.map((r) => r[0]))];
      const cidades = indices.map((i) => municipio(secoes[i])).sort(comparar);
      const extras = [c.titulo, c.explicacao || "", c.grupo || ""].join(" ");
      return {...c, municipio: cidades[0], datas: [...new Set(c.registros.map((r) => r[1].slice(0, 10)))],
        busca: normalizar(extras) + " " + indices.map((i) => buscaSecoes[i]).join(" ")};
    });
    const opcoes = [...new Set(casos.map((c) => c.desfecho))].sort(comparar);
    id("desfecho").append(...opcoes.map((d) => new Option(rotulo(d), d)));
    const consulta = new URLSearchParams(location.search);
    id("busca").value = consulta.get("busca") || "";
    for (const campo of ["turno", "desfecho", "ordem"]) {
      const valor = consulta.get(campo);
      if ([...id(campo).options].some((opcao) => opcao.value === valor)) id(campo).value = valor;
    }
    pagina = Number.parseInt(consulta.get("pagina"), 10) || 1;
    id("filtros-casos").hidden = false;
    filtrar();
  }

  id("filtros-casos").addEventListener("submit", (evento) => evento.preventDefault());
  function novaConsulta() { pagina = 1; filtrar(); }
  id("busca").addEventListener("input", novaConsulta);
  for (const campo of ["turno", "desfecho", "ordem"]) id(campo).addEventListener("change", novaConsulta);
  function mudarPagina(numero, voltarAoTopo) {
    pagina = numero;
    exibir();
    salvarConsulta();
    if (voltarAoTopo) {
      id("inicio-tabela").focus({preventScroll: true});
      id("inicio-tabela").scrollIntoView({block: "start"});
    }
  }
  id("anterior").addEventListener("click", () => mudarPagina(pagina - 1, true));
  id("proxima").addEventListener("click", () => mudarPagina(pagina + 1, true));
  id("pagina").addEventListener("change", () => mudarPagina(Number(id("pagina").value), false));

  function registroCSV([indice, instante, linha, membro = "logd.dat"]) {
    const s = secoes[indice];
    const local = [s.local, s.endereco].filter(Boolean).join(", ");
    return [instante, municipio(s), zonaSecao(s), local, membro + " L" + linha, s.url].join(" · ");
  }

  function baixarTabelaCompleta() {
    const linhas = [["Turno", "Título", "Registros de presença (horários locais)", "Menor intervalo (segundos)",
      "Primeiro registro do par mínimo", "Segundo registro do par mínimo", "Desfecho", "Grupo geográfico",
      "Explicação da digitação", "Registros usados na comparação dos títulos"]];
    for (const c of casos) {
      const registros = c.registros.map(registroCSV);
      const comparados = (c.fontesExplicacao || []).flatMap((mesa) =>
        mesa.registros.map((r) => [r.titulo, r.dataHora, r.etapa, mesa.turno + "º turno", municipio(mesa),
          zonaSecao(mesa), "urna " + r.urna, r.membro + " linha " + r.linha, mesa.url].join(" · ")));
      linhas.push([c.turno, c.titulo, registros.join("\r\n"), c.intervalo, registros[c.par[0]],
        registros[c.par[1]], rotulo(c.desfecho), c.grupo || "", c.explicacao || "", comparados.join("\r\n")]);
    }
    // Campos entre aspas preservam quebras de linha, separadores e aspas nos nomes dos locais.
    const csv = linhas.map((linha) => linha.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv, "\r\n"], {type: "text/csv;charset=utf-8"}));
    const link = elemento("a");
    link.href = url;
    link.download = "mesarios-todos-os-casos.csv";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  id("baixar-csv").addEventListener("click", baixarTabelaCompleta);

  async function carregar() {
    id("repetir-carga").hidden = true;
    id("estado-casos").textContent = "Carregando os casos…";
    try {
      const resposta = await fetch("dados/todos_os_casos.json");
      if (!resposta.ok) throw new Error(String(resposta.status));
      preparar(await resposta.json());
    } catch (erro) {
      console.error("Consulta dos casos de mesários", erro);
      id("estado-casos").textContent = "Não foi possível carregar os casos.";
      id("repetir-carga").hidden = false;
    }
  }
  id("repetir-carga").addEventListener("click", carregar);
  carregar();
})();
