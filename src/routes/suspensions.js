const express = require('express');
const prisma = require('../lib/prisma');
const { authMiddleware, adminMiddleware } = require('../middlewares/auth');
const idempotencyMiddleware = require('../middlewares/idempotency');

const router = express.Router();

// GET /suspensions
router.get('/', authMiddleware, async (req, res, next) => {
  try {
    const suspensions = await prisma.suspension.findMany({
      include: {
        player: { select: { id: true, fullName: true, nickname: true, category: true, jerseyNumber: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(suspensions);
  } catch (err) {
    next(err);
  }
});

// POST /suspensions
router.post('/', authMiddleware, idempotencyMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const { playerId, reason, debtAmount, reasonDetails } = req.body;
    if (!playerId || !reason) {
      return res.status(400).json({ error: 'Campos obrigatórios: playerId, reason' });
    }

    const player = await prisma.player.findUnique({ where: { id: playerId } });
    if (!player) return res.status(404).json({ error: 'Jogador não encontrado' });

    const existing = await prisma.suspension.findUnique({ where: { playerId } });
    if (existing) return res.status(409).json({ error: 'Jogador já está suspenso' });

    const suspension = await prisma.suspension.create({
      data: {
        playerId,
        reason,
        reasonDetails: typeof reasonDetails === 'string' && reasonDetails.trim() ? reasonDetails.trim() : null,
        debtAmount: debtAmount != null ? parseFloat(debtAmount) : null,
      },
      include: {
        player: { select: { id: true, fullName: true, nickname: true } },
      },
    });

    res.status(201).json(suspension);
  } catch (err) {
    next(err);
  }
});

// DELETE /suspensions/:id
router.delete('/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    await prisma.suspension.delete({ where: { id: req.params.id } });
    res.json({ message: 'Suspensão removida com sucesso' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
