import type {
  AccentTone,
  BranchCategory,
  BrandProject,
  BranchNodeData,
  CreateBrandPayload,
  DataMode,
  DuotoneTone,
  FunnelStats,
  GraphPhysicsConfig,
  MediaItem,
  NodePosition,
  ObsidianGraphData,
  ObsidianGraphLink,
  ObsidianGraphNode,
  ObsidianNodeGroup,
  PhaseLayer,
  WeeklyPoint,
  WhopOrder,
  WorkspaceData,
} from '@/lib/types';
import {
  calcPercent,
  formatCompact,
  formatCurrency,
  formatNumber,
  formatPercent,
  getBrandStats,
  slugify,
} from '@/lib/utils';

export const DEFAULT_GRAPH_PHYSICS: GraphPhysicsConfig = {
  centerForce: 0.14,
  repelForce: 320,
  linkForce: 0.72,
  linkDistance: 86,
  textFadeThreshold: 1.38,
  nodeSizeScale: 0.92,
  linkThickness: 0.85,
  showArrows: false,
  showOrphans: true,
};

export function createEmptyFunnelStats(
  revenueTarget = 100_000,
  viewsTarget = 1_000_000,
): FunnelStats {
  return {
    views: 0,
    viewsTarget,
    bioClicks: 0,
    ctr: 0,
    whopSales: 0,
    revenue: 0,
    revenueTarget,
    videosPosted: 0,
    instagramFollowers: 0,
  };
}

export function createDefaultWeeklySeries(): WeeklyPoint[] {
  return [
    { week: 'W1', views: 0, sales: 0, bioClicks: 0 },
    { week: 'W2', views: 0, sales: 0, bioClicks: 0 },
    { week: 'W3', views: 0, sales: 0, bioClicks: 0 },
    { week: 'W4', views: 0, sales: 0, bioClicks: 0 },
    { week: 'W5', views: 0, sales: 0, bioClicks: 0 },
  ];
}

export function createDefaultBrandBranches(
  brandSlug: string,
  hubPosition: NodePosition,
  tone: AccentTone,
): BranchNodeData[] {
  const prefix = brandSlug.slice(0, 3).toUpperCase();
  return [
    {
      id: `${brandSlug}-product`,
      code: `${prefix}-PRD`,
      label: 'Produto & Oferta',
      category: 'product',
      tone,
      metricHint: 'Definição inicial',
      description: 'Mapeamento do produto herói, fotos reais e diferenciais competitivos.',
      phaseId: `${brandSlug}-phase-01`,
      position: { x: hubPosition.x + 110, y: hubPosition.y - 95 },
      items: [
        { title: 'Catálogo inicial', detail: 'Selecionar fotos reais do produto principal', status: 'Pendente' },
        { title: 'ICP & Promessa', detail: 'Definir público ideal e ângulo de oferta', status: 'Pendente' },
      ],
    },
    {
      id: `${brandSlug}-videos`,
      code: `${prefix}-VID`,
      label: 'Vídeos & Reels',
      category: 'videos',
      tone: 'gold',
      metricHint: '0 vídeos · 0 views',
      description: 'Pipeline orgânico 9:16 para Instagram Reels e Facebook com ganchos curtos.',
      phaseId: `${brandSlug}-phase-02`,
      position: { x: hubPosition.x - 105, y: hubPosition.y - 90 },
      items: [
        { title: 'Referências de cena', detail: 'Catalogar 5–8 vídeos com retenção validada', status: 'Pendente' },
      ],
    },
    {
      id: `${brandSlug}-whop`,
      code: `${prefix}-WHP`,
      label: 'Loja Whop',
      category: 'whop',
      tone: 'cobalt',
      metricHint: '$0 / $100K',
      description: 'Checkout Whop conectado ao Link da Bio para acompanhar receita em tempo real.',
      phaseId: `${brandSlug}-phase-04`,
      position: { x: hubPosition.x + 15, y: hubPosition.y + 115 },
      items: [
        { title: 'Checkout Whop', detail: 'Configurar produto e vincular chave API', status: 'Pendente' },
      ],
    },
  ];
}

export function createDefaultBrandPhases(brandSlug: string): PhaseLayer[] {
  return [
    {
      id: `${brandSlug}-phase-01`,
      number: '01',
      title: 'MARCA, PRODUTO & SKILLS IA',
      subtitle: 'Identidade · ICP · Fotos reais',
      summary: 'Estruturar identidade visual, acervo fotográfico real e prompts de geração.',
      tone: 'gold',
      progress: 10,
      metrics: [
        { label: 'Fotos reais', value: '0' },
        { label: 'Skills IA', value: '0' },
      ],
      branchIds: [`${brandSlug}-product`],
      checklist: [
        { id: `${brandSlug}-c1`, label: 'Definir produto herói e fotos reais', done: false },
        { id: `${brandSlug}-c2`, label: 'Documentar ICP e promessa emocional', done: false },
      ],
    },
    {
      id: `${brandSlug}-phase-02`,
      number: '02',
      title: 'VÍDEOS & REELS (IG / FB)',
      subtitle: '0 vídeos · 0 views',
      summary: 'Produção de vídeos verticais 9:16 (8–14s) com foco em retenção e desejo.',
      tone: 'coral',
      progress: 0,
      metrics: [
        { label: 'Vídeos publicados', value: '0' },
        { label: 'Visualizações', value: '0 / 1M' },
      ],
      branchIds: [`${brandSlug}-videos`],
      checklist: [
        { id: `${brandSlug}-c3`, label: 'Selecionar referências de movimento e gancho', done: false },
        { id: `${brandSlug}-c4`, label: 'Publicar primeiros 10 Reels orgânicos', done: false },
      ],
    },
    {
      id: `${brandSlug}-phase-03`,
      number: '03',
      title: 'LINK DA BIO',
      subtitle: '0 cliques · 0% CTR',
      summary: 'Ponte direta do conteúdo orgânico para a oferta principal com rastreio de CTR.',
      tone: 'cobalt',
      progress: 0,
      metrics: [
        { label: 'Cliques na Bio', value: '0' },
        { label: 'CTR médio', value: '0%' },
      ],
      branchIds: [],
      checklist: [
        { id: `${brandSlug}-c5`, label: 'Configurar bio otimizada e link rastreável', done: false },
      ],
    },
    {
      id: `${brandSlug}-phase-04`,
      number: '04',
      title: 'WHOP & ESCALA',
      subtitle: '$0 / $100K',
      summary: 'Conversão via Whop, acompanhamento de pedidos e escala de criativos vencedores.',
      tone: 'rose',
      progress: 0,
      metrics: [
        { label: 'Faturamento Whop', value: '$0 / $100K' },
        { label: 'Vendas', value: '0' },
      ],
      branchIds: [`${brandSlug}-whop`],
      checklist: [
        { id: `${brandSlug}-c6`, label: 'Conectar produto na Whop API', done: false },
      ],
    },
  ];
}

