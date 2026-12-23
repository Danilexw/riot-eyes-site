// ==========================================
// RIOT EYES! — site público
// Banco: hub-global (schema site_riot_eyes). Config em supabase-config.js
// ==========================================
(function () {
    'use strict';

    const { url, key, schema } = window.RIOT_CONFIG;
    // O visitante não faz login: não guardamos sessão nenhuma no navegador.
    const db = window.supabase.createClient(url, key, {
        db: { schema },
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });

    // ==========================================
    // 1. ROLAGEM SUAVE (LENIS) — com plano B
    // ==========================================
    const reduzMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lenis = null;

    if (typeof window.Lenis === 'function' && !reduzMovimento) {
        lenis = new window.Lenis({
            duration: 1.2,
            easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
            smoothWheel: true,
            touchMultiplier: 2
        });
        const raf = (time) => { lenis.raf(time); requestAnimationFrame(raf); };
        requestAnimationFrame(raf);
    }

    document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
        anchor.addEventListener('click', (e) => {
            const alvo = anchor.getAttribute('href');
            if (!alvo || alvo === '#') return;
            const elemento = document.querySelector(alvo);
            if (!elemento) return;
            e.preventDefault();
            if (lenis) {
                lenis.scrollTo(elemento, { offset: 0, duration: 1.5 });
            } else {
                elemento.scrollIntoView({ behavior: reduzMovimento ? 'auto' : 'smooth' });
            }
        });
    });

    // ==========================================
    // 2. AGENDA
    // ==========================================
    const DOODLES = `
        <div class="card-scribbles" aria-hidden="true">
            <svg class="doodle doodle--top" viewBox="0 0 80 50">
                <path d="M 5,30 L 40,5 M 35,35 L 75,10 M 10,10 C 20,40 60,0 70,35" fill="none" stroke="#f24720" stroke-width="3" stroke-linecap="round"/>
            </svg>
            <svg class="doodle doodle--bottom" viewBox="0 0 120 30">
                <path d="M 5,15 Q 35,2 65,22 T 115,8 M 15,24 Q 60,10 100,26" fill="none" stroke="#f24720" stroke-width="3.5" stroke-linecap="round"/>
            </svg>
        </div>`;

    const GRADIENTE = 'linear-gradient(135deg, rgba(244, 85, 35, .82), rgba(236, 75, 29, .70))';

    // Hoje, no fuso de Salvador (YYYY-MM-DD)
    function hojeISO() {
        return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bahia' });
    }

    // Só aceita links https (o banco também valida isso)
    function linkSeguro(valor) {
        try {
            const u = new URL(valor);
            return u.protocol === 'https:' ? u.href : null;
        } catch (_) { return null; }
    }

    function el(tag, classe, texto) {
        const e = document.createElement(tag);
        if (classe) e.className = classe;
        if (texto != null) e.textContent = texto;
        return e;
    }

    function criarCard(show) {
        const ingresso = show.link_ingresso ? linkSeguro(show.link_ingresso) : null;
        const card = el(ingresso ? 'a' : 'article', 'show-card show-card--active');

        if (ingresso) {
            card.href = ingresso;
            card.target = '_blank';
            card.rel = 'noopener noreferrer';
            card.classList.add('show-card--link');
            card.setAttribute('aria-label', `${show.titulo}, ${show.dia} ${show.mes}. Garantir ingresso (abre em nova aba)`);
        }

        const imagem = el('div', 'show-card__image');
        imagem.setAttribute('role', 'img');
        imagem.setAttribute('aria-label', `Arte do show ${show.titulo}`);
        if (show.imagem_url) {
            const src = String(show.imagem_url).replace(/"/g, '%22');
            imagem.style.backgroundImage = `${GRADIENTE}, url("${src}")`;
            imagem.style.backgroundSize = 'cover';
            imagem.style.backgroundPosition = 'center';
        }
        card.appendChild(imagem);
        card.insertAdjacentHTML('beforeend', DOODLES);

        const badge = el('div', 'date-badge');
        badge.append(el('strong', null, show.dia), el('span', null, show.mes));
        card.appendChild(badge);

        const info = el('div', 'show-card__info');
        info.appendChild(el('h3', null, show.titulo));

        const local = el('p');
        const icone = document.createElement('img');
        icone.src = 'img/local.png';
        icone.alt = '';
        icone.className = 'icon-local';
        local.append(icone, ' ' + show.local);
        info.appendChild(local);

        if (show.detalhes) info.appendChild(el('p', 'show-card__meta', show.detalhes));
        if (ingresso) info.appendChild(el('span', 'show-card__cta', 'GARANTIR INGRESSO ↗'));
        card.appendChild(info);
        return card;
    }

    function criarCardVazio() {
        const card = el('article', 'show-card show-card--empty');
        card.appendChild(el('span', null, 'Em breve'));
        return card;
    }

    async function carregarAgenda() {
        const grid = document.getElementById('agendaGrid');
        if (!grid) return;

        // Mostra os shows de hoje em diante (e os sem data cadastrada)
        const { data, error } = await db
            .from('shows')
            .select('*')
            .or(`data_evento.is.null,data_evento.gte.${hojeISO()}`)
            .order('data_evento', { ascending: true, nullsFirst: false })
            .order('id', { ascending: true });

        if (error) console.error('Erro ao buscar agenda:', error.message);

        const shows = data || [];
        grid.replaceChildren();
        const total = Math.max(3, shows.length);
        for (let i = 0; i < total; i++) {
            grid.appendChild(shows[i] ? criarCard(shows[i]) : criarCardVazio());
        }
    }

    // ==========================================
    // 3. PEDIDO DE MÚSICA
    // ==========================================
    const form = document.getElementById('songRequestForm');
    if (form) {
        const input = document.getElementById('songInput');
        const feedback = document.getElementById('formFeedback');
        const botao = form.querySelector('button[type="submit"]');
        const isca = document.getElementById('songWebsite'); // campo escondido: só robô preenche
        const ESPERA_MS = 8000;

        function aviso(msg, tipo) {
            feedback.textContent = msg;
            feedback.className = 'form-feedback' + (tipo ? ' is-' + tipo : '');
        }

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (isca && isca.value) { aviso('Música enviada com sucesso! 🤘', 'ok'); form.reset(); return; }

            const nome = input.value.replace(/\s+/g, ' ').trim();
            if (nome.length < 2) { aviso('Digite o nome da música.', 'erro'); return; }
            if (nome.length > 80) { aviso('Nome muito longo (máx. 80 letras).', 'erro'); return; }

            const ultimo = Number(sessionStorage.getItem('riot_ultimo_pedido') || 0);
            if (Date.now() - ultimo < ESPERA_MS) { aviso('Calma! Espere alguns segundos para pedir outra.', 'erro'); return; }

            botao.disabled = true;
            aviso('Enviando...', 'info');

            const { error } = await db.from('pedidos_musica').insert([{ nome_musica: nome }]);

            botao.disabled = false;
            if (error) {
                aviso(error.code === 'P0001'
                    ? 'Muita gente pedindo agora. Tente de novo em instantes!'
                    : 'Erro ao enviar pedido. Tente novamente.', 'erro');
            } else {
                sessionStorage.setItem('riot_ultimo_pedido', String(Date.now()));
                aviso('Música enviada com sucesso! 🤘', 'ok');
                input.value = '';
            }
        });
    }

    document.addEventListener('DOMContentLoaded', carregarAgenda);
})();
