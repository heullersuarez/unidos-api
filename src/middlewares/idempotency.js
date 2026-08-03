const crypto = require('crypto');
const prisma = require('../lib/prisma');

const WINDOW_MS = 5 * 60 * 1000; // 5 minutos

function normalizePath(originalUrl) {
  return originalUrl.split('?')[0];
}

// Middleware de idempotência para POST.
// Requisições duplicadas (mesmo usuário, método, rota e corpo) dentro da janela
// retornam a mesma resposta sem executar o handler novamente, evitando registros duplicados
// causados por retries de rede (ex: cold start no Railway).
async function idempotencyMiddleware(req, res, next) {
  if (req.method !== 'POST') return next();
  if (!req.user || !req.user.id) return next();

  const method = req.method;
  const path = normalizePath(req.originalUrl);
  const bodyHash = crypto
    .createHash('sha256')
    .update(JSON.stringify(req.body ?? {}))
    .digest('hex');

  const key = { userId: req.user.id, method, path, bodyHash };

  try {
    const existing = await prisma.idempotencyKey.findUnique({
      where: { userId_method_path_bodyHash: key },
    });

    if (existing) {
      const isFresh = Date.now() - new Date(existing.createdAt).getTime() < WINDOW_MS;
      if (isFresh) {
        if (existing.response) {
          return res.status(existing.statusCode).json(existing.response);
        }
        // Ainda em andamento (requisição original processando)
        return res.status(409).json({ error: 'Requisição duplicada em andamento. Aguarde e tente novamente.' });
      }
      // Chave antiga: reutilizar o registro em vez de criar novo (evita violação de unique)
      await prisma.idempotencyKey.update({
        where: { id: existing.id },
        data: { response: null, statusCode: 200, createdAt: new Date(), completedAt: null },
      });
      const record = { ...existing, response: null, completedAt: null };
      return handleResponseCapture(req, res, next, record);
    }

    const record = await prisma.idempotencyKey.create({ data: key });
    return handleResponseCapture(req, res, next, record);
  } catch (err) {
    if (err && err.code === 'P2002') {
      // Race: duas requisições idênticas simultâneas — a outra já criou a chave
      return res.status(409).json({ error: 'Requisição duplicada detectada.' });
    }
    return next(err);
  }
}

function handleResponseCapture(req, res, next, record) {
  let statusCode = 200;
  const originalStatus = res.status.bind(res);
  const originalJson = res.json.bind(res);

  res.status = (code) => {
    statusCode = code;
    return originalStatus(code);
  };

  res.json = (body) => {
    prisma.idempotencyKey
      .update({
        where: { id: record.id },
        data: { response: body, statusCode, completedAt: new Date() },
      })
      .catch((err) => console.error('Erro ao salvar resposta de idempotência:', err));
    return originalJson(body);
  };

  return next();
}

module.exports = idempotencyMiddleware;