export function createBrandProject(
  payload: CreateBrandPayload,
  existingCount: number,
): BrandProject {
  const baseSlug = slugify(payload.name);
  const id = baseSlug;
  const tone: AccentTone = payload.tone ?? 'cobalt';
  const revenueTarget = payload.revenueTarget ?? 100_000;
  const viewsTarget = payload.viewsTarget ?? 1_000_000;

  // Place new constellations cleanly in outer orbits so they never overlap Alma West
  const orbitAngles = [-0.45, 0.55, -2.55, 2.45, 1.35, -1.55];
  const angle = orbitAngles[existingCount % orbitAngles.length];
  const ringRadius = 620 + Math.floor(existingCount / orbitAngles.length) * 260;
  const hubPosition: NodePosition = {
    x: Math.round(460 + Math.cos(angle) * ringRadius),
    y: Math.round(340 + Math.sin(angle) * ringRadius),
  };

  return {
    id,
    slug: baseSlug,
    name: payload.name.trim(),
    niche: payload.niche.trim() || 'Nova Vertical',
    tagline:
      payload.tagline?.trim() ||
      `${payload.niche.trim() || 'Nova Vertical'} · IG/FB → Whop`,
    status: payload.status ?? 'planning',
    tone,
    logoImage: payload.logoImage,
    heroImage: payload.heroImage,
    hubPosition,
    liveStats: createEmptyFunnelStats(revenueTarget, viewsTarget),
    previewStats: createEmptyFunnelStats(revenueTarget, viewsTarget),
    weeklySeries: createDefaultWeeklySeries(),
    branches: createDefaultBrandBranches(baseSlug, hubPosition, tone),
    phases: createDefaultBrandPhases(baseSlug),
    productGallery: [],
    referenceMedia: [],
    whopCompanyId: payload.whopCompanyId,
    whopProductUrl: payload.whopProductUrl,
    siteUrl: payload.siteUrl,
    instagramUrl: payload.instagramUrl,
    facebookUrl: payload.facebookUrl,
  };
}

export const ALMA_WEST_PRODUCT_GALLERY: MediaItem[] = [
  {
    id: 'aw-p1',
    title: 'Bota Franjas · Par',
    caption: 'Comparativo oficial das versões marrom e preta lado a lado (@Image1).',
    kind: 'photo',
    assetPath: '/api/assets/p1.jpg',
    status: 'Real',
  },
  {
    id: 'aw-p2',
    title: 'Detalhe Lateral',
    caption: 'Contorno do cano alto, bico western fino e desenho exato do salto.',
    kind: 'photo',
    assetPath: '/api/assets/p2.jpg',
    status: 'Real',
  },
  {
    id: 'aw-p3',
    title: 'Camurça Marrom',
    caption: 'Textura da camurça marrom e caimento natural das franjas laterais.',
    kind: 'photo',
    assetPath: '/api/assets/p3.jpg',
    status: 'Real',
  },
  {
    id: 'aw-p4',
    title: 'Marrom · Cano & Dobra',
    caption: 'Estrutura do cano alto e comportamento das franjas ao cruzar as pernas.',
    kind: 'photo',
    assetPath: '/api/assets/p4.jpg',
    status: 'Real',
  },
  {
    id: 'aw-p5',
    title: 'Marrom · Movimento',
    caption: 'Abertura das franjas em passo lateral sob iluminação natural quente.',
    kind: 'photo',
    assetPath: '/api/assets/p5.jpg',
    status: 'Real',
  },
  {
    id: 'aw-p6',
    title: 'Marrom · Acabamento',
    caption: 'Costuras, acabamento do cabedal e fidelidade do tom café/camurça.',
    kind: 'photo',
    assetPath: '/api/assets/p6.jpg',
    status: 'Real',
  },
  {
    id: 'aw-p7',
    title: 'Comparativo & Salto',
    caption: 'Proporção real da altura do salto entre as cores marrom e preta.',
    kind: 'photo',
    assetPath: '/api/assets/p7.jpg',
    status: 'Real',
  },
  {
    id: 'aw-p8',
    title: 'Preta · Perfil Western',
    caption: 'Silhueta preta envelhecida em perfil completo para continuidade de cena.',
    kind: 'photo',
    assetPath: '/api/assets/p8.jpg',
    status: 'Real',
  },
  {
    id: 'aw-p9',
    title: 'Preta · Zíper Interno',
    caption: 'Posição exata do zíper lateral interno e encaixe no tornozelo.',
    kind: 'photo',
    assetPath: '/api/assets/p9.jpg',
    status: 'Real',
  },
  {
    id: 'aw-p10',
    title: 'Preta · Franjas Close',
    caption: 'Detalhe aproximado das franjas pretas e textura fosca (@Image2).',
    kind: 'photo',
    assetPath: '/api/assets/p10.jpg',
    status: 'Real',
  },
  {
    id: 'aw-p11',
    title: 'Preta · Bico & Solado',
    caption: 'Recorte frontal do bico fino e estabilidade da base do salto.',
    kind: 'photo',
    assetPath: '/api/assets/p11.jpg',
    status: 'Real',
  },
  {
    id: 'aw-p12',
    title: 'Dupla · Estúdio',
    caption: 'Composição completa do par marrom e preto como referência de catálogo.',
    kind: 'photo',
    assetPath: '/api/assets/p12.jpg',
    status: 'Real',
  },
];

export const ALMA_WEST_REFERENCE_MEDIA: MediaItem[] = [
  {
    id: 'aw-ref-f7',
    title: 'REF-07 · Presente Embrulhado',
    caption: 'Painel de cenas · Laço esconde a bota e a abertura revela o cano passo a passo.',
    kind: 'frame',
    assetPath: '/api/assets/f7.jpg',
    status: 'Aprovado',
  },
  {
    id: 'aw-ref-f8',
    title: 'REF-08 · Movimento Western',
    caption: 'Painel de cenas · Câmera baixa acompanha o giro e o balanço das franjas.',
    kind: 'frame',
    assetPath: '/api/assets/f8.jpg',
    status: 'Aprovado',
  },
  {
    id: 'aw-ref-f1',
    title: 'REF-01 · Diesel Denim',
    caption: 'Painel de cenas · Corte do calce no banco direto para o primeiro passo lateral.',
    kind: 'frame',
    assetPath: '/api/assets/f1.jpg',
    status: 'Aprovado',
  },
  {
    id: 'aw-ref-f2',
    title: 'REF-02 · Gucci Preta',
    caption: 'Painel de cenas · Close do par na lente antes de abrir o enquadramento do look.',
    kind: 'frame',
    assetPath: '/api/assets/f2.jpg',
    status: 'Aprovado',
  },
  {
    id: 'aw-ref-f3',
    title: 'REF-03 · Passeio de Outono',
    caption: 'Painel de cenas · Luz quente dourada e câmera baixa em sequência de até 14s.',
    kind: 'frame',
    assetPath: '/api/assets/f3.jpg',
    status: 'Em análise',
  },
  {
    id: 'aw-ref-f4',
    title: 'REF-04 · Botas com Brilho',
    caption: 'Painel de cenas · Alternância perfil e frente levantando o pé para mover franjas.',
    kind: 'frame',
    assetPath: '/api/assets/f4.jpg',
    status: 'Em análise',
  },
  {
    id: 'aw-ref-f6',
    title: 'REF-05 · UGG Spotted',
    caption: 'Painel parcial (sem vídeo) · Perfil, abertura do cano, sola e vista superior.',
    kind: 'frame',
    assetPath: '/api/assets/f6.jpg',
    status: 'Em análise',
  },
  {
    id: 'aw-ref-f5',
    title: 'REF-06 · UGG Marrom',
    caption: 'Painel parcial (sem vídeo) · Unboxing em primeira pessoa usando papel de seda.',
    kind: 'frame',
    assetPath: '/api/assets/f5.jpg',
    status: 'Em análise',
  },
  {
    id: 'aw-ref-v7',
    title: 'REF-07 · Presente Embrulhado (Vídeo)',
    caption: '1080×1920 · 13,6s · Com áudio · Gancho de curiosidade com revelação do par.',
    kind: 'video',
    assetPath: '/api/assets/v7.mp4',
    status: 'Aprovado',
  },
  {
    id: 'aw-ref-v8',
    title: 'REF-08 · Movimento Western (Vídeo)',
    caption: '1080×1920 · 9,2s · Com áudio · Plano contínuo de giro e movimento das franjas.',
    kind: 'video',
    assetPath: '/api/assets/v8.mp4',
    status: 'Aprovado',
  },
  {
    id: 'aw-ref-v1',
    title: 'REF-01 · Diesel Denim (Vídeo)',
    caption: '1080×1920 · 10,6s · Ritmo rápido do calce ao passo de perfil.',
    kind: 'video',
    assetPath: '/api/assets/v1.mp4',
    status: 'Aprovado',
  },
  {
    id: 'aw-ref-v2',
    title: 'REF-02 · Gucci Preta (Vídeo)',
    caption: '1080×1920 · 8,7s · Demonstração de bota preta com transição de escala.',
    kind: 'video',
    assetPath: '/api/assets/v2.mp4',
    status: 'Aprovado',
  },
  {
    id: 'aw-ref-v3',
    title: 'REF-03 · Passeio de Outono (Vídeo)',
    caption: '1080×1920 · 18,6s · Com áudio · Referência de luz natural e atmosfera western.',
    kind: 'video',
    assetPath: '/api/assets/v3.mp4',
    status: 'Em análise',
  },
  {
    id: 'aw-ref-v4',
    title: 'REF-04 · Botas com Brilho (Vídeo)',
    caption: '1080×1920 · 13,4s · Cortes dinâmicos alternando ângulo lateral e frontal.',
    kind: 'video',
    assetPath: '/api/assets/v4.mp4',
    status: 'Em análise',
  },
  {
    id: 'aw-ref-v9',
    title: 'REF-09 · Abertura (Vídeo)',
    caption: '9:16 · Estudo proprietário de abertura e gesto inicial para Reels Alma West.',
    kind: 'video',
    assetPath: '/api/assets/v9.mp4',
    status: 'Postado',
  },
];

