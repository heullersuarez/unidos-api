const express = require('express');
const prisma = require('../lib/prisma');
const { authMiddleware, adminMiddleware } = require('../middlewares/auth');

const router = express.Router();

// GET /quizzes
router.get('/', authMiddleware, async (req, res, next) => {
  try {
    const quizzes = await prisma.quiz.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(quizzes);
  } catch (err) {
    next(err);
  }
});

// GET /quizzes/active
router.get('/active', async (req, res, next) => {
  try {
    const quiz = await prisma.quiz.findFirst({ where: { isActive: true } });
    if (!quiz) return res.status(404).json({ error: 'Nenhum quiz ativo no momento' });
    res.json(quiz);
  } catch (err) {
    next(err);
  }
});

// POST /quizzes
router.post('/', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const { question, options, correctAnswer, isActive } = req.body;
    if (!question || !options || !correctAnswer) {
      return res.status(400).json({ error: 'Campos obrigatórios: question, options, correctAnswer' });
    }

    // If activating, deactivate all others
    if (isActive) {
      await prisma.quiz.updateMany({ data: { isActive: false } });
    }

    const quiz = await prisma.quiz.create({
      data: {
        question,
        options,
        correctAnswer,
        isActive: isActive || false,
      },
    });

    res.status(201).json(quiz);
  } catch (err) {
    next(err);
  }
});

// PUT /quizzes/:id
router.put('/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const { question, options, correctAnswer, isActive } = req.body;
    const data = {};
    if (question !== undefined) data.question = question;
    if (options !== undefined) data.options = options;
    if (correctAnswer !== undefined) data.correctAnswer = correctAnswer;
    if (isActive !== undefined) data.isActive = isActive;

    if (isActive) {
      await prisma.quiz.updateMany({ data: { isActive: false } });
    }

    const quiz = await prisma.quiz.update({
      where: { id: req.params.id },
      data,
    });
    res.json(quiz);
  } catch (err) {
    next(err);
  }
});

// DELETE /quizzes/:id
router.delete('/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    await prisma.quiz.delete({ where: { id: req.params.id } });
    res.json({ message: 'Quiz removido com sucesso' });
  } catch (err) {
    next(err);
  }
});

// PATCH /quizzes/:id/activate
router.patch('/:id/activate', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    await prisma.quiz.updateMany({ data: { isActive: false } });
    const quiz = await prisma.quiz.update({
      where: { id: req.params.id },
      data: { isActive: true },
    });
    res.json(quiz);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
