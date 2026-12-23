// ==========================================
// CONFIGURAÇÃO DO SUPABASE
// (Substitua pelas suas chaves do Supabase)
// ==========================================
const SUPABASE_URL = "https://qexitutlfmtdczuzcvaq.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFleGl0dXRsZm10ZGN6dXpjdmFxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkyMjgxMjQsImV4cCI6MjEwNDgwNDEyNH0.yr3eBCRtIud6hD9V99KgfZ-FOox0RNVXGKIQfSMfBG4";
const _supabase = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ==========================================
// 1. ROLAGEM SUAVE (LENIS SMOOTH SCROLL)
// ==========================================
const lenis = new Lenis({
    duration: 1.2, // Duração da rolagem (quanto maior, mais suave/lento)
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)), // Curva de aceleração
    smoothWheel: true,
    touchMultiplier: 2
});

function raf(time) {
    lenis.raf(time);
    requestAnimationFrame(raf);
}
requestAnimationFrame(raf);

// Navegação suave nos links internos (#agenda, #musica, #contato) via Lenis
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
        e.preventDefault();
        const targetId = this.getAttribute('href');
        
        if (targetId === '#') return;

        const targetElement = document.querySelector(targetId);
        if (targetElement) {
            lenis.scrollTo(targetElement, {
                offset: 0,
                duration: 1.5
            });
        }
    });
});

// ==========================================
// 2. BUSCA E RENDERIZAÇÃO DA AGENDA
// ==========================================
async function carregarAgenda() {
    const agendaGrid = document.getElementById('agendaGrid');
    if (!agendaGrid) return;

    const { data: shows, error } = await _supabase
        .from('shows')
        .select('*')
        .order('id', { ascending: true });

    if (error) {
        console.error('Erro ao buscar agenda:', error);
        return;
    }

    agendaGrid.innerHTML = '';

    const totalCards = Math.max(3, shows ? shows.length : 0);

    for (let i = 0; i < totalCards; i++) {
        if (shows && shows[i]) {
            const show = shows[i];
            
            const bgInline = show.imagem_url
                ? `style="background-image: linear-gradient(135deg, rgba(244, 85, 35, .82), rgba(236, 75, 29, .70)), url('${show.imagem_url}'); background-size: cover; background-position: center;"`
                : '';

            // Se tiver link de ingresso, transforma o card em um link <a> clicável que abre em nova aba
            const tag = show.link_ingresso ? 'a' : 'article';
            const attrHref = show.link_ingresso ? `href="${show.link_ingresso}" target="_blank" rel="noopener" style="text-decoration:none; color:inherit; cursor:pointer;"` : '';

            const cardHTML = `
                <${tag} ${attrHref} class="show-card show-card--active">
                    <div class="show-card__image" role="img" aria-label="Arte do show" ${bgInline}></div>

                    <div class="card-scribbles" aria-hidden="true">
                        <svg class="doodle doodle--top" viewBox="0 0 80 50">
                            <path d="M 5,30 L 40,5 M 35,35 L 75,10 M 10,10 C 20,40 60,0 70,35" fill="none" stroke="#f24720" stroke-width="3" stroke-linecap="round"/>
                        </svg>
                        <svg class="doodle doodle--bottom" viewBox="0 0 120 30">
                            <path d="M 5,15 Q 35,2 65,22 T 115,8 M 15,24 Q 60,10 100,26" fill="none" stroke="#f24720" stroke-width="3.5" stroke-linecap="round"/>
                        </svg>
                    </div>

                    <div class="date-badge">
                        <strong>${show.dia}</strong>
                        <span>${show.mes}</span>
                    </div>

                    <div class="show-card__info">
                        <h3>${show.titulo}</h3>
                        <p><img src="img/local.png" alt="" class="icon-local"> ${show.local}</p>
                        ${show.link_ingresso ? '<span style="display:inline-block; margin-top:8px; font-weight:bold; color:#f24720; font-size:12px;">GARANTIR INGRESSO ↗</span>' : ''}
                    </div>
                </${tag}>
            `;
            agendaGrid.insertAdjacentHTML('beforeend', cardHTML);
        } else {
            const emptyCardHTML = `
                <article class="show-card show-card--empty">
                    <span>Em breve</span>
                </article>
            `;
            agendaGrid.insertAdjacentHTML('beforeend', emptyCardHTML);
        }
    }
}

// ==========================================
// 3. ENVIO DE PEDIDO DE MÚSICA
// ==========================================
const songForm = document.getElementById('songRequestForm');
if (songForm) {
    songForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = document.getElementById('songInput');
        const feedback = document.getElementById('formFeedback');
        const nomeMusica = input.value.trim();

        if (!nomeMusica) return;

        feedback.style.color = "#fff";
        feedback.innerText = "Enviando...";

        const { error } = await _supabase
            .from('pedidos_musica')
            .insert([{ nome_musica: nomeMusica }]);

        if (error) {
            feedback.style.color = "#f24720";
            feedback.innerText = "Erro ao enviar pedido. Tente novamente.";
        } else {
            feedback.style.color = "#00ff88";
            feedback.innerText = "Música enviada com sucesso! 🤘";
            input.value = '';
        }
    });
}

// Inicializa a agenda assim que o HTML carregar
document.addEventListener('DOMContentLoaded', carregarAgenda);