export const ALMA_WEST_BRANCHES: BranchNodeData[] = [
  {
    id: 'aw-videos',
    code: 'AW-02A',
    label: 'Vídeos & Reels',
    category: 'videos',
    tone: 'gold',
    metricHint: '18 vídeos · 142.8K views',
    description:
      'Produções verticais 9:16 (8–14s) em estética orgânica natural com upscale para 2K destinadas ao Instagram Reels e Facebook.',
    phaseId: 'phase-02',
    position: { x: 345, y: 115 },
    url: 'https://instagram.com/almawestboots',
    items: [
      { title: 'Formato padrão', detail: 'Vertical 9:16 · 8 a 14 segundos · upscale 2K', status: 'Ativo' },
      { title: 'Teste Seedance 2.6 Flash', detail: 'REF-07 Presente Embrulhado · 10s + Dreamina 2K', status: 'Aprovado' },
      { title: 'Teste HappyWan 12s', detail: 'Recriação de abertura com franjas em movimento', status: 'Em análise' },
    ],
  },
  {
    id: 'aw-product',
    code: 'AW-01A',
    label: 'Produto · Botas',
    category: 'product',
    tone: 'rose',
    metricHint: '12 fotos reais · Marrom & Preta',
    description:
      'Bota western feminina de cano alto com franjas nas cores camurça marrom e preta envelhecida. Acervo de 12 fotos reais preservado sem alterações.',
    phaseId: 'phase-01',
    position: { x: 565, y: 105 },
    items: [
      { title: 'Cores principais', detail: 'Camurça Marrom (p3–p6) e Preta (p8–p11)', status: 'Real' },
      { title: 'Comparativos & Salto', detail: 'Fotos p1, p2, p7 e p12 mostrando par e altura do salto', status: 'Real' },
      { title: 'Identidade Visual', detail: 'Logo quadrada gerada · Café #221914 · Marfim #FAEBD5 · Barro #913D28', status: 'Aprovado' },
    ],
  },
  {
    id: 'aw-bio',
    code: 'AW-03A',
    label: 'Link da Bio',
    category: 'bio',
    tone: 'cobalt',
    metricHint: '1,920 cliques · 3.8% CTR',
    description:
      'Ponte de conversão entre os Reels orgânicos (Instagram/Facebook) e o checkout na Whop, destacando o par marrom & preto.',
    phaseId: 'phase-03',
    position: { x: 745, y: 405 },
    url: 'https://almawest.whop.site',
    items: [
      { title: 'Chamada nos Reels', detail: 'CTA direto para o link da bio com prova visual das franjas', status: 'Ativo' },
      { title: 'Taxa de cliques (CTR)', detail: 'Meta inicial acima de 3.5% do alcance qualificado', status: 'Monitorando' },
    ],
  },
  {
    id: 'aw-whop',
    code: 'AW-04A',
    label: 'Loja Whop',
    category: 'whop',
    tone: 'coral',
    metricHint: '64 vendas · $10,450',
    description:
      'Checkout e gestão de pedidos da Alma West via Whop com meta principal de $100,000 em receita acumulada e sincronização via API.',
    phaseId: 'phase-04',
    position: { x: 605, y: 565 },
    url: 'https://whop.com/alma-west',
    items: [
      { title: 'Meta Faturamento', detail: '$100,000 USD acumulados via checkouts Whop', status: 'Em curso' },
      { title: 'Ticket médio', detail: '$189 – $215 por par (marrom ou preta)', status: 'Ativo' },
    ],
  },
  {
    id: 'aw-refs',
    code: 'AW-02B',
    label: 'Referências',
    category: 'refs',
    tone: 'rose',
    metricHint: 'REF-01 a REF-09 · 7 vídeos',
    description:
      'Banco unificado de frames e vídeos de referência analisados cena a cena (câmera, luz, figurino, gesto e adaptação para Alma West).',
    phaseId: 'phase-02',
    position: { x: 360, y: 585 },
    items: [
      { title: 'REF-07 · Presente Embrulhado', detail: '13,6s com áudio · Abertura de laço + revelação progressiva', status: 'Aprovado' },
      { title: 'REF-08 · Movimento Western', detail: '9,2s com áudio · Giro contínuo em câmera baixa', status: 'Aprovado' },
      { title: 'REF-01 a REF-06', detail: 'Diesel Denim, Gucci Preta, Passeio de Outono, Brilho e UGGs', status: 'Catalogado' },
    ],
  },
  {
    id: 'aw-ideas',
    code: 'AW-01B',
    label: 'Banco de Ideias',
    category: 'ideas',
    tone: 'gold',
    metricHint: '8 eixos · Ganchos & Cenas',
    description:
      'Matriz combinatória em 8 temas (Conceitos, Ganchos, Movimentos, Gravação, Edição, Áudio, Texto e Estética) para cruzar referências.',
    phaseId: 'phase-01',
    position: { x: 190, y: 465 },
    items: [
      { title: 'Combo Presente + Franjas', detail: 'Bota calçada embrulhada → solta o laço → passo lateral em câmera baixa', status: 'Prioridade' },
      { title: '8 Eixos Criativos', detail: 'Unboxing, curiosidade, giro, 1ª pessoa, cortes rápidos, ASMR e country', status: 'Ativo' },
    ],
  },
  {
    id: 'aw-skills',
    code: 'AW-01C',
    label: 'Skills IA',
    category: 'skills',
    tone: 'cobalt',
    metricHint: '$alma-west-video & imagem',
    description:
      'Duas skills validadas para direção por cena e continuidade fotográfica, preservando bico, salto, zíper e franjas das fotos reais.',
    phaseId: 'phase-01',
    position: { x: 205, y: 255 },
    items: [
      { title: '$alma-west-video', detail: 'Muse Video 2, HappyWan e Seedance 2.6 · @Image1..5 + @Video1..2', status: 'Validado' },
      { title: '$alma-west-imagem', detail: 'Nano Banana 3 e GPT Image 2.6 · frames iniciais/finais fiéis à bota', status: 'Validado' },
    ],
  },
];

