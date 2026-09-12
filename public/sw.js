/**
 * Service worker do iPlanner, escrito à mão.
 *
 * O app é local-first: o planner inteiro vive no IndexedDB do aparelho, e não há
 * servidor para consultar. Falta só o casco — HTML, JS e CSS — estar disponível
 * sem rede, para abrir a semana no ônibus ou no avião como se abre um caderno.
 *
 * A versão vem da query da própria URL de registro (/sw.js?v=1.2.3), posta por
 * src/componentes/sistema/registrar-service-worker.tsx a partir de src/lib/versao.ts.
 * Assim o nome do cache é carimbado com a versão do build sem que este arquivo
 * precise ser editado a cada publicação, e o deploy novo nunca serve arquivo
 * velho: outro nome de cache, e o antigo é apagado no activate.
 */

const VERSAO = new URL(self.location.href).searchParams.get("v") || "dev";
const CACHE = `iplanner-${VERSAO}`;
const PREFIXO_CACHE = "iplanner-";

// Guardar a raiz já no install garante uma página para mostrar offline mesmo que
// o usuário nunca tenha aberto aquela rota específica antes.
const ESSENCIAIS = ["/"];

const PAGINA_OFFLINE = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>iPlanner — sem conexão</title>
<style>
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center;
         background:#333F50; color:#fff; font-family: system-ui, sans-serif; text-align:center; padding:24px; }
  p { max-width:28rem; line-height:1.5; opacity:.85 }
</style>
</head>
<body>
  <div>
    <h1>Sem conexão</h1>
    <p>Esta parte do iPlanner ainda não foi guardada no aparelho. Volte quando houver internet — o que você já escreveu continua salvo aqui.</p>
  </div>
</body>
</html>`;

function respostaOffline() {
  return new Response(PAGINA_OFFLINE, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ESSENCIAIS))
      // Se a raiz não puder ser buscada agora, o worker ainda serve: o cache se
      // preenche sozinho na navegação seguinte.
      .catch(() => undefined),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((chaves) =>
        Promise.all(
          chaves
            .filter((chave) => chave.startsWith(PREFIXO_CACHE) && chave !== CACHE)
            .map((chave) => caches.delete(chave)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function guardar(requisicao, resposta) {
  const cache = await caches.open(CACHE);
  await cache.put(requisicao, resposta);
}

// Navegação: rede primeiro. O HTML do Next muda a cada deploy, então servir a
// cópia guardada quando há rede seria entregar um app velho de propósito.
async function redePrimeiro(requisicao) {
  try {
    const resposta = await fetch(requisicao);
    if (resposta.ok) void guardar(requisicao, resposta.clone());
    return resposta;
  } catch {
    const guardada = await caches.match(requisicao);
    if (guardada) return guardada;
    const raiz = await caches.match("/");
    if (raiz) return raiz;
    return respostaOffline();
  }
}

// Estáticos do Next: o nome do arquivo já contém o hash do conteúdo, então o que
// está no cache nunca está errado — pode ir direto, sem esperar a rede.
async function cachePrimeiro(requisicao) {
  const guardada = await caches.match(requisicao);
  if (guardada) return guardada;

  const resposta = await fetch(requisicao);
  if (resposta.ok) void guardar(requisicao, resposta.clone());
  return resposta;
}

self.addEventListener("fetch", (evento) => {
  const requisicao = evento.request;
  if (requisicao.method !== "GET") return;

  const url = new URL(requisicao.url);
  if (url.origin !== self.location.origin) return;

  // Nunca guardar /api/versao: é justamente essa rota que precisa dizer a
  // verdade sobre o deploy atual para o verificador de versão funcionar.
  if (url.pathname === "/api/versao") return;

  if (requisicao.mode === "navigate") {
    evento.respondWith(redePrimeiro(requisicao));
    return;
  }

  if (url.pathname.startsWith("/_next/static")) {
    evento.respondWith(cachePrimeiro(requisicao));
  }
});
