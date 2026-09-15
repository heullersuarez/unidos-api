const express = require('express');
const prisma = require('../lib/prisma');
const { authMiddleware, adminMiddleware } = require('../middlewares/auth');
const idempotencyMiddleware = require('../middlewares/idempotency');

const router = express.Router();

function buildCardFineTransactions(lineupPlayers, blueCards, settings, matchId, matchDate) {
  const transactions = [];

  for (const mp of lineupPlayers) {
    if (mp.yellowCard) {
      transactions.push({
        type: 'income',
        category: 'other',
        amount: settings ? settings.cardYellow : 2.0,
        description: `Multa cartão amarelo - partida ${matchId}`,
        playerId: mp.playerId,
        date: matchDate,
        status: 'pending',
      });
    }

    if (mp.redCard) {
      transactions.push({
        type: 'income',
        category: 'other',
        amount: settings ? settings.cardRed : 10.0,
        description: `Multa cartão vermelho - partida ${matchId}`,
        playerId: mp.playerId,
        date: matchDate,
        status: 'pending',
      });
    }

  }

  for (const blueCard of blueCards) {
    transactions.push({
      type: 'income',
      category: 'other',
      amount: settings ? settings.cardBlue : 20.0,
      description: `Multa cartão azul - partida ${matchId}`,
      playerId: blueCard.playerId,
      date: matchDate,
      status: 'pending',
    });
  }

  return transactions;
}

async function syncPendingCardFines(matchId) {
  const [settings, matchWithPlayers] = await Promise.all([
    prisma.settings.findFirst(),
    prisma.match.findUnique({
      where: { id: matchId },
      include: { matchPlayers: true, blueCards: true },
    }),
  ]);

  if (!matchWithPlayers) return;

  // Replace only pending card fines linked to this match, preserving settled history.
  await prisma.financialTransaction.deleteMany({
    where: {
      status: 'pending',
      category: 'other',
      description: { contains: `partida ${matchId}` },
    },
  });

  const fines = buildCardFineTransactions(
    matchWithPlayers.matchPlayers,
    matchWithPlayers.blueCards,
    settings,
    matchId,
    matchWithPlayers.date,
  );

  if (fines.length > 0) {
    await prisma.financialTransaction.createMany({ data: fines });
  }
}

// GET /matches
router.get('/', authMiddleware, async (req, res, next) => {
  try {
    const { category, date } = req.query;
    const where = { deletedAt: null };
    if (category) where.category = category;
    if (date) {
      const start = new Date(date);
      const end = new Date(date);
      end.setDate(end.getDate() + 1);
      where.date = { gte: start, lt: end };
    }

    const matches = await prisma.match.findMany({
      where,
      include: {
        manOfTheMatch: { select: { id: true, fullName: true, nickname: true } },
        matchPlayers: true,
        blueCards: true,
      },
      orderBy: { date: 'desc' },
    });
    res.json(matches);
  } catch (err) {
    next(err);
  }
});

// GET /matches/:id
router.get('/:id', authMiddleware, async (req, res, next) => {
  try {
    const match = await prisma.match.findFirst({
      where: { id: req.params.id, deletedAt: null },
      include: {
        manOfTheMatch: { select: { id: true, fullName: true, nickname: true } },
        matchPlayers: {
          include: { player: { select: { id: true, fullName: true, nickname: true, jerseyNumber: true, position: true } } },
          orderBy: [{ team: 'asc' }, { role: 'asc' }],
        },
        blueCards: true,
      },
    });
    if (!match) return res.status(404).json({ error: 'Partida não encontrada' });
    res.json(match);
  } catch (err) {
    next(err);
  }
});