export const ALMA_WEST_PHASES: PhaseLayer[] = [
  {
    id: 'phase-01',
    number: '01',
    title: 'MARCA, PRODUTO & SKILLS IA',
    subtitle: '12 fotos reais · ICP · Prompts',
    summary:
      'Fundação visual e criativa da Alma West: 12 fotos reais da bota com franjas (marrom e preta), identidade western editorial, banco de ideias e skills de imagem/vídeo.',
    tone: 'gold',
    progress: 78,
    metrics: [
      { label: 'Fotos Reais', value: '12 arquivos' },
      { label: 'Skills IA', value: '2 validadas' },
      { label: 'Cores', value: 'Marrom & Preta' },
    ],
    branchIds: ['aw-product', 'aw-skills', 'aw-ideas'],
    checklist: [
      { id: 'aw-chk-1', label: 'Organizar as 12 fotos reais da bota (marrom e preta)', done: true },
      { id: 'aw-chk-2', label: 'Gerar e aprovar logo quadrada Alma West', done: true },
      { id: 'aw-chk-3', label: 'Validar skills $alma-west-video e $alma-west-imagem', done: true },
      { id: 'aw-chk-4', label: 'Fechar pesquisa final de ICP e objeções de compra', done: false },
    ],
  },
  {
    id: 'phase-02',
    number: '02',
    title: 'VÍDEOS & REELS (IG / FB)',
    subtitle: '18 vídeos · 142.8K views',
    summary:
      'Motor de aquisição orgânica em formato vertical 9:16 (8–14s) combinando referências validadas (REF-01 a REF-09) com demonstração fiel das franjas em movimento.',
    tone: 'coral',
    progress: 45,
    metrics: [
      { label: 'Vídeos Postados', value: '18' },
      { label: 'Referências', value: '9 REFs' },
      { label: 'Meta Views', value: '1,000,000' },
    ],
    branchIds: ['aw-videos', 'aw-refs'],
    checklist: [
      { id: 'aw-chk-5', label: 'Catalogar REF-01 a REF-08 com painéis e vídeos 1080×1920', done: true },
      { id: 'aw-chk-6', label: 'Produzir testes em Seedance 2.6 Flash e HappyWan', done: true },
      { id: 'aw-chk-7', label: 'Publicar cadência diária de Reels no IG e Facebook', done: false },
      { id: 'aw-chk-8', label: 'Escalar criativos acima de 50K views para upscale 2K', done: false },
    ],
  },
  {
    id: 'phase-03',
    number: '03',
    title: 'LINK DA BIO',
    subtitle: '1,920 cliques · 3.8% CTR',
    summary:
      'Conversão de audiência orgânica em intenção de compra qualificada através da bio do Instagram/Facebook com direcionamento limpo para o checkout.',
    tone: 'cobalt',
    progress: 32,
    metrics: [
      { label: 'Cliques Bio', value: '1,920' },
      { label: 'CTR Orgânico', value: '3.8%' },
      { label: 'Seguidores IG', value: '4.2K' },
    ],
    branchIds: ['aw-bio'],
    checklist: [
      { id: 'aw-chk-9', label: 'Alinhar promessa visual da bio com os Reels vencedores', done: true },
      { id: 'aw-chk-10', label: 'Testar variação de CTA nos comentários fixados', done: false },
    ],
  },
  {
    id: 'phase-04',
    number: '04',
    title: 'WHOP & ESCALA',
    subtitle: '$10,450 / $100K',
    summary:
      'Operação comercial na Whop com rastreamento de checkouts, receita acumulada rumo aos $100,000 e estrutura pronta para replicar o playbook nas próximas marcas JVRG.',
    tone: 'rose',
    progress: 11,
    metrics: [
      { label: 'Meta Whop', value: '$100,000' },
      { label: 'Ticket Médio', value: '$189' },
      { label: 'Integração', value: 'Whop API' },
    ],
    branchIds: ['aw-whop'],
    checklist: [
      { id: 'aw-chk-11', label: 'Estruturar página de checkout Alma West na Whop', done: true },
      { id: 'aw-chk-12', label: 'Conectar WHOP_API_KEY para sincronização ao vivo', done: false },
      { id: 'aw-chk-13', label: 'Bater primeiro marco de $10,000 em vendas reais', done: false },
    ],
  },
];

export const ALMA_WEST_BRAND: BrandProject = {
  id: 'alma-west',
  slug: 'alma-west',
  name: 'Alma West',
  niche: 'Cowgirl Boots',
  tagline: 'Cowgirl Boots · IG/FB → Whop',
  status: 'active',
  tone: 'coral',
  logoImage: '/api/assets/logo.png',
  heroImage: '/api/assets/p1.jpg',
  hubPosition: { x: 460, y: 340 },
  liveStats: {
    views: 0,
    viewsTarget: 1_000_000,
    bioClicks: 0,
    ctr: 0,
    whopSales: 0,
    revenue: 0,
    revenueTarget: 100_000,
    videosPosted: 0,
    instagramFollowers: 0,
  },
  previewStats: {
    views: 142_800,
    viewsTarget: 1_000_000,
    bioClicks: 1_920,
    ctr: 3.8,
    whopSales: 64,
    revenue: 10_450,
    revenueTarget: 100_000,
    videosPosted: 18,
    instagramFollowers: 4_200,
  },
  weeklySeries: [
    { week: 'W1', views: 14_200, sales: 8, bioClicks: 210 },
    { week: 'W2', views: 21_400, sales: 14, bioClicks: 310 },
    { week: 'W3', views: 31_800, sales: 12, bioClicks: 410 },
    { week: 'W4', views: 35_900, sales: 14, bioClicks: 460 },
    { week: 'W5', views: 39_500, sales: 16, bioClicks: 530 },
  ],
  branches: ALMA_WEST_BRANCHES,
  phases: ALMA_WEST_PHASES,
  productGallery: ALMA_WEST_PRODUCT_GALLERY,
  referenceMedia: ALMA_WEST_REFERENCE_MEDIA,
  siteUrl: 'https://almawest.whop.site',
  whopProductUrl: 'https://whop.com/alma-west',
  instagramUrl: 'https://instagram.com/almawestboots',
  facebookUrl: 'https://facebook.com/almawestboots',
};

export const BRAND_02: BrandProject = {
  id: 'brand-02',
  slug: 'brand-02',
  name: 'Brand 02',
  niche: 'Em planejamento',
  tagline: 'Nova vertical · IG/FB → Whop',
  status: 'planning',
  tone: 'gold',
  hubPosition: { x: -130, y: 115 },
  liveStats: createEmptyFunnelStats(100_000, 1_000_000),
  previewStats: createEmptyFunnelStats(100_000, 1_000_000),
  weeklySeries: createDefaultWeeklySeries(),
  branches: createDefaultBrandBranches('brand-02', { x: -130, y: 115 }, 'gold'),
  phases: createDefaultBrandPhases('brand-02'),
  productGallery: [],
  referenceMedia: [],
};

