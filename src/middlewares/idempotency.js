const crypto = require('crypto');
const prisma = require('../lib/prisma');

const WINDOW_MS = 5 * 60 * 1000; // 5 minutos
const IN_PROGRESS_WAIT_MS = 12000;
const IN_PROGRESS_POLL_MS = 400;

function normalizePath(originalUrl) {
  return originalUrl.split('?')[0];
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractRequestId(req) {
  const header =
    req.get('Idempotency-Key') ||
    req.get('X-Idempotency-Key') ||
    req.get('X-Request-Id');
  if (header && String(header).trim()) return String(header).trim();

  const bodyId = req.body && req.body.requestId;
  if (bodyId && String(bodyId).trim()) return String(bodyId).trim();

  return null;
}

function bodyHashFor(req) {
  // Prefer client requestId so retries of the same logical operation match,
  // even if volatile fields (e.g. date) differ between taps.
  const requestId = extractRequestId(req);
  if (requestId) return `rid:${requestId}`;

  const body = { ...(req.body ?? {}) };
  delete body.requestId;
  return crypto.createHash('sha256').update(JSON.stringify(body)).digest('hex');
}

async function waitForCompleted(key) {
  const deadline = Date.now() + IN_PROGRESS_WAIT_MS;
  while (Date.now() < deadline) {
    await sleep(IN_PROGRESS_POLL_MS);
    const current = await prisma.idempotencyKey.findUnique({
      where: { userId_method_path_bodyHash: key },
    });
    if (!current) return null;
    if (current.response != null) return current;
  }
  return prisma.idempotencyKey.findUnique({
    where: { userId_method_path_bodyHash: key },
  });
}

// Middleware de idempotência para POST.
// Requisições duplicadas (mesmo usuário + requestId, ou mesmo corpo) dentro da janela
// retornam a mesma resposta sem executar o handler novamente.
async function idempotencyMiddleware(req, res, next) {
  if (req.method !== 'POST') return next();
  if (!req.user || !req.user.id) return next();

  const method = req.method;
  const path = normalizePath(req.originalUrl);
  const bodyHash = bodyHashFor(req);
  const key = { userId: req.user.id, method, path, bodyHash };

  try {
    const existing = await prisma.idempotencyKey.findUnique({
      where: { userId_method_path_bodyHash: key },
    });

    if (existing) {
      const isFresh = Date.now() - new Date(existing.createdAt).getTime() < WINDOW_MS;
      if (isFresh) {
        if (existing.response != null) {
          return res.status(existing.statusCode).json(existing.response);
        }

        // Original ainda processando — espera a resposta em vez de falhar de imediato.
        const completed = await waitForCompleted(key);
        if (completed && completed.response != null) {
          return res.status(completed.statusCode).json(completed.response);
        }
        return res.status(409).json({
          error: 'Requisição duplicada em andamento. Aguarde e tente novamente.',
        });
      }

      // Chave antiga: reutilizar o registro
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
      const completed = await waitForCompleted(key);
      if (completed && completed.response != null) {
        return res.status(completed.statusCode).json(completed.response);
      }
      return res.status(409).json({ error: 'Requisição duplicada detectada.' });
    }
    return next(err);
  }
}

function handleResponseCapture(req, res, next, record) {
  let statusCode = 200;
  const originalStatus = res.status.bind(res);
  const originalJson = res.json.bind(res);
  let capturePromise = Promise.resolve();

  res.status = (code) => {
    statusCode = code;
    return originalStatus(code);
  };

  res.json = (body) => {
    // Persiste a resposta antes de enviar, para que retries encontrem o cache.
    capturePromise = prisma.idempotencyKey
      .update({
        where: { id: record.id },
        data: { response: body, statusCode, completedAt: new Date() },
      })
      .catch((err) => console.error('Erro ao salvar resposta de idempotência:', err));

    return capturePromise.finally(() => originalJson(body));
  };

  return next();
}

module.exports = idempotencyMiddleware;
