// ATENÇÃO: Substitua pelas suas credenciais do Supabase
const SUPABASE_URL = "https://qexitutlfmtdczuzcvaq.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFleGl0dXRsZm10ZGN6dXpjdmFxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkyMjgxMjQsImV4cCI6MjEwNDgwNDEyNH0.yr3eBCRtIud6hD9V99KgfZ-FOox0RNVXGKIQfSMfBG4";
const _supabase = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ==========================================
// 1. GERENCIAMENTO DE SHOWS
// ==========================================
document.getElementById('addShowForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const newShow = {
        dia: document.getElementById('showDia').value,
        mes: document.getElementById('showMes').value,
        titulo: document.getElementById('showTitulo').value,
        local: document.getElementById('showLocal').value,
        imagem_url: document.getElementById('showImagemUrl').value.trim() || null,
        link_ingresso: document.getElementById('showLinkIngresso').value.trim() || null
    };

    const { error } = await _supabase.from('shows').insert([newShow]);

    if (error) {
        alert('Erro ao cadastrar: ' + error.message);
    } else {
        document.getElementById('addShowForm').reset();
        carregarShowsAdmin();
    }
});

async function carregarShowsAdmin() {
    const listContainer = document.getElementById('showsAdminList');
    const { data: shows } = await _supabase.from('shows').select('*').order('id', { ascending: true });

    listContainer.innerHTML = '';

    if (!shows || shows.length === 0) {
        listContainer.innerHTML = '<p style="color:#777;">Nenhum show cadastrado.</p>';
        return;
    }

    shows.forEach(show => {
        const item = document.createElement('div');
        item.className = 'show-item';
        
        // Miniatura da imagem no painel
        const imgThumb = show.imagem_url 
            ? `<img src="${show.imagem_url}" style="width: 40px; height: 40px; object-fit: cover; border-radius: 4px; margin-right: 10px;" onerror="this.src='img/riotbrand.png'">` 
            : `<div style="width: 40px; height: 40px; background: #333; border-radius: 4px; margin-right: 10px; display: inline-block;"></div>`;

        item.innerHTML = `
            <div style="display: flex; align-items: center; gap: 8px;">
                ${imgThumb}
                <div>
                    <strong>${show.dia} ${show.mes}</strong> - ${show.local}<br>
                    ${show.link_ingresso ? `<a href="${show.link_ingresso}" target="_blank" style="color:#f24720; font-size:12px; text-decoration:underline;">Link Ingresso ↗</a>` : ''}
                </div>
            </div>
            <button class="admin-btn admin-btn--danger" onclick="deletarShow(${show.id})">Excluir</button>
        `;
        listContainer.appendChild(item);
    });
}

async function deletarShow(id) {
    if (confirm('Deseja excluir este show?')) {
        await _supabase.from('shows').delete().eq('id', id);
        carregarShowsAdmin();
    }
}

// ==========================================
// 2. COLETOR E RANKING DE MÚSICAS
// ==========================================
async function carregarMusicasAdmin() {
    const rankingContainer = document.getElementById('songsRankingList');
    
    const { data: pedidos, error } = await _supabase
        .from('pedidos_musica')
        .select('nome_musica');

    if (error || !pedidos) {
        rankingContainer.innerHTML = '<p style="color:#777;">Erro ao carregar pedidos.</p>';
        return;
    }

    if (pedidos.length === 0) {
        rankingContainer.innerHTML = '<p style="color:#777;">Nenhum pedido de música enviado ainda.</p>';
        return;
    }

    const contagem = {};
    pedidos.forEach(p => {
        const nomeFormatado = p.nome_musica.trim().toUpperCase();
        contagem[nomeFormatado] = (contagem[nomeFormatado] || 0) + 1;
    });

    const ranking = Object.keys(contagem)
        .map(musica => ({ musica, qtd: contagem[musica] }))
        .sort((a, b) => b.qtd - a.qtd);

    rankingContainer.innerHTML = '';
    ranking.forEach(item => {
        const div = document.createElement('div');
        div.className = 'song-rank-item';
        div.innerHTML = `
            <span style="font-weight: bold; color: #fff;">${item.musica}</span>
            <span class="song-count">${item.qtd} ${item.qtd === 1 ? 'pedido' : 'pedidos'}</span>
        `;
        rankingContainer.appendChild(div);
    });
}

document.addEventListener('DOMContentLoaded', () => {
    carregarShowsAdmin();
    carregarMusicasAdmin();
});