export const BRAND_03: BrandProject = {
  id: 'brand-03',
  slug: 'brand-03',
  name: 'Brand 03',
  niche: 'Em planejamento',
  tagline: 'Constelação futura · IG/FB → Whop',
  status: 'planning',
  tone: 'cobalt',
  hubPosition: { x: -100, y: 605 },
  liveStats: createEmptyFunnelStats(100_000, 1_000_000),
  previewStats: createEmptyFunnelStats(100_000, 1_000_000),
  weeklySeries: createDefaultWeeklySeries(),
  branches: createDefaultBrandBranches('brand-03', { x: -100, y: 605 }, 'cobalt'),
  phases: createDefaultBrandPhases('brand-03'),
  productGallery: [],
  referenceMedia: [],
};

export const INITIAL_BRANDS: BrandProject[] = [
  ALMA_WEST_BRAND,
  BRAND_02,
  BRAND_03,
];

export const INITIAL_PREVIEW_ORDERS: WhopOrder[] = [
  {
    id: 'ord-064',
    productName: 'Alma West Boot #064',
    amount: 189,
    currency: 'USD',
    createdAt: '2026-01-15T11:58:00.000Z',
    relativeTime: '2m',
    brandId: 'alma-west',
    customerHint: 'Austin, TX',
  },
  {
    id: 'ord-063',
    productName: 'Alma West Boot #063',
    amount: 189,
    currency: 'USD',
    createdAt: '2026-01-15T11:42:00.000Z',
    relativeTime: '18m',
    brandId: 'alma-west',
    customerHint: 'Nashville, TN',
  },
  {
    id: 'ord-062',
    productName: 'Alma West Boot #062',
    amount: 215,
    currency: 'USD',
    createdAt: '2026-01-15T11:00:00.000Z',
    relativeTime: '1h',
    brandId: 'alma-west',
    customerHint: 'Dallas, TX',
  },
  {
    id: 'ord-061',
    productName: 'Alma West Boot #061',
    amount: 189,
    currency: 'USD',
    createdAt: '2026-01-15T09:00:00.000Z',
    relativeTime: '3h',
    brandId: 'alma-west',
    customerHint: 'Scottsdale, AZ',
  },
];

export const INITIAL_WORKSPACE: WorkspaceData = {
  brands: INITIAL_BRANDS,
  activeBrandId: 'alma-west',
  dataMode: 'preview',
  whopOrders: INITIAL_PREVIEW_ORDERS,
  whopStatus: {
    connected: false,
    mode: 'preview',
    companyName: 'Alma West · Preview',
    source: 'none',
  },
  updatedAt: '2026-01-15T12:00:00.000Z',
};

const ALMA_WEST_BASE_BRANCH_IDS = new Set([
  'aw-videos',
  'aw-product',
  'aw-bio',
  'aw-whop',
  'aw-refs',
  'aw-ideas',
  'aw-skills',
]);

function mapCategoryToDuotone(category: BranchCategory): DuotoneTone {
  switch (category) {
    case 'brand':
      return 'navy';
    case 'product':
      return 'orange';
    case 'videos':
    case 'bio':
      return 'blue';
    case 'whop':
      return 'green';
    case 'refs':
      return 'cyan';
    case 'ideas':
    case 'skills':
      return 'purple';
    default:
      return 'blue';
  }
}

function mapAccentToDuotone(tone: AccentTone): DuotoneTone {
  switch (tone) {
    case 'coral':
      return 'orange';
    case 'cobalt':
      return 'blue';
    case 'gold':
      return 'orange';
    case 'rose':
      return 'purple';
    default:
      return 'navy';
  }
}

function mapCategoryToNodeGroup(category: BranchCategory): ObsidianNodeGroup {
  return category;
}

/**
 * Builds a rich, Obsidian-style interconnected knowledge & funnel graph:
 * - ~38 curated nodes + organic cross-links & funnel flows for Alma West
 * - Multi-node constellations for Brand 02, Brand 03, and any user-created brands
 * - Dynamic inclusion of user-added branches on any brand
 * - Live vs Preview KPI metric hints via `getBrandStats(brand, dataMode)`
 * - Pre-computed `degree` count on every node for degree-based sizing
 */
