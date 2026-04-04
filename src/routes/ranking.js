const express = require('express');
const prisma = require('../lib/prisma');
const { authMiddleware } = require('../middlewares/auth');

const router = express.Router();

// Hard-coded default points for matches before ranking_effective_date
const DEFAULT_POINTS = {
  pointsPresence: 3,
  pointsWin: 3,
  pointsDraw: 1,
  pointsGoal: 1,
  pointsOwnGoal: -1,
  pointsYellowCard: -1,
  pointsSecondYellow: -3,
  pointsRedCard: -2,
  pointsManOfMatch: 5,
  pointsMonthlyPayment: 5,
  pointsQuiz: 0,
};

// GET /ranking
router.get('/', authMiddleware, async (req, res, next) => {
  try {
    const { category } = req.query;

    const settings = await prisma.settings.findFirst();
    const effectiveDate = settings?.rankingEffectiveDate;

    // Get all non-suspended players
    const playerWhere = { suspensions: { none: {} } };
    if (category) playerWhere.category = category;

    const players = await prisma.player.findMany({
      where: playerWhere,
      select: {
        id: true,
        fullName: true,
        nickname: true,
        category: true,
        jerseyNumber: true,
        profilePhoto: true,
      },
    });

    const playerIds = players.map((p) => p.id);

    // Get all match data
    const matchPlayers = await prisma.matchPlayer.findMany({
      where: { playerId: { in: playerIds } },
      include: { match: true },
    });

    // Get monthly payment data
    const monthlyPayments = await prisma.monthlyPayment.findMany({
      where: { playerId: { in: playerIds }, paid: true },
    });

    // Get player trophies
    const playerTrophies = await prisma.playerTrophy.findMany({
      where: { playerId: { in: playerIds } },
      include: { trophy: true },
    });

    const correctQuizAnswers = await prisma.quizAnswer.findMany({
      where: {
        playerId: { in: playerIds },
        isCorrect: true,
        isInvalidated: false,
        quiz: { isDeleted: false },
      },
      select: { playerId: true },
    });

    // Build ranking
    const ranking = players.map((player) => {
      const pMatchPlayers = matchPlayers.filter((mp) => mp.playerId === player.id);
      const pPayments = monthlyPayments.filter((mp) => mp.playerId === player.id);
      const pTrophies = playerTrophies.filter((pt) => pt.playerId === player.id);
      const pCorrectQuizAnswers = correctQuizAnswers.filter((qa) => qa.playerId === player.id);

      let totalPoints = 0;

      // Points from matches
      for (const mp of pMatchPlayers) {
        const matchDate = new Date(mp.match.date);
        const pts = effectiveDate && matchDate < new Date(effectiveDate) ? DEFAULT_POINTS : settings || DEFAULT_POINTS;

        // Presence
        totalPoints += pts.pointsPresence;

        // Result
        const isTeam1 = mp.team === 'team1';
        const result = mp.match.result;
        const playerWon = (isTeam1 && result === 'win') || (!isTeam1 && result === 'loss');
        const playerDrew = result === 'draw';
        if (playerWon) totalPoints += pts.pointsWin;
        else if (playerDrew) totalPoints += pts.pointsDraw;

        // Goals
        totalPoints += mp.goals * pts.pointsGoal;
        totalPoints += mp.ownGoals * pts.pointsOwnGoal;

        // Cards — second_yellow replaces yellow for scoring
        if (mp.secondYellowCard) {
          totalPoints += pts.pointsSecondYellow;
        } else if (mp.yellowCard) {
          totalPoints += pts.pointsYellowCard;
        }
        if (mp.redCard) {
          totalPoints += pts.pointsRedCard;
        }

        // Man of the match
        if (mp.match.manOfTheMatchId === player.id) {
          totalPoints += pts.pointsManOfMatch;
        }
      }

      // Monthly payments points
      const paymentPts = settings ? settings.pointsMonthlyPayment : DEFAULT_POINTS.pointsMonthlyPayment;
      totalPoints += pPayments.length * paymentPts;

      // Quiz points (only valid correct answers)
      const quizPts = settings ? settings.pointsQuiz : DEFAULT_POINTS.pointsQuiz;
      totalPoints += pCorrectQuizAnswers.length * quizPts;

      // Trophy points
      for (const pt of pTrophies) {
        if (pt.trophy.hasPoints) {
          totalPoints += pt.trophy.points * pt.quantity;
        }
      }

      return {
        ...player,
        points: totalPoints,
        matchesPlayed: pMatchPlayers.length,
        goals: pMatchPlayers.reduce((s, mp) => s + mp.goals, 0),
      };
    });

    // Sort by points desc
    ranking.sort((a, b) => b.points - a.points);

    // Dense ranking
    let currentRank = 0;
    let lastPoints = null;
    const rankedList = ranking.map((r) => {
      if (r.points !== lastPoints) {
        currentRank++;
        lastPoints = r.points;
      }
      return { ...r, rank: currentRank };
    });

    // Optional secondary sort
    const { sort } = req.query;
    if (sort === 'goals') {
      rankedList.sort((a, b) => b.goals - a.goals || b.points - a.points);
    }

    res.json(rankedList);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
