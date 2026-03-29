const express = require('express');
const prisma = require('../lib/prisma');
const { authMiddleware, adminMiddleware } = require('../middlewares/auth');

const router = express.Router();

// GET /player-trophies
router.get('/', authMiddleware, async (req, res, next) => {
  try {
    const { player_id } = req.query;
    const where = {};
    if (player_id) where.playerId = player_id;

    const playerTrophies = await prisma.playerTrophy.findMany({
      where,
      include: {
        trophy: true,
        player: { select: { id: true, fullName: true, nickname: true } },
      },
    });
    res.json(playerTrophies);
  } catch (err) {
    next(err);
  }
});

// PUT /player-trophies — upsert by player+trophy
router.put('/', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const { playerId, trophyId, quantity } = req.body;
    if (!playerId || !trophyId || quantity == null) {
      return res.status(400).json({ error: 'Campos obrigatórios: playerId, trophyId, quantity' });
    }

    const qty = parseInt(quantity);

    // If quantity is 0, remove the record
    if (qty === 0) {
      await prisma.playerTrophy.deleteMany({
        where: { playerId, trophyId },
      });
      return res.json({ message: 'Troféu removido do jogador' });
    }

    if (qty < 1) {
      return res.status(400).json({ error: 'Quantidade deve ser >= 0' });
    }

    const playerTrophy = await prisma.playerTrophy.upsert({
      where: { playerId_trophyId: { playerId, trophyId } },
      update: { quantity: qty },
      create: { playerId, trophyId, quantity: qty },
      include: { trophy: true },
    });

    res.json(playerTrophy);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
