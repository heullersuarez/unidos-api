const express = require('express');
const prisma = require('../lib/prisma');
const { authMiddleware, adminMiddleware } = require('../middlewares/auth');

const router = express.Router();

// GET /settings
router.get('/', authMiddleware, async (req, res, next) => {
  try {
    let settings = await prisma.settings.findFirst();
    if (!settings) {
      settings = await prisma.settings.create({ data: {} });
    }
    res.json(settings);
  } catch (err) {
    next(err);
  }
});

// PUT /settings
router.put('/', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const {
      monthlyFeeAmount, cardYellow, cardSecondYellow, cardRed,
      pointsPresence, pointsWin, pointsDraw, pointsGoal,
      pointsOwnGoal, pointsYellowCard, pointsSecondYellow,
      pointsRedCard, pointsManOfMatch, pointsMonthlyPayment, pointsQuiz,
      rankingEffectiveDate,
    } = req.body;

    const data = {};
    if (monthlyFeeAmount !== undefined) data.monthlyFeeAmount = parseFloat(monthlyFeeAmount);
    if (cardYellow !== undefined) data.cardYellow = parseFloat(cardYellow);
    if (cardSecondYellow !== undefined) data.cardSecondYellow = parseFloat(cardSecondYellow);
    if (cardRed !== undefined) data.cardRed = parseFloat(cardRed);
    if (pointsPresence !== undefined) data.pointsPresence = parseInt(pointsPresence);
    if (pointsWin !== undefined) data.pointsWin = parseInt(pointsWin);
    if (pointsDraw !== undefined) data.pointsDraw = parseInt(pointsDraw);
    if (pointsGoal !== undefined) data.pointsGoal = parseInt(pointsGoal);
    if (pointsOwnGoal !== undefined) data.pointsOwnGoal = parseInt(pointsOwnGoal);
    if (pointsYellowCard !== undefined) data.pointsYellowCard = parseInt(pointsYellowCard);
    if (pointsSecondYellow !== undefined) data.pointsSecondYellow = parseInt(pointsSecondYellow);
    if (pointsRedCard !== undefined) data.pointsRedCard = parseInt(pointsRedCard);
    if (pointsManOfMatch !== undefined) data.pointsManOfMatch = parseInt(pointsManOfMatch);
    if (pointsMonthlyPayment !== undefined) data.pointsMonthlyPayment = parseInt(pointsMonthlyPayment);
    if (pointsQuiz !== undefined) data.pointsQuiz = parseInt(pointsQuiz);
    if (rankingEffectiveDate !== undefined) data.rankingEffectiveDate = rankingEffectiveDate ? new Date(rankingEffectiveDate) : null;

    // Upsert settings (id=1)
    const settings = await prisma.settings.upsert({
      where: { id: 1 },
      update: data,
      create: { ...data, id: 1 },
    });

    // If monthly fee changed, update all unpaid monthly payments from current month onward
    if (monthlyFeeAmount !== undefined) {
      const now = new Date();
      const currentMonth = now.getMonth() + 1;
      const currentYear = now.getFullYear();

      await prisma.monthlyPayment.updateMany({
        where: {
          paid: false,
          player: {
            NOT: {
              isAdmin: true,
              adminType: 'principal',
            },
          },
          OR: [
            { year: { gt: currentYear } },
            { year: currentYear, month: { gte: currentMonth } },
          ],
        },
        data: { amount: parseFloat(monthlyFeeAmount) },
      });
    }

    res.json(settings);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
