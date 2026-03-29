const express = require('express');
const prisma = require('../lib/prisma');
const { authMiddleware, adminMiddleware } = require('../middlewares/auth');

const router = express.Router();

// GET /trophies
router.get('/', authMiddleware, async (req, res, next) => {
  try {
    const trophies = await prisma.trophy.findMany({ orderBy: { name: 'asc' } });
    res.json(trophies);
  } catch (err) {
    next(err);
  }
});

// POST /trophies
router.post('/', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const { name, imageUrl, hasPoints, points } = req.body;
    if (!name) return res.status(400).json({ error: 'Nome é obrigatório' });

    const trophy = await prisma.trophy.create({
      data: {
        name,
        imageUrl: imageUrl || null,
        hasPoints: hasPoints || false,
        points: points || 0,
      },
    });

    res.status(201).json(trophy);
  } catch (err) {
    next(err);
  }
});

// PUT /trophies/:id
router.put('/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const { name, imageUrl, hasPoints, points } = req.body;
    const data = {};
    if (name !== undefined) data.name = name;
    if (imageUrl !== undefined) data.imageUrl = imageUrl;
    if (hasPoints !== undefined) data.hasPoints = hasPoints;
    if (points !== undefined) data.points = points;

    const trophy = await prisma.trophy.update({
      where: { id: req.params.id },
      data,
    });
    res.json(trophy);
  } catch (err) {
    next(err);
  }
});

// DELETE /trophies/:id
router.delete('/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    await prisma.trophy.delete({ where: { id: req.params.id } });
    res.json({ message: 'Troféu removido com sucesso' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

module.exports = router;
