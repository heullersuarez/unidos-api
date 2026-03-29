function errorHandler(err, req, res, _next) {
  console.error(err);
  if (err.code === 'P2002') {
    return res.status(409).json({ error: 'Registro duplicado', fields: err.meta?.target });
  }
  if (err.code === 'P2025') {
    return res.status(404).json({ error: 'Registro não encontrado' });
  }
  res.status(err.status || 500).json({ error: err.message || 'Erro interno do servidor' });
}

module.exports = errorHandler;
