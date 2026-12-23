// ==========================================
// RIOT EYES! — painel admin
// Exige login (conta do hub com permissão no site riot_eyes).
// A proteção de verdade está no banco (RLS): sem login, nada é lido nem gravado.
// ==========================================
(function () {
    'use strict';

    const { url, key, schema } = window.RIOT_CONFIG;
    const db = window.supabase.createClient(url, key, { db: { schema } });
    const $ = (id) => document.getElementById(id);

    const MESES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

    let shows = [];
    let pedidos = [];
    let editandoId = null;

    // ---------- utilidades ----------
    function el(tag, props, filhos) {
        const e = document.createElement(tag);
        Object.assign(e, props || {});
        (filhos || []).forEach((f) => e.append(f));
        return e;
    }

    function toast(texto, tipo) {
        const t = el('div', { className: 'toast' + (tipo === 'erro' ? ' toast--erro' : ''), textContent: texto });
        $('toasts').append(t);
        setTimeout(() => t.classList.add('toast--sai'), 3200);
        setTimeout(() => t.remove(), 3800);
    }

    function msgLogin(texto, tipo) {
        const p = $('loginMsg');
        p.textContent = texto || '';
        p.className = 'adm-msg' + (tipo ? ' is-' + tipo : '');
    }

    function hojeISO() {
        return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bahia' });
    }

    function diasAte(iso) {
        const a = new Date(hojeISO() + 'T00:00:00');
        const b = new Date(iso + 'T00:00:00');
        return Math.round((b - a) / 86400000);
    }

    function textoDias(n) {
        if (n < 0) return 'Já passou';
        if (n === 0) return 'É hoje!';
        if (n === 1) return 'Amanhã';
        return 'Em ' + n + ' dias';
    }

    function diaDaSemana(iso) {
        return new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long' });
    }

    function haQuanto(iso) {
        const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
        if (s < 90) return 'agora há pouco';
        if (s < 3600) return 'há ' + Math.round(s / 60) + ' min';
        if (s < 86400) return 'há ' + Math.round(s / 3600) + ' h';
        return 'há ' + Math.round(s / 86400) + ' dias';
    }

    // ---------- LOGIN ----------
    function mostrarLogin() {
        $('painel').hidden = true;
        $('loginBox').hidden = false;
        $('sair').hidden = true;
        $('usuario').hidden = true;
    }

    async function temPermissao() {
        const { data, error } = await db.schema('hub').rpc('has_role', {
            p_site: 'riot_eyes',
            p_roles: ['owner', 'admin']
        });
        return !error && data === true;
    }

    async function abrirPainel(session) {
        if (!(await temPermissao())) {
            await db.auth.signOut();
            mostrarLogin();
            msgLogin('Esta conta não tem permissão neste painel.', 'erro');
            return;
        }
        const email = (session && session.user && session.user.email) || '';
        $('usuario').textContent = email.endsWith('@riot-eyes.local') ? email.split('@')[0] : email;
        $('usuario').hidden = false;
        $('loginBox').hidden = true;
        $('painel').hidden = false;
        $('sair').hidden = false;
        await Promise.all([carregarShows(), carregarMusicas()]);
    }

    $('loginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        msgLogin('Entrando...', 'info');
        // Usuário simples (ex.: adminriot) vira e-mail interno; e-mail completo continua valendo.
        let usuario = $('loginEmail').value.trim();
        if (!usuario.includes('@')) usuario = usuario.toLowerCase() + '@riot-eyes.local';
        const { data, error } = await db.auth.signInWithPassword({ email: usuario, password: $('loginSenha').value });
        if (error) { msgLogin('Usuário ou senha incorretos.', 'erro'); return; }
        $('loginSenha').value = '';
        msgLogin('');
        abrirPainel(data.session);
    });

    $('sair').addEventListener('click', async () => {
        await db.auth.signOut();
        mostrarLogin();
    });

    // ---------- RESUMO ----------
    function atualizarResumo() {
        const hoje = hojeISO();
        const futuros = shows.filter((s) => !s.data_evento || s.data_evento >= hoje);
        const proximo = futuros.find((s) => s.data_evento);

        if (proximo) {
            $('statProximo').textContent = proximo.titulo;
            $('statProximoSub').textContent = `${diaDaSemana(proximo.data_evento)}, ${proximo.dia}/${proximo.mes}` +
                (proximo.horario ? ' às ' + proximo.horario : '') + ' · ' + textoDias(diasAte(proximo.data_evento));
        } else {
            $('statProximo').textContent = 'Nenhum show marcado';
            $('statProximoSub').textContent = 'Cadastre o próximo ao lado';
        }
        $('statShows').textContent = String(futuros.length);

        const distintas = new Set(pedidos.map((p) => p.nome_musica.trim().toUpperCase())).size;
        $('statPedidos').textContent = String(pedidos.length);
        $('statPedidosSub').textContent = pedidos.length
            ? `${distintas} ${distintas === 1 ? 'música diferente' : 'músicas diferentes'}`
            : 'nenhum ainda';
    }

    // ---------- SHOWS ----------
    const form = $('addShowForm');

    function sairDoModoEdicao() {
        editandoId = null;
        form.reset();
        $('formTitulo').textContent = 'Novo show';
        $('showSalvar').textContent = '+ ADICIONAR SHOW';
        $('showCancelar').hidden = true;
        atualizarPreview();
    }

    function entrarNoModoEdicao(show) {
        editandoId = show.id;
        $('showData').value = show.data_evento || '';
        $('showHorario').value = show.horario || '';
        $('showTitulo').value = show.titulo || '';
        $('showLocal').value = show.local || '';
        $('showDetalhes').value = show.detalhes || '';
        $('showImagemUrl').value = show.imagem_url || '';
        $('showLinkIngresso').value = show.link_ingresso || '';
        $('formTitulo').textContent = 'Editando: ' + show.titulo;
        $('showSalvar').textContent = 'SALVAR ALTERAÇÕES';
        $('showCancelar').hidden = false;
        atualizarPreview();
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
        $('showTitulo').focus({ preventScroll: true });
    }

    $('showCancelar').addEventListener('click', sairDoModoEdicao);

    function atualizarPreview() {
        const v = $('showImagemUrl').value.trim();
        const img = $('imgPreview');
        if (/^(https:\/\/|img\/)\S+$/i.test(v)) { img.src = v; img.hidden = false; } else { img.hidden = true; img.removeAttribute('src'); }
    }
    $('showImagemUrl').addEventListener('input', atualizarPreview);
    $('imgPreview').addEventListener('error', () => { $('imgPreview').hidden = true; });

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const data = $('showData').value; // YYYY-MM-DD
        if (!data) { toast('Escolha a data do show.', 'erro'); return; }
        const [, mes, dia] = data.split('-');

        const dados = {
            dia,
            mes: MESES[Number(mes) - 1],
            data_evento: data,
            horario: $('showHorario').value.trim() || null,
            titulo: $('showTitulo').value.trim(),
            local: $('showLocal').value.trim(),
            detalhes: $('showDetalhes').value.trim() || null,
            imagem_url: $('showImagemUrl').value.trim() || null,
            link_ingresso: $('showLinkIngresso').value.trim() || null
        };

        $('showSalvar').disabled = true;
        const { error } = editandoId
            ? await db.from('shows').update(dados).eq('id', editandoId)
            : await db.from('shows').insert([dados]);
        $('showSalvar').disabled = false;

        if (error) {
            toast('Não deu para salvar: ' + error.message + ' (links precisam começar com https://)', 'erro');
            return;
        }
        toast(editandoId ? 'Show atualizado!' : 'Show cadastrado!');
        sairDoModoEdicao();
        carregarShows();
    });

    async function carregarShows() {
        const lista = $('showsAdminList');
        const { data, error } = await db
            .from('shows').select('*')
            .order('data_evento', { ascending: true, nullsFirst: false })
            .order('id', { ascending: true });

        lista.replaceChildren();
        if (error) { lista.append(el('p', { className: 'adm-vazio', textContent: 'Erro ao carregar shows.' })); return; }
        shows = data;
        atualizarResumo();
        if (!shows.length) { lista.append(el('p', { className: 'adm-vazio', textContent: 'Nenhum show cadastrado ainda.' })); return; }

        shows.forEach((show) => lista.append(criarLinhaShow(show)));
    }

    function criarLinhaShow(show) {
        const dias = show.data_evento ? diasAte(show.data_evento) : null;
        const passou = dias !== null && dias < 0;

        const data = el('div', { className: 'show-data' }, [
            el('strong', { textContent: show.dia }),
            el('span', { textContent: show.mes })
        ]);

        const info = el('div', { className: 'show-info' }, [
            el('h4', { textContent: show.titulo }),
            el('p', { textContent: show.local + (show.horario ? ' · ' + show.horario : '') })
        ]);
        if (show.detalhes) info.append(el('p', { textContent: show.detalhes }));

        const tags = el('div', { className: 'adm-tags' });
        if (dias !== null) tags.append(el('span', { className: 'adm-tag' + (dias === 0 ? ' adm-tag--hoje' : passou ? '' : ' adm-tag--ok'), textContent: textoDias(dias) }));
        if (passou) tags.append(el('span', { className: 'adm-tag adm-tag--alerta', textContent: 'Fora do site' }));
        if (!show.link_ingresso) tags.append(el('span', { className: 'adm-tag adm-tag--alerta', textContent: 'Sem link de ingresso' }));
        info.append(tags);
        if (show.link_ingresso) {
            info.append(el('p', {}, [el('a', { href: show.link_ingresso, target: '_blank', rel: 'noopener noreferrer', className: 'adm-link', textContent: 'Abrir link do ingresso ↗' })]));
        }

        const editar = el('button', { className: 'adm-btn-sec', type: 'button', textContent: 'Editar' });
        editar.addEventListener('click', () => entrarNoModoEdicao(show));
        const apagar = el('button', { className: 'adm-btn-sec adm-btn-sec--perigo', type: 'button', textContent: 'Excluir' });
        apagar.addEventListener('click', async () => {
            if (!confirm(`Excluir o show "${show.titulo}"?`)) return;
            const { error } = await db.from('shows').delete().eq('id', show.id);
            if (error) toast('Erro ao excluir: ' + error.message, 'erro'); else toast('Show excluído.');
            if (editandoId === show.id) sairDoModoEdicao();
            carregarShows();
        });

        return el('div', { className: 'show-item' + (passou ? ' show-item--passou' : '') }, [data, info, el('div', { className: 'show-acoes' }, [editar, apagar])]);
    }

    // ---------- PEDIDOS DE MÚSICA ----------
    function rankingDePedidos() {
        const contagem = new Map();
        pedidos.forEach((p) => {
            const nome = p.nome_musica.trim().toUpperCase();
            contagem.set(nome, (contagem.get(nome) || 0) + 1);
        });
        return [...contagem.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    }

    async function carregarMusicas() {
        const lista = $('songsRankingList');
        const { data, error } = await db.from('pedidos_musica').select('nome_musica, created_at').order('created_at', { ascending: false });

        lista.replaceChildren();
        if (error) { lista.append(el('p', { className: 'adm-vazio', textContent: 'Erro ao carregar pedidos.' })); return; }
        pedidos = data;
        atualizarResumo();
        if (!pedidos.length) { lista.append(el('p', { className: 'adm-vazio', textContent: 'Nenhum pedido de música enviado ainda.' })); return; }

        const ranking = rankingDePedidos();
        const maximo = ranking[0][1];
        ranking.forEach(([musica, qtd], i) => {
            const barra = el('span', { className: 'song-barra' });
            barra.style.width = Math.max(8, Math.round((qtd / maximo) * 100)) + '%';
            lista.append(el('div', { className: 'song-rank-item' }, [
                barra,
                el('span', { className: 'song-pos', textContent: String(i + 1) }),
                el('span', { className: 'song-nome', textContent: musica }),
                el('span', { className: 'song-count', textContent: `${qtd} ${qtd === 1 ? 'pedido' : 'pedidos'}` })
            ]));
        });
        lista.append(el('p', { className: 'adm-sub', textContent: 'Último pedido ' + haQuanto(pedidos[0].created_at) + '.' }));
    }

    $('atualizarPedidos').addEventListener('click', async () => { await carregarMusicas(); toast('Pedidos atualizados.'); });

    $('copiarPedidos').addEventListener('click', async () => {
        if (!pedidos.length) { toast('Ainda não há pedidos para copiar.', 'erro'); return; }
        const texto = rankingDePedidos().map(([m, q], i) => `${i + 1}. ${m} (${q})`).join('\n');
        try { await navigator.clipboard.writeText(texto); toast('Lista copiada! Cole no WhatsApp ou no setlist.'); }
        catch (_) { toast('Não consegui copiar. Selecione o texto manualmente.', 'erro'); }
    });

    $('zerarPedidos').addEventListener('click', async () => {
        if (!confirm('Apagar TODOS os pedidos de música? Isso não dá para desfazer.')) return;
        const { error } = await db.from('pedidos_musica').delete().gt('id', 0);
        if (error) toast('Erro ao zerar: ' + error.message, 'erro'); else toast('Pedidos zerados.');
        carregarMusicas();
    });

    // ---------- INÍCIO ----------
    db.auth.getSession().then(({ data }) => {
        if (data.session) abrirPainel(data.session); else mostrarLogin();
    });
    db.auth.onAuthStateChange((evento) => { if (evento === 'SIGNED_OUT') mostrarLogin(); });
})();
