const express = require('express');
const prisma = require('../lib/prisma');
const { authMiddleware, adminMiddleware } = require('../middlewares/auth');
const idempotencyMiddleware = require('../middlewares/idempotency');

const router = express.Router();

// GET /quizzes
router.get('/', authMiddleware, async (req, res, next) => {
  try {
    const quizzes = await prisma.quiz.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        answers: {
          include: {
            player: {
              select: {
                id: true,
                fullName: true,
                nickname: true,
              },
            },
          },
        },
      },
    });

    const quizzesWithStats = quizzes.map((quiz) => {
      const correctAnswers = quiz.answers.filter((answer) => answer.isCorrect);
      const wrongAnswers = quiz.answers.filter((answer) => !answer.isCorrect);

      return {
        ...quiz,
        totalInteractions: quiz.answers.length,
        correctInteractions: correctAnswers.length,
        wrongInteractions: wrongAnswers.length,
        correctPlayers: correctAnswers.map((answer) => ({
          id: answer.player.id,
          name: answer.player.nickname || answer.player.fullName,
        })),
        wrongPlayers: wrongAnswers.map((answer) => ({
          id: answer.player.id,
          name: answer.player.nickname || answer.player.fullName,
        })),
      };
    });

    res.json(quizzesWithStats);
  } catch (err) {
    next(err);
  }
});

// GET /quizzes/active
router.get('/active', authMiddleware, async (req, res, next) => {
  try {
    const quiz = await prisma.quiz.findFirst({ where: { isActive: true, isDeleted: false } });
    if (!quiz) return res.status(404).json({ error: 'Nenhum quiz ativo no momento' });

    const existingAnswer = await prisma.quizAnswer.findUnique({
      where: {
        quizId_playerId: {
          quizId: quiz.id,
          playerId: req.user.id,
        },
      },
    });

    if (existingAnswer) {
      return res.status(404).json({ error: 'Você já respondeu o quiz ativo' });
    }

    res.json(quiz);
  } catch (err) {
    next(err);
  }
});

// POST /quizzes/:id/answer
router.post('/:id/answer', authMiddleware, idempotencyMiddleware, async (req, res, next) => {
  try {
    const { selectedAnswer } = req.body;
    if (!selectedAnswer || typeof selectedAnswer !== 'string') {
      return res.status(400).json({ error: 'Campo obrigatório: selectedAnswer' });
    }

    const quiz = await prisma.quiz.findUnique({ where: { id: req.params.id } });
    if (!quiz) {
      return res.status(404).json({ error: 'Quiz não encontrado' });
    }
    if (quiz.isDeleted) {
      return res.status(400).json({ error: 'Este quiz foi excluído' });
    }
    if (!quiz.isActive) {
      return res.status(400).json({ error: 'Este quiz não está ativo para receber respostas' });
    }

    const options = Array.isArray(quiz.options) ? quiz.options : [];
    if (!options.includes(selectedAnswer)) {
      return res.status(400).json({ error: 'Resposta selecionada inválida para este quiz' });
    }

    const existingAnswer = await prisma.quizAnswer.findUnique({
      where: {
        quizId_playerId: {
          quizId: quiz.id,
          playerId: req.user.id,
        },
      },
    });
    if (existingAnswer) {
      return res.status(409).json({ error: 'Você já respondeu este quiz' });
    }

    const isCorrect = selectedAnswer === quiz.correctAnswer;
    const answer = await prisma.quizAnswer.create({
      data: {
        quizId: quiz.id,
        playerId: req.user.id,
        selectedAnswer,
        isCorrect,
      },
    });

    res.status(201).json({
      id: answer.id,
      quizId: answer.quizId,
      playerId: answer.playerId,
      selectedAnswer: answer.selectedAnswer,
      isCorrect: answer.isCorrect,
      createdAt: answer.createdAt,
    });
  } catch (err) {
    next(err);
  }
});

// POST /quizzes
router.post('/', authMiddleware, idempotencyMiddleware, adminMiddleware, async (req, res, next) => {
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
        hasBeenActivated: isActive || false,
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
    const currentQuiz = await prisma.quiz.findUnique({ where: { id: req.params.id } });
    if (!currentQuiz) {
      return res.status(404).json({ error: 'Quiz não encontrado' });
    }
    if (currentQuiz.isDeleted) {
      return res.status(400).json({ error: 'Este quiz foi excluído e não pode ser alterado' });
    }

    if (isActive === true && currentQuiz.hasBeenActivated) {
      return res.status(409).json({ error: 'Este quiz já foi ativado anteriormente e não pode ser reativado' });
    }

    const data = {};
    if (question !== undefined) data.question = question;
    if (options !== undefined) data.options = options;
    if (correctAnswer !== undefined) data.correctAnswer = correctAnswer;
    if (isActive !== undefined) data.isActive = isActive;
    if (isActive === true) data.hasBeenActivated = true;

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
    const quiz = await prisma.quiz.findUnique({ where: { id: req.params.id } });
    if (!quiz) {
      return res.status(404).json({ error: 'Quiz não encontrado' });
    }
    if (quiz.isDeleted) {
      return res.status(400).json({ error: 'Quiz já está excluído' });
    }

    await prisma.$transaction([
      prisma.quizAnswer.updateMany({
        where: { quizId: req.params.id },
        data: { isInvalidated: true, invalidatedAt: new Date() },
      }),
      prisma.quiz.update({
        where: { id: req.params.id },
        data: {
          isDeleted: true,
          deletedAt: new Date(),
          isActive: false,
          hasBeenActivated: true,
        },
      }),
    ]);

    res.json({ message: 'Quiz removido com sucesso' });
  } catch (err) {
    next(err);
  }
});

// PATCH /quizzes/:id/activate
router.patch('/:id/activate', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const quizToActivate = await prisma.quiz.findUnique({ where: { id: req.params.id } });
    if (!quizToActivate) {
      return res.status(404).json({ error: 'Quiz não encontrado' });
    }
    if (quizToActivate.isDeleted) {
      return res.status(400).json({ error: 'Este quiz foi excluído e não pode ser ativado' });
    }
    if (quizToActivate.hasBeenActivated) {
      return res.status(409).json({ error: 'Este quiz já foi ativado anteriormente e não pode ser reativado' });
    }

    await prisma.quiz.updateMany({ data: { isActive: false }, where: { isDeleted: false } });
    const quiz = await prisma.quiz.update({
      where: { id: req.params.id },
      data: { isActive: true, hasBeenActivated: true },
    });
    res.json(quiz);
  } catch (err) {
    next(err);
  }
});

// PATCH /quizzes/:id/finalize
router.patch('/:id/finalize', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const quiz = await prisma.quiz.findUnique({ where: { id: req.params.id } });
    if (!quiz) {
      return res.status(404).json({ error: 'Quiz não encontrado' });
    }
    if (quiz.isDeleted) {
      return res.status(400).json({ error: 'Este quiz foi excluído e não pode ser finalizado' });
    }
    if (!quiz.isActive) {
      return res.status(400).json({ error: 'Somente quizzes ativos podem ser finalizados' });
    }

    const finalizedQuiz = await prisma.quiz.update({
      where: { id: req.params.id },
      data: { isActive: false, hasBeenActivated: true },
    });

    res.json(finalizedQuiz);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
