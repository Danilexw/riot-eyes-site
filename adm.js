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

    function el(tag, props, filhos) {
        const e = document.createElement(tag);
        Object.assign(e, props || {});
        (filhos || []).forEach((f) => e.append(f));
        return e;
    }

    function msg(id, texto, tipo) {
        const p = $(id);
        p.textContent = texto || '';
        p.className = 'adm-msg' + (tipo ? ' is-' + tipo : '');
    }

    // ---------- LOGIN ----------
    function mostrarLogin() {
        $('painel').hidden = true;
        $('loginBox').hidden = false;
        $('sair').hidden = true;
    }

    async function temPermissao() {
        const { data, error } = await db.schema('hub').rpc('has_role', {
            p_site: 'riot_eyes',
            p_roles: ['owner', 'admin']
        });
        return !error && data === true;
    }

    async function abrirPainel() {
        if (!(await temPermissao())) {
            await db.auth.signOut();
            mostrarLogin();
            msg('loginMsg', 'Esta conta não tem permissão neste painel.', 'erro');
            return;
        }
        $('loginBox').hidden = true;
        $('painel').hidden = false;
        $('sair').hidden = false;
        carregarShows();
        carregarMusicas();
    }

    $('loginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        msg('loginMsg', 'Entrando...', 'info');
        // Usuário simples (ex.: adminriot) vira e-mail interno; e-mail completo continua valendo.
        let usuario = $('loginEmail').value.trim();
        if (!usuario.includes('@')) usuario = usuario.toLowerCase() + '@riot-eyes.local';
        const { error } = await db.auth.signInWithPassword({
            email: usuario,
            password: $('loginSenha').value
        });
        if (error) { msg('loginMsg', 'E-mail ou senha incorretos.', 'erro'); return; }
        $('loginSenha').value = '';
        msg('loginMsg', '');
        abrirPainel();
    });

    $('sair').addEventListener('click', async () => {
        await db.auth.signOut();
        mostrarLogin();
    });

    // ---------- SHOWS ----------
    $('addShowForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const data = $('showData').value; // YYYY-MM-DD
        if (!data) { msg('showMsg', 'Escolha a data do show.', 'erro'); return; }
        const [, mes, dia] = data.split('-');

        const novo = {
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

        const { error } = await db.from('shows').insert([novo]);
        if (error) {
            msg('showMsg', 'Não deu para cadastrar: ' + error.message + ' (links precisam começar com https://)', 'erro');
        } else {
            $('addShowForm').reset();
            msg('showMsg', 'Show cadastrado!', 'ok');
            carregarShows();
        }
    });

    async function carregarShows() {
        const lista = $('showsAdminList');
        const { data: shows, error } = await db
            .from('shows').select('*')
            .order('data_evento', { ascending: true, nullsFirst: false })
            .order('id', { ascending: true });

        lista.replaceChildren();
        if (error) { lista.append(el('p', { className: 'adm-vazio', textContent: 'Erro ao carregar shows.' })); return; }
        if (!shows.length) { lista.append(el('p', { className: 'adm-vazio', textContent: 'Nenhum show cadastrado.' })); return; }

        shows.forEach((show) => {
            const texto = el('div', {}, [
                el('strong', { textContent: `${show.dia} ${show.mes}` }),
                document.createTextNode(` — ${show.titulo}`),
                el('br'),
                el('small', { className: 'adm-sub', textContent: show.local })
            ]);
            if (show.link_ingresso) {
                texto.append(el('br'), el('a', {
                    href: show.link_ingresso, target: '_blank', rel: 'noopener noreferrer',
                    className: 'adm-link', textContent: 'Link do ingresso ↗'
                }));
            }
            const apagar = el('button', { className: 'admin-btn admin-btn--danger', type: 'button', textContent: 'Excluir' });
            apagar.addEventListener('click', async () => {
                if (!confirm(`Excluir o show "${show.titulo}"?`)) return;
                const { error: erro } = await db.from('shows').delete().eq('id', show.id);
                if (erro) msg('showMsg', 'Erro ao excluir: ' + erro.message, 'erro');
                carregarShows();
            });
            lista.append(el('div', { className: 'show-item' }, [texto, apagar]));
        });
    }

    // ---------- PEDIDOS DE MÚSICA ----------
    async function carregarMusicas() {
        const lista = $('songsRankingList');
        const { data: pedidos, error } = await db.from('pedidos_musica').select('nome_musica');

        lista.replaceChildren();
        if (error) { lista.append(el('p', { className: 'adm-vazio', textContent: 'Erro ao carregar pedidos.' })); return; }
        if (!pedidos.length) { lista.append(el('p', { className: 'adm-vazio', textContent: 'Nenhum pedido de música enviado ainda.' })); return; }

        const contagem = new Map();
        pedidos.forEach((p) => {
            const nome = p.nome_musica.trim().toUpperCase();
            contagem.set(nome, (contagem.get(nome) || 0) + 1);
        });

        [...contagem.entries()].sort((a, b) => b[1] - a[1]).forEach(([musica, qtd]) => {
            lista.append(el('div', { className: 'song-rank-item' }, [
                el('span', { className: 'song-nome', textContent: musica }),
                el('span', { className: 'song-count', textContent: `${qtd} ${qtd === 1 ? 'pedido' : 'pedidos'}` })
            ]));
        });
    }

    $('atualizarPedidos').addEventListener('click', carregarMusicas);

    $('zerarPedidos').addEventListener('click', async () => {
        if (!confirm('Apagar TODOS os pedidos de música? Isso não dá para desfazer.')) return;
        const { error } = await db.from('pedidos_musica').delete().gt('id', 0);
        if (error) msg('pedidosMsg', 'Erro ao zerar: ' + error.message, 'erro');
        else msg('pedidosMsg', 'Pedidos zerados.', 'ok');
        carregarMusicas();
    });

    // ---------- INÍCIO ----------
    db.auth.getSession().then(({ data }) => {
        if (data.session) abrirPainel(); else mostrarLogin();
    });
    db.auth.onAuthStateChange((evento) => { if (evento === 'SIGNED_OUT') mostrarLogin(); });
})();
