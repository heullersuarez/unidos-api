const express = require('express');
const prisma = require('../lib/prisma');
const { authMiddleware, adminMiddleware } = require('../middlewares/auth');
const idempotencyMiddleware = require('../middlewares/idempotency');

const router = express.Router();

// GET /financial/transactions
router.get('/transactions', authMiddleware, async (req, res, next) => {
  try {
    const { type, category, startDate, endDate } = req.query;
    const where = {};
    if (type) where.type = type;
    if (category) where.category = category;
    if (startDate || endDate) {
      where.date = {};
      if (startDate) where.date.gte = new Date(startDate);
      if (endDate) where.date.lte = new Date(endDate);
    }

    const transactions = await prisma.financialTransaction.findMany({
      where,
      include: { player: { select: { id: true, fullName: true, nickname: true } } },
      orderBy: { date: 'desc' },
    });
    res.json(transactions);
  } catch (err) {
    next(err);
  }
});

// GET /financial/summary
router.get('/summary', authMiddleware, async (req, res, next) => {
  try {
    const incomeAgg = await prisma.financialTransaction.aggregate({
      where: { type: 'income', status: 'finished' },
      _sum: { amount: true },
    });
    const expenseAgg = await prisma.financialTransaction.aggregate({
      where: { type: 'expense', status: 'finished' },
      _sum: { amount: true },
    });

    const totalIncome = Number(incomeAgg._sum.amount || 0);
    const totalExpense = Number(expenseAgg._sum.amount || 0);

    res.json({
      totalIncome,
      totalExpense,
      balance: totalIncome - totalExpense,
    });
  } catch (err) {
    next(err);
  }
});

// POST /financial/transactions
router.post('/transactions', authMiddleware, idempotencyMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const { type, category, amount, description, playerId, date, status } = req.body;

    if (!type || !category || !amount || !date) {
      return res.status(400).json({ error: 'Campos obrigatórios: type, category, amount, date' });
    }

    if (category === 'monthly_fee') {
      return res.status(400).json({ error: 'Mensalidades são geradas automaticamente. Use a rota de monthly-payments.' });
    }

    if (parseFloat(amount) <= 0) {
      return res.status(400).json({ error: 'Valor deve ser maior que zero' });
    }

    const transaction = await prisma.financialTransaction.create({
      data: {
        type,
        category,
        amount: parseFloat(amount),
        description: description || null,
        playerId: playerId || null,
        date: new Date(date),
        status: status || 'finished',
      },
    });

    res.status(201).json({
      ...transaction,
      amount: Number(transaction.amount),
    });
  } catch (err) {
    next(err);
  }
});

// PUT /financial/transactions/:id
router.put('/transactions/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const { type, category, amount, description, playerId, date, status } = req.body;

    if (category === 'monthly_fee') {
      return res.status(400).json({ error: 'Transações de mensalidade não podem ser editadas diretamente' });
    }

    const data = {};
    if (type !== undefined) data.type = type;
    if (category !== undefined) data.category = category;
    if (amount !== undefined) {
      if (parseFloat(amount) <= 0) {
        return res.status(400).json({ error: 'Valor deve ser maior que zero' });
      }
      data.amount = parseFloat(amount);
    }
    if (description !== undefined) data.description = description;
    if (playerId !== undefined) data.playerId = playerId;
    if (date !== undefined) data.date = new Date(date);
    if (status !== undefined) data.status = status;

    const transaction = await prisma.financialTransaction.update({
      where: { id: req.params.id },
      data,
    });

    res.json(transaction);
  } catch (err) {
    next(err);
  }
});

// DELETE /financial/transactions/:id
router.delete('/transactions/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    await prisma.financialTransaction.delete({ where: { id: req.params.id } });
    res.json({ message: 'Transação removida com sucesso' });
  } catch (err) {
    // Já removida (retry / resposta perdida) — trata como sucesso
    if (err && err.code === 'P2025') {
      return res.json({ message: 'Transação já removida' });
    }
    next(err);
  }
});

module.exports = router;