// POST /matches
router.post('/', authMiddleware, idempotencyMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const {
      date, category, goalsFor, goalsAgainst,
      isFriendly = false, opponentName,
      team1Color, team2Color, manOfTheMatchId,
      observations, players: lineupPlayers, blueCardPlayerIds = [],
    } = req.body;

    // Validations
    if (!date || !category || goalsFor == null || goalsAgainst == null || !manOfTheMatchId) {
      return res.status(400).json({ error: 'Campos obrigatórios: date, category, goalsFor, goalsAgainst, manOfTheMatchId' });
    }

    if (!isFriendly && (!team1Color || !team2Color)) {
      return res.status(400).json({ error: 'Selecione as cores dos times para súmula comum' });
    }

    if (!isFriendly && team1Color === team2Color) {
      return res.status(400).json({ error: 'As cores dos times devem ser diferentes' });
    }

    if (isFriendly && !String(opponentName || '').trim()) {
      return res.status(400).json({ error: 'Informe o nome do time adversário para amistoso' });
    }

    if (!lineupPlayers || !Array.isArray(lineupPlayers)) {
      return res.status(400).json({ error: 'Lista de jogadores é obrigatória' });
    }

    // Check minimum 8 players per team
    const team1Players = lineupPlayers.filter((p) => p.team === 'team1');
    const team2Players = lineupPlayers.filter((p) => p.team === 'team2');

    if (team1Players.length < 8 || (!isFriendly && team2Players.length < 8)) {
      return res.status(400).json({ error: isFriendly ? 'O Time 1 deve ter no mínimo 8 jogadores' : 'Cada time deve ter no mínimo 8 jogadores' });
    }

    // Check suspended players
    const playerIds = lineupPlayers.map((p) => p.playerId);
    const suspendedPlayers = await prisma.suspension.findMany({
      where: { playerId: { in: playerIds } },
    });
    if (suspendedPlayers.length > 0) {
      return res.status(400).json({
        error: 'Jogadores suspensos não podem ser adicionados ao lineup',
        suspendedIds: suspendedPlayers.map((s) => s.playerId),
      });
    }

    // man_of_the_match must be in lineup
    if (!playerIds.includes(manOfTheMatchId)) {
      return res.status(400).json({ error: 'O craque da partida deve estar no lineup' });
    }

    // Derive result
    let result;
    if (goalsFor > goalsAgainst) result = 'win';
    else if (goalsFor < goalsAgainst) result = 'loss';
    else result = 'draw';

    // Validate goals sum
    const team1Goals = team1Players.reduce((s, p) => s + (p.goals || 0), 0);
    const team2Goals = team2Players.reduce((s, p) => s + (p.goals || 0), 0);
    const team1OwnGoals = team1Players.reduce((s, p) => s + (p.ownGoals || 0), 0);
    const team2OwnGoals = team2Players.reduce((s, p) => s + (p.ownGoals || 0), 0);

    const warnings = [];
    const expectedGoalsFor = team1Goals + team2OwnGoals;
    const expectedGoalsAgainst = team2Goals + team1OwnGoals;
    if (expectedGoalsFor !== goalsFor || expectedGoalsAgainst !== goalsAgainst) {
      warnings.push('A soma dos gols individuais diverge do placar informado');
    }

    const match = await prisma.match.create({
      data: {
        date: new Date(date),
        category,
        isFriendly: Boolean(isFriendly),
        opponentName: isFriendly ? String(opponentName).trim() : null,
        goalsFor,
        goalsAgainst,
        result,
        team1Color: team1Color || '#005bbb',
        team2Color: team2Color || '#FF7A00',
        manOfTheMatchId,
        observations: observations || null,
        matchPlayers: {
          create: lineupPlayers.map((p) => ({
            playerId: p.playerId,
            team: p.team,
            role: p.role,
            goals: p.goals || 0,
            ownGoals: p.ownGoals || 0,
            yellowCard: p.yellowCard || false,
            redCard: p.redCard || false,
          })),
        },
      },
      include: {
        matchPlayers: { include: { player: { select: { id: true, fullName: true, nickname: true } } } },
        manOfTheMatch: { select: { id: true, fullName: true, nickname: true } },
      },
    });

    if (Array.isArray(blueCardPlayerIds) && blueCardPlayerIds.length > 0) {
      await prisma.matchBlueCard.createMany({
        data: blueCardPlayerIds.map((playerId) => ({ matchId: match.id, playerId })),
        skipDuplicates: true,
      });
    }

    // Create pending income entries for card fines using current settings values.
    await syncPendingCardFines(match.id);

    res.status(201).json({ ...match, warnings });
  } catch (err) {
    next(err);
  }
});