export function buildObsidianGraphData(
  brands: BrandProject[],
  dataMode: DataMode,
): ObsidianGraphData {
  const nodeMap = new Map<string, ObsidianGraphNode>();
  const rawLinks: ObsidianGraphLink[] = [];

  const addNode = (node: ObsidianGraphNode) => {
    if (!nodeMap.has(node.id)) {
      nodeMap.set(node.id, { ...node, degree: 0 });
    }
  };

  const addLink = (
    source: string,
    target: string,
    kind: ObsidianGraphLink['kind'],
  ) => {
    if (source === target) return;
    rawLinks.push({ source, target, kind });
  };

  for (const brand of brands) {
    const stats = getBrandStats(brand, dataMode);
    const revenuePct = formatPercent(
      calcPercent(stats.revenue, stats.revenueTarget),
    );
    const viewsPct = formatPercent(
      calcPercent(stats.views, stats.viewsTarget),
    );

    if (brand.id === 'alma-west') {
      const logoImage = brand.logoImage ?? '/api/assets/logo.png';
      const heroImage = brand.heroImage ?? '/api/assets/p1.jpg';
      const fbEstimatedReach = Math.round(stats.views * 0.35);

      // 1. Central Brand Hub
      addNode({
        id: 'alma-west',
        label: brand.name,
        group: 'brand',
        tone: 'navy',
        brandId: brand.id,
        kind: 'hub',
        phaseId: 'phase-01',
        metricHint: `${formatCurrency(stats.revenue, { compact: true })} / ${formatCurrency(stats.revenueTarget, { compact: true })} · ${formatCompact(stats.views)} views`,
        description: brand.tagline,
        logoImage,
        heroImage,
        url: brand.siteUrl,
      });

      // 2. Cluster: Brand & ICP (navy)
      addNode({
        id: 'aw-brand-icp',
        label: 'Brand & ICP',
        group: 'brand',
        tone: 'navy',
        brandId: brand.id,
        kind: 'branch',
        phaseId: 'phase-01',
        branchId: 'aw-product',
        metricHint: 'Logo · ICP · Editorial',
        description:
          'Western editorial brand foundation, cowgirl ICP positioning, and visual palette (#221914 · #FAEBD5 · #913D28).',
        logoImage,
      });
      addNode({
        id: 'aw-leaf-logo',
        label: 'Logo · Cowgirl Star',
        group: 'brand',
        tone: 'navy',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-01',
        branchId: 'aw-product',
        metricHint: 'Official emblem · Approved',
        description:
          'Official Alma West emblem featuring a cowgirl silhouette under an 8-point star and handwritten wordmark.',
        logoImage,
      });
      addNode({
        id: 'aw-leaf-icp',
        label: 'ICP Cowgirl Profile',
        group: 'brand',
        tone: 'navy',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-01',
        branchId: 'aw-product',
        metricHint: 'US Western · 22–38yo',
        description:
          'Target audience profile: US modern cowgirl, country festivals, Nashville/Austin/Dallas western lifestyle.',
      });
      addNode({
        id: 'aw-leaf-editorial',
        label: 'Editorial Guide',
        group: 'brand',
        tone: 'navy',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-01',
        branchId: 'aw-product',
        metricHint: 'Natural light · Organic',
        description:
          'Visual direction favoring natural daylight, authentic organic smartphone framing, and warm western tones.',
      });

      // 3. Cluster: Product · Fringe Boots (orange)
      addNode({
        id: 'aw-product',
        label: 'Product · Fringe Boots',
        group: 'product',
        tone: 'orange',
        brandId: brand.id,
        kind: 'branch',
        phaseId: 'phase-01',
        branchId: 'aw-product',
        metricHint: '12 studio photos · 2 colors',
        description:
          'Hero tall western fringe boots in Brown Suede and Aged Black Suede with fine western toe and inner zipper.',
        heroImage,
      });
      addNode({
        id: 'aw-leaf-brown-suede',
        label: 'Brown Suede',
        group: 'product',
        tone: 'orange',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-01',
        branchId: 'aw-product',
        metricHint: 'Photos p3–p6 · Core SKU',
        description:
          'Warm caramel/coffee brown suede colorway with natural side fringe cascade.',
        heroImage: '/api/assets/p3.jpg',
      });
      addNode({
        id: 'aw-leaf-black-suede',
        label: 'Black Suede',
        group: 'product',
        tone: 'orange',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-01',
        branchId: 'aw-product',
        metricHint: 'Photos p8–p11 · Core SKU',
        description:
          'Matte distressed black western silhouette with matching side fringe and inside ankle zip.',
        heroImage: '/api/assets/p8.jpg',
      });
      addNode({
        id: 'aw-leaf-12-photos',
        label: '12 Studio Photos',
        group: 'product',
        tone: 'orange',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-01',
        branchId: 'aw-product',
        metricHint: 'p1.jpg – p12.jpg · Real',
        description:
          'Preserved real photography archive documenting toe box, heel proportion, zipper placement, and fringe motion.',
        heroImage: '/api/assets/p12.jpg',
      });
      addNode({
        id: 'aw-leaf-fringe-craft',
        label: 'Fringe Craft',
        group: 'product',
        tone: 'orange',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-01',
        branchId: 'aw-product',
        metricHint: 'Signature detail · Motion',
        description:
          'Full-length lateral fringe engineering designed to sway dramatically on every step and turn.',
        heroImage: '/api/assets/p5.jpg',
      });

      // 4. Cluster: Videos & Reels (blue) + Reference Videos (cyan)
      addNode({
        id: 'aw-videos',
        label: 'Videos & Reels',
        group: 'videos',
        tone: 'blue',
        brandId: brand.id,
        kind: 'branch',
        phaseId: 'phase-02',
        branchId: 'aw-videos',
        metricHint: `${stats.videosPosted} videos · ${formatCompact(stats.views)} views`,
        description:
          'Organic 9:16 vertical short-form engine (8–14s) for Instagram Reels and Facebook Reels upscaled to 2K.',
        url: brand.instagramUrl,
      });
      addNode({
        id: 'aw-ref-01',
        label: 'REF-01 Diesel Denim',
        group: 'refs',
        tone: 'cyan',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-02',
        branchId: 'aw-refs',
        metricHint: '10.6s · Approved',
        description:
          'Fast-paced cut from bench pull-on straight into a confident side-profile stride.',
        heroImage: '/api/assets/f1.jpg',
      });
      addNode({
        id: 'aw-ref-02',
        label: 'REF-02 Gucci Black',
        group: 'refs',
        tone: 'cyan',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-02',
        branchId: 'aw-refs',
        metricHint: '8.7s · Approved',
        description:
          'Close-up lens reveal of the black pair expanding into a full outfit silhouette.',
        heroImage: '/api/assets/f2.jpg',
      });
      addNode({
        id: 'aw-ref-03',
        label: 'REF-03 Autumn Walk',
        group: 'refs',
        tone: 'cyan',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-02',
        branchId: 'aw-refs',
        metricHint: '18.6s · In analysis',
        description:
          'Golden-hour low-angle walk sequence capturing warm western light and rhythmic footsteps.',
        heroImage: '/api/assets/f3.jpg',
      });
      addNode({
        id: 'aw-ref-04',
        label: 'REF-04 Glitter Boots',
        group: 'refs',
        tone: 'cyan',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-02',
        branchId: 'aw-refs',
        metricHint: '13.4s · In analysis',
        description:
          'Dynamic profile-to-front angle swaps lifting the boot to showcase fringe swing.',
        heroImage: '/api/assets/f4.jpg',
      });
      addNode({
        id: 'aw-ref-07',
        label: 'REF-07 Gift Unwrap',
        group: 'refs',
        tone: 'cyan',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-02',
        branchId: 'aw-refs',
        metricHint: '13.6s · Top hook',
        description:
          'Curiosity hook: ribbon-wrapped boot hides the shaft until untied step-by-step.',
        heroImage: '/api/assets/f7.jpg',
      });
      addNode({
        id: 'aw-ref-08',
        label: 'REF-08 Western Motion',
        group: 'refs',
        tone: 'cyan',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-02',
        branchId: 'aw-refs',
        metricHint: '9.2s · Approved',
        description:
          'Continuous low-camera spin tracking the fluid cascade of suede fringes.',
        heroImage: '/api/assets/f8.jpg',
      });
      addNode({
        id: 'aw-ref-09',
        label: 'REF-09 Boot Confidence',
        group: 'refs',
        tone: 'cyan',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-02',
        branchId: 'aw-refs',
        metricHint: '9:16 · Posted',
        description:
          'Proprietary Alma West opening study pairing a bold first step with direct attitude.',
      });
      addNode({
        id: 'aw-leaf-916-cuts',
        label: '9:16 Organic Cuts',
        group: 'videos',
        tone: 'blue',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-02',
        branchId: 'aw-videos',
        metricHint: `${stats.videosPosted} cuts · 8–14s`,
        description:
          'Final native 9:16 vertical edits timed for high 3-second retention and replay loops.',
      });

      // 5. Cluster: Idea Bank (purple)
      addNode({
        id: 'aw-ideas',
        label: 'Idea Bank',
        group: 'ideas',
        tone: 'purple',
        brandId: brand.id,
        kind: 'branch',
        phaseId: 'phase-01',
        branchId: 'aw-ideas',
        metricHint: '8 creative axes · Hooks',
        description:
          'Combinatorial creative matrix crossing concepts, hooks, motion, framing, pacing, and audio.',
      });
      addNode({
        id: 'aw-leaf-unboxing-hook',
        label: 'Unboxing Hook',
        group: 'ideas',
        tone: 'purple',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-01',
        branchId: 'aw-ideas',
        metricHint: 'Priority hook · 3s hold',
        description:
          'Gift-wrapped reveal and tissue-paper pull-back triggering instant watch-time curiosity.',
      });
      addNode({
        id: 'aw-leaf-fringe-motion',
        label: 'Fringe Motion',
        group: 'ideas',
        tone: 'purple',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-01',
        branchId: 'aw-ideas',
        metricHint: 'Signature kinetic beat',
        description:
          'Slow-motion pivot, heel tap, and side stride choreographed to maximize suede fringe sway.',
      });
      addNode({
        id: 'aw-leaf-first-person-pov',
        label: 'First-Person POV',
        group: 'ideas',
        tone: 'purple',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-01',
        branchId: 'aw-ideas',
        metricHint: 'Native smartphone feel',
        description:
          'Top-down pull-on and mirror-check angles that feel like a friend filming before going out.',
      });
      addNode({
        id: 'aw-leaf-asmr-step',
        label: 'ASMR Step',
        group: 'ideas',
        tone: 'purple',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-01',
        branchId: 'aw-ideas',
        metricHint: 'Wood heel + suede audio',
        description:
          'Crisp boot-heel clicks on hardwood/gravel blended with soft suede brush acoustics.',
      });

      // 6. Cluster: Bio Link Funnel (blue)
      addNode({
        id: 'aw-bio',
        label: 'Bio Link Funnel',
        group: 'bio',
        tone: 'blue',
        brandId: brand.id,
        kind: 'branch',
        phaseId: 'phase-03',
        branchId: 'aw-bio',
        metricHint: `${formatNumber(stats.bioClicks)} clicks · ${stats.ctr}% CTR`,
        description:
          'Organic traffic bridge turning high-intent Reels viewers into warm Whop checkout visitors.',
        url: brand.siteUrl,
      });
      addNode({
        id: 'aw-leaf-instagram-reels',
        label: 'Instagram Reels',
        group: 'bio',
        tone: 'blue',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-03',
        branchId: 'aw-bio',
        metricHint: `${formatCompact(stats.instagramFollowers)} followers · IG`,
        description:
          'Primary organic discovery channel with pinned comment CTAs pointing to the bio link.',
        url: brand.instagramUrl,
      });
      addNode({
        id: 'aw-leaf-facebook-reels',
        label: 'Facebook Reels',
        group: 'bio',
        tone: 'blue',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-03',
        branchId: 'aw-bio',
        metricHint: `${formatCompact(fbEstimatedReach)} est. reach · FB`,
        description:
          'Cross-posted vertical distribution capturing high-converting US country/western demographics.',
        url: brand.facebookUrl,
      });
      addNode({
        id: 'aw-leaf-link-in-bio',
        label: 'Link in Bio',
        group: 'bio',
        tone: 'blue',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-03',
        branchId: 'aw-bio',
        metricHint: `${formatNumber(stats.bioClicks)} clicks · ${stats.ctr}% CTR`,
        description:
          'Direct single-destination bio link routing shoppers cleanly to the Brown & Black fringe boot offer.',
        url: brand.siteUrl,
      });

      // 7. Cluster: Whop Store (green)
      addNode({
        id: 'aw-whop',
        label: 'Whop Store',
        group: 'whop',
        tone: 'green',
        brandId: brand.id,
        kind: 'branch',
        phaseId: 'phase-04',
        branchId: 'aw-whop',
        metricHint: `${stats.whopSales} sales · ${formatCurrency(stats.revenue)}`,
        description:
          'Whop storefront, order telemetry, and scaling hub tracking revenue toward $100K.',
        url: brand.whopProductUrl,
      });
      addNode({
        id: 'aw-leaf-whop-checkout',
        label: 'Whop Checkout',
        group: 'whop',
        tone: 'green',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-04',
        branchId: 'aw-whop',
        metricHint: `${stats.whopSales} orders · $189–$215`,
        description:
          'Frictionless Whop checkout page syncing live payments and fulfillment receipts via API.',
        url: brand.whopProductUrl,
      });
      addNode({
        id: 'aw-leaf-goal-100k',
        label: 'Goal $100K',
        group: 'whop',
        tone: 'green',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-04',
        branchId: 'aw-whop',
        metricHint: `${formatCurrency(stats.revenue)} / ${formatCurrency(stats.revenueTarget, { compact: true })} (${revenuePct})`,
        description:
          'Primary North Star revenue milestone for Alma West on Whop.',
      });
      addNode({
        id: 'aw-leaf-goal-1m-views',
        label: 'Goal 1M Views',
        group: 'whop',
        tone: 'green',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-02',
        branchId: 'aw-videos',
        metricHint: `${formatCompact(stats.views)} / ${formatCompact(stats.viewsTarget)} (${viewsPct})`,
        description:
          'Organic top-of-funnel distribution target across Instagram and Facebook Reels.',
      });
      addNode({
        id: 'aw-leaf-2k-upscale',
        label: '2K Master Upscale',
        group: 'whop',
        tone: 'green',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-04',
        branchId: 'aw-videos',
        metricHint: 'Dreamina 2K · Winners',
        description:
          'High-resolution 2K finishing pass applied to winning creatives before scaling cadence.',
      });

      // 8. Cluster: AI Skills (purple)
      addNode({
        id: 'aw-skills',
        label: 'AI Skills',
        group: 'skills',
        tone: 'purple',
        brandId: brand.id,
        kind: 'branch',
        phaseId: 'phase-01',
        branchId: 'aw-skills',
        metricHint: '4 specialized skills',
        description:
          'Custom production skills preserving exact boot silhouette, suede texture, and natural motion.',
      });
      addNode({
        id: 'aw-skill-video',
        label: 'alma-west-video',
        group: 'skills',
        tone: 'purple',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-01',
        branchId: 'aw-skills',
        metricHint: 'Seedance · HappyWan · Muse',
        description:
          'Scene-by-scene video prompting workflow locking @Image1..5 product fidelity with @Video1..2 pacing.',
      });
      addNode({
        id: 'aw-skill-imagem',
        label: 'alma-west-imagem',
        group: 'skills',
        tone: 'purple',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-01',
        branchId: 'aw-skills',
        metricHint: 'Nano Banana · GPT Image',
        description:
          'Photorealistic still generation preserving exact fringe density, heel height, and western toe.',
      });
      addNode({
        id: 'aw-skill-frames',
        label: 'alma-west-frames',
        group: 'skills',
        tone: 'purple',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-01',
        branchId: 'aw-skills',
        metricHint: 'Start & end keyframes',
        description:
          'Keyframe continuity builder pairing studio photos with matched lighting and wardrobe anchors.',
      });
      addNode({
        id: 'aw-skill-edicao',
        label: 'alma-west-edicao-reels',
        group: 'skills',
        tone: 'purple',
        brandId: brand.id,
        kind: 'leaf',
        phaseId: 'phase-02',
        branchId: 'aw-skills',
        metricHint: '9:16 rhythm · Captions',
        description:
          'Reels assembly, hook pacing, natural audio sweetening, and export preparation.',
      });

      // --- Hierarchy Links (Hub -> Branches -> Leaves) ---
      const primaryBranches = [
        'aw-brand-icp',
        'aw-product',
        'aw-videos',
        'aw-ideas',
        'aw-bio',
        'aw-whop',
        'aw-skills',
      ];
      for (const branchId of primaryBranches) {
        addLink('alma-west', branchId, 'hierarchy');
      }

      addLink('aw-brand-icp', 'aw-leaf-logo', 'hierarchy');
      addLink('aw-brand-icp', 'aw-leaf-icp', 'hierarchy');
      addLink('aw-brand-icp', 'aw-leaf-editorial', 'hierarchy');

      addLink('aw-product', 'aw-leaf-brown-suede', 'hierarchy');
      addLink('aw-product', 'aw-leaf-black-suede', 'hierarchy');
      addLink('aw-product', 'aw-leaf-12-photos', 'hierarchy');
      addLink('aw-product', 'aw-leaf-fringe-craft', 'hierarchy');

      addLink('aw-videos', 'aw-ref-01', 'hierarchy');
      addLink('aw-videos', 'aw-ref-02', 'hierarchy');
      addLink('aw-videos', 'aw-ref-03', 'hierarchy');
      addLink('aw-videos', 'aw-ref-04', 'hierarchy');
      addLink('aw-videos', 'aw-ref-07', 'hierarchy');
      addLink('aw-videos', 'aw-ref-08', 'hierarchy');
      addLink('aw-videos', 'aw-ref-09', 'hierarchy');
      addLink('aw-videos', 'aw-leaf-916-cuts', 'hierarchy');

      addLink('aw-ideas', 'aw-leaf-unboxing-hook', 'hierarchy');
      addLink('aw-ideas', 'aw-leaf-fringe-motion', 'hierarchy');
      addLink('aw-ideas', 'aw-leaf-first-person-pov', 'hierarchy');
      addLink('aw-ideas', 'aw-leaf-asmr-step', 'hierarchy');

      addLink('aw-bio', 'aw-leaf-instagram-reels', 'hierarchy');
      addLink('aw-bio', 'aw-leaf-facebook-reels', 'hierarchy');
      addLink('aw-bio', 'aw-leaf-link-in-bio', 'hierarchy');

      addLink('aw-whop', 'aw-leaf-whop-checkout', 'hierarchy');
      addLink('aw-whop', 'aw-leaf-goal-100k', 'hierarchy');
      addLink('aw-whop', 'aw-leaf-goal-1m-views', 'hierarchy');
      addLink('aw-whop', 'aw-leaf-2k-upscale', 'hierarchy');

      addLink('aw-skills', 'aw-skill-video', 'hierarchy');
      addLink('aw-skills', 'aw-skill-imagem', 'hierarchy');
      addLink('aw-skills', 'aw-skill-frames', 'hierarchy');
      addLink('aw-skills', 'aw-skill-edicao', 'hierarchy');

      // --- True Obsidian Cross-Links (Backlinks across clusters) ---
      addLink('aw-product', 'aw-skill-imagem', 'crosslink');
      addLink('aw-leaf-12-photos', 'aw-skill-frames', 'crosslink');
      addLink('aw-ref-07', 'aw-leaf-unboxing-hook', 'crosslink');
      addLink('aw-ref-08', 'aw-leaf-fringe-motion', 'crosslink');
      addLink('aw-ref-09', 'aw-skill-video', 'crosslink');
      addLink('aw-leaf-916-cuts', 'aw-skill-edicao', 'crosslink');
      addLink('aw-leaf-logo', 'aw-leaf-editorial', 'crosslink');
      addLink('aw-leaf-fringe-craft', 'aw-leaf-fringe-motion', 'crosslink');
      addLink('aw-leaf-brown-suede', 'aw-leaf-12-photos', 'crosslink');
      addLink('aw-leaf-black-suede', 'aw-leaf-12-photos', 'crosslink');
      addLink('aw-leaf-icp', 'aw-ideas', 'crosslink');
      addLink('aw-ref-01', 'aw-leaf-first-person-pov', 'crosslink');
      addLink('aw-ref-03', 'aw-leaf-asmr-step', 'crosslink');
      addLink('aw-skill-frames', 'aw-skill-video', 'crosslink');
      addLink('aw-skill-video', 'aw-skill-edicao', 'crosslink');

      // --- Funnel Flow Links (Production -> Distribution -> Checkout -> Goals) ---
      addLink('aw-skill-edicao', 'aw-leaf-2k-upscale', 'funnel');
      addLink('aw-leaf-2k-upscale', 'aw-videos', 'funnel');
      addLink('aw-videos', 'aw-leaf-instagram-reels', 'funnel');
      addLink('aw-videos', 'aw-leaf-facebook-reels', 'funnel');
      addLink('aw-leaf-instagram-reels', 'aw-leaf-link-in-bio', 'funnel');
      addLink('aw-leaf-facebook-reels', 'aw-leaf-link-in-bio', 'funnel');
      addLink('aw-leaf-link-in-bio', 'aw-leaf-whop-checkout', 'funnel');
      addLink('aw-leaf-whop-checkout', 'aw-leaf-goal-100k', 'funnel');
      addLink('aw-videos', 'aw-leaf-goal-1m-views', 'funnel');

      // Dynamically include any user-added custom branches on Alma West
      for (const branch of brand.branches) {
        if (ALMA_WEST_BASE_BRANCH_IDS.has(branch.id)) continue;
        addNode({
          id: branch.id,
          label: branch.label,
          group: mapCategoryToNodeGroup(branch.category),
          tone: mapCategoryToDuotone(branch.category),
          brandId: brand.id,
          kind: 'branch',
          phaseId: branch.phaseId,
          branchId: branch.id,
          metricHint: branch.metricHint,
          description: branch.description,
          url: branch.url,
        });
        addLink('alma-west', branch.id, 'hierarchy');

        if (branch.items) {
          branch.items.forEach((item, idx) => {
            const leafId = `${branch.id}-item-${idx + 1}`;
            addNode({
              id: leafId,
              label: item.title,
              group: mapCategoryToNodeGroup(branch.category),
              tone: mapCategoryToDuotone(branch.category),
              brandId: brand.id,
              kind: 'leaf',
              phaseId: branch.phaseId,
              branchId: branch.id,
              metricHint: item.status,
              description: item.detail,
            });
            addLink(branch.id, leafId, 'hierarchy');
          });
        }
      }
      continue;
    }

    // --- Other Brands (Brand 02, Brand 03, and any user-created brand) ---
    const brandTone = mapAccentToDuotone(brand.tone);
    addNode({
      id: brand.id,
      label: brand.name,
      group: 'other-brand',
      tone: brandTone,
      brandId: brand.id,
      kind: 'brand-mini',
      phaseId: brand.phases[0]?.id,
      metricHint:
        stats.revenue > 0 || stats.views > 0
          ? `${formatCurrency(stats.revenue, { compact: true })} / ${formatCurrency(stats.revenueTarget, { compact: true })} · ${formatCompact(stats.views)} views`
          : `${brand.niche} · ${formatCurrency(stats.revenueTarget, { compact: true })} goal`,
      description: brand.tagline,
      logoImage: brand.logoImage,
      heroImage: brand.heroImage,
      url: brand.siteUrl,
    });

    let videosBranchId: string | undefined;
    let whopBranchId: string | undefined;
    let productBranchId: string | undefined;

    for (const branch of brand.branches) {
      const nodeId = branch.id;
      const metricHint =
        branch.category === 'videos'
          ? `${stats.videosPosted} videos · ${formatCompact(stats.views)} views`
          : branch.category === 'whop'
            ? `${formatCurrency(stats.revenue, { compact: true })} / ${formatCurrency(stats.revenueTarget, { compact: true })}`
            : branch.metricHint;

      const branchUrl =
        branch.url ??
        (branch.category === 'whop'
          ? brand.whopProductUrl
          : branch.category === 'bio'
            ? brand.siteUrl
            : branch.category === 'videos'
              ? brand.instagramUrl
              : undefined);

      addNode({
        id: nodeId,
        label: branch.label,
        group: mapCategoryToNodeGroup(branch.category),
        tone: mapCategoryToDuotone(branch.category),
        brandId: brand.id,
        kind: 'leaf',
        phaseId: branch.phaseId,
        branchId: branch.id,
        metricHint,
        description: branch.description,
        url: branchUrl,
      });
      addLink(brand.id, nodeId, 'hierarchy');

      if (branch.category === 'videos') videosBranchId = nodeId;
      if (branch.category === 'whop') whopBranchId = nodeId;
      if (branch.category === 'product') productBranchId = nodeId;
    }

    if (productBranchId && videosBranchId) {
      addLink(productBranchId, videosBranchId, 'crosslink');
    }
    if (videosBranchId && whopBranchId) {
      addLink(videosBranchId, whopBranchId, 'funnel');
    }
  }

  // Deduplicate links, ensure endpoints exist, and compute node degrees
  const seenLinks = new Set<string>();
  const links: ObsidianGraphLink[] = [];

  for (const link of rawLinks) {
    if (!nodeMap.has(link.source) || !nodeMap.has(link.target)) {
      continue;
    }
    const pairKey =
      link.kind === 'funnel'
        ? `${link.source}->${link.target}:funnel`
        : [link.source, link.target].sort().join('--') + `:${link.kind}`;
    if (seenLinks.has(pairKey)) {
      continue;
    }
    seenLinks.add(pairKey);
    links.push(link);

    const srcNode = nodeMap.get(link.source)!;
    const tgtNode = nodeMap.get(link.target)!;
    srcNode.degree = (srcNode.degree ?? 0) + 1;
    tgtNode.degree = (tgtNode.degree ?? 0) + 1;
  }

  return {
    nodes: Array.from(nodeMap.values()),
    links,
  };
}
