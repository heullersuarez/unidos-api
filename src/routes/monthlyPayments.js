const express = require('express');
const prisma = require('../lib/prisma');
const { authMiddleware, adminMiddleware } = require('../middlewares/auth');
const idempotencyMiddleware = require('../middlewares/idempotency');

const router = express.Router();

// GET /monthly-payments
router.get('/', authMiddleware, async (req, res, next) => {
  try {
    const { player_id, year, month, paid } = req.query;
    const where = {};
    if (player_id) where.playerId = player_id;
    if (year) where.year = parseInt(year);
    if (month) where.month = parseInt(month);
    if (paid !== undefined) where.paid = paid === 'true';

    const payments = await prisma.monthlyPayment.findMany({
      where,
      include: {
        player: { select: { id: true, fullName: true, nickname: true, category: true } },
      },
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
    });
    res.json(payments);
  } catch (err) {
    next(err);
  }
});

// GET /monthly-payments/summary
router.get('/summary', authMiddleware, async (req, res, next) => {
  try {
    const { year, month } = req.query;
    const where = {};
    if (year) where.year = parseInt(year);
    if (month) where.month = parseInt(month);

    const payments = await prisma.monthlyPayment.findMany({
      where,
      include: { player: { select: { id: true, fullName: true, nickname: true } } },
    });

    const total = payments.length;
    const paidCount = payments.filter((p) => p.paid).length;
    const unpaidCount = total - paidCount;
    const totalCollected = payments
      .filter((p) => p.paid)
      .reduce((sum, p) => sum + Number(p.amount), 0);

    const defaulters = payments
      .filter((p) => !p.paid)
      .map((p) => ({
        playerId: p.playerId,
        playerName: p.player.fullName,
        month: p.month,
        year: p.year,
        amount: p.amount,
      }));

    res.json({ total, paidCount, unpaidCount, totalCollected, defaulters });
  } catch (err) {
    next(err);
  }
});

// POST /monthly-payments
router.post('/', authMiddleware, idempotencyMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const { playerId, month, year, amount } = req.body;
    if (!playerId || !month || !year || amount === undefined) {
      return res.status(400).json({ error: 'playerId, month, year e amount são obrigatórios' });
    }

    const player = await prisma.player.findUnique({
      where: { id: playerId },
      select: { id: true, isAdmin: true, adminType: true },
    });

    if (!player) {
      return res.status(404).json({ error: 'Jogador não encontrado' });
    }

    if (player.isAdmin && player.adminType === 'principal') {
      return res.status(400).json({ error: 'Administrador principal é isento de mensalidade.' });
    }

    const payment = await prisma.monthlyPayment.create({
      data: {
        playerId,
        month: parseInt(month),
        year: parseInt(year),
        amount: parseFloat(amount),
        paid: false,
      },
    });
    res.status(201).json(payment);
  } catch (err) {
    next(err);
  }
});

// PATCH /monthly-payments/:id/pay
router.patch('/:id/pay', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const payment = await prisma.monthlyPayment.findUnique({
      where: { id: req.params.id },
      include: { player: true },
    });
    if (!payment) return res.status(404).json({ error: 'Mensalidade não encontrada' });
    if (payment.paid) return res.status(400).json({ error: 'Mensalidade já está paga' });
    if (payment.player.isAdmin && payment.player.adminType === 'principal') {
      return res.status(400).json({ error: 'Administrador principal é isento de mensalidade.' });
    }

    // Create financial transaction
    const transaction = await prisma.financialTransaction.create({
      data: {
        type: 'income',
        category: 'monthly_fee',
        amount: payment.amount,
        description: `Mensalidade ${payment.month}/${payment.year} - ${payment.player.fullName}`,
        playerId: payment.playerId,
        date: new Date(),
        status: 'finished',
      },
    });

    const updated = await prisma.monthlyPayment.update({
      where: { id: req.params.id },
      data: {
        paid: true,
        paidAt: new Date(),
        financialTransactionId: transaction.id,
      },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// PATCH /monthly-payments/:id/unpay
router.patch('/:id/unpay', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const payment = await prisma.monthlyPayment.findUnique({ where: { id: req.params.id } });
    if (!payment) return res.status(404).json({ error: 'Mensalidade não encontrada' });
    if (!payment.paid) return res.status(400).json({ error: 'Mensalidade não está paga' });

    // Remove linked financial transaction
    if (payment.financialTransactionId) {
      await prisma.monthlyPayment.update({
        where: { id: req.params.id },
        data: { financialTransactionId: null },
      });
      await prisma.financialTransaction.delete({ where: { id: payment.financialTransactionId } });
    }

    const updated = await prisma.monthlyPayment.update({
      where: { id: req.params.id },
      data: { paid: false, paidAt: null },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