// PUT /matches/:id
router.put('/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const existingMatch = await prisma.match.findFirst({ where: { id: req.params.id, deletedAt: null } });
    if (!existingMatch) {
      return res.status(404).json({ error: 'Partida não encontrada' });
    }

    const {
      date, category, goalsFor, goalsAgainst,
      isFriendly, opponentName,
      team1Color, team2Color, manOfTheMatchId,
      observations, players: lineupPlayers, blueCardPlayerIds,
    } = req.body;

    const nextIsFriendly = isFriendly !== undefined ? Boolean(isFriendly) : Boolean(existingMatch.isFriendly);

    if (team1Color && team2Color && team1Color === team2Color && !nextIsFriendly) {
      return res.status(400).json({ error: 'As cores dos times devem ser diferentes' });
    }

    const nextOpponentName = opponentName !== undefined
      ? String(opponentName || '').trim()
      : String(existingMatch.opponentName || '').trim();

    if (nextIsFriendly && !nextOpponentName) {
      return res.status(400).json({ error: 'Informe o nome do time adversário para amistoso' });
    }

    const data = {};
    if (date !== undefined) data.date = new Date(date);
    if (category !== undefined) data.category = category;
    if (isFriendly !== undefined) data.isFriendly = Boolean(isFriendly);
    if (opponentName !== undefined) data.opponentName = String(opponentName || '').trim() || null;
    if (goalsFor !== undefined) data.goalsFor = goalsFor;
    if (goalsAgainst !== undefined) data.goalsAgainst = goalsAgainst;
    if (team1Color !== undefined) data.team1Color = team1Color;
    if (team2Color !== undefined) data.team2Color = team2Color;
    if (manOfTheMatchId !== undefined) data.manOfTheMatchId = manOfTheMatchId;
    if (observations !== undefined) data.observations = observations;

    // Derive result
    const gf = goalsFor !== undefined ? goalsFor : undefined;
    const ga = goalsAgainst !== undefined ? goalsAgainst : undefined;
    if (gf !== undefined && ga !== undefined) {
      if (gf > ga) data.result = 'win';
      else if (gf < ga) data.result = 'loss';
      else data.result = 'draw';
    }

    if (lineupPlayers && Array.isArray(lineupPlayers)) {
      const team1Players = lineupPlayers.filter((p) => p.team === 'team1');
      const team2Players = lineupPlayers.filter((p) => p.team === 'team2');
      const friendlyForValidation = nextIsFriendly;
      if (team1Players.length < 8 || (!friendlyForValidation && team2Players.length < 8)) {
        return res.status(400).json({ error: friendlyForValidation ? 'O Time 1 deve ter no mínimo 8 jogadores' : 'Cada time deve ter no mínimo 8 jogadores' });
      }

      // Delete existing lineup and recreate
      await prisma.matchPlayer.deleteMany({ where: { matchId: req.params.id } });
      data.matchPlayers = {
        create: lineupPlayers.map((p) => ({
          playerId: p.playerId,
          team: p.team,
          role: p.role,
          goals: p.goals || 0,
          ownGoals: p.ownGoals || 0,
          yellowCard: p.yellowCard || false,
          redCard: p.redCard || false,
        })),
      };
    }

    if (Array.isArray(blueCardPlayerIds)) {
      await prisma.matchBlueCard.deleteMany({ where: { matchId: req.params.id } });
      if (blueCardPlayerIds.length > 0) {
        await prisma.matchBlueCard.createMany({
          data: blueCardPlayerIds.map((playerId) => ({ matchId: req.params.id, playerId })),
          skipDuplicates: true,
        });
      }
    }

    const match = await prisma.match.update({
      where: { id: req.params.id },
      data,
      include: {
        matchPlayers: { include: { player: { select: { id: true, fullName: true, nickname: true } } } },
        blueCards: true,
        manOfTheMatch: { select: { id: true, fullName: true, nickname: true } },
      },
    });

    await syncPendingCardFines(req.params.id);

    res.json(match);
  } catch (err) {
    next(err);
  }
});

// DELETE /matches/:id
router.delete('/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    await prisma.match.update({ where: { id: req.params.id }, data: { deletedAt: new Date() } });
    res.json({ message: 'Partida removida com sucesso' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
