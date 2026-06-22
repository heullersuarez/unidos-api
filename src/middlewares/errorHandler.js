// Human-readable labels for known Prisma unique-constraint fields.
const FIELD_LABELS = {
  cpf: 'CPF',
  jerseyNumber: 'número da camisa',
  phoneNumber: 'número de telefone',
  email: 'e-mail',
  nickname: 'apelido',
};

// Prisma error codes that map to a 400 Bad Request.
const PRISMA_BAD_REQUEST_CODES = new Set(['P2000', 'P2005', 'P2006', 'P2007', 'P2011', 'P2012']);

// Prisma error codes that indicate a database connectivity problem.
const PRISMA_CONNECTION_CODES = new Set(['P1001', 'P1002', 'P1008', 'P1009', 'P1010', 'P1017']);

function buildP2002Message(err) {
  const fields = err.meta?.target;
  if (!Array.isArray(fields) || fields.length === 0) {
    return 'Registro duplicado';
  }

  const labels = fields.map((f) => FIELD_LABELS[f] || f);

  if (labels.length === 1) {
    return `${labels[0].charAt(0).toUpperCase() + labels[0].slice(1)} já está em uso`;
  }

  const last = labels.pop();
  return `${labels.join(', ')} e ${last} já estão em uso`;
}

function errorHandler(err, req, res, _next) {
  // Structured log with request context to aid debugging.
  console.error({
    message: err.message,
    code: err.code,
    meta: err.meta,
    status: err.status,
    method: req.method,
    path: req.path,
    body: req.body,
    stack: err.stack,
  });

  // --- Prisma-specific errors ---

  // Unique constraint violation (e.g. duplicate CPF or jersey number).
  if (err.code === 'P2002') {
    return res.status(409).json({
      error: buildP2002Message(err),
      fields: err.meta?.target,
    });
  }

  // Record not found (e.g. update/delete on a non-existent row).
  if (err.code === 'P2025') {
    const cause = err.meta?.cause;
    return res.status(404).json({
      error: cause ? `Registro não encontrado: ${cause}` : 'Registro não encontrado',
    });
  }

  // Foreign key constraint failure.
  if (err.code === 'P2003') {
    const field = err.meta?.field_name || err.meta?.fieldName;
    return res.status(409).json({
      error: field
        ? `Violação de chave estrangeira no campo: ${field}`
        : 'Violação de integridade referencial',
    });
  }

  // Data validation / null-constraint errors from Prisma.
  if (PRISMA_BAD_REQUEST_CODES.has(err.code)) {
    return res.status(400).json({
      error: err.message || 'Dados inválidos',
    });
  }

  // Database connectivity errors.
  if (PRISMA_CONNECTION_CODES.has(err.code)) {
    return res.status(503).json({
      error: 'Serviço de banco de dados indisponível. Tente novamente em instantes.',
    });
  }

  // --- Application-level errors (thrown with err.status) ---
  if (err.status) {
    return res.status(err.status).json({ error: err.message });
  }

  // --- Fallback ---
  res.status(500).json({ error: err.message || 'Erro interno do servidor' });
}

module.exports = errorHandler;

