const express = require('express');
const bcrypt = require('bcrypt');
const prisma = require('../lib/prisma');
const { authMiddleware, adminMiddleware } = require('../middlewares/auth');
const { validateCPF } = require('../utils/cpf');

const router = express.Router();

// GET /players
router.get('/', authMiddleware, async (req, res, next) => {
  try {
    const { category, suspended } = req.query;
    const where = {};

    if (category) where.category = category;

    if (suspended === 'true') {
      where.suspensions = { some: {} };
    } else if (suspended === 'false') {
      where.suspensions = { none: {} };
    }

    const players = await prisma.player.findMany({
      where,
      include: { suspensions: true },
      orderBy: { fullName: 'asc' },
    });

    const result = players.map(({ passwordHash, ...p }) => p);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// GET /players/birthdays
router.get('/birthdays', authMiddleware, async (req, res, next) => {
  try {
    const players = await prisma.player.findMany({
      where: { suspensions: { none: {} } },
      select: { id: true, fullName: true, nickname: true, birthDate: true, profilePhoto: true },
      orderBy: { birthDate: 'asc' },
    });

    const today = new Date();
    const currentMonth = today.getMonth();
    const currentDay = today.getDate();

    const upcoming = players
      .map((p) => {
        const bd = new Date(p.birthDate);
        const m = bd.getMonth();
        const d = bd.getDate();
        let diff = (m - currentMonth) * 31 + (d - currentDay);
        if (diff < 0) diff += 365;
        return { ...p, _diff: diff };
      })
      .sort((a, b) => a._diff - b._diff)
      .map(({ _diff, ...p }) => p);

    res.json(upcoming);
  } catch (err) {
    next(err);
  }
});

// GET /players/:id
router.get('/:id', authMiddleware, async (req, res, next) => {
  try {
    const player = await prisma.player.findUnique({
      where: { id: req.params.id },
      include: { suspensions: true, playerTrophies: { include: { trophy: true } } },
    });
    if (!player) return res.status(404).json({ error: 'Jogador não encontrado' });
    const { passwordHash, ...result } = player;
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// GET /players/:id/stats
router.get('/:id/stats', authMiddleware, async (req, res, next) => {
  try {
    const playerId = req.params.id;
    const player = await prisma.player.findUnique({ where: { id: playerId } });
    if (!player) return res.status(404).json({ error: 'Jogador não encontrado' });

    const matchPlayers = await prisma.matchPlayer.findMany({
      where: { playerId },
      include: { match: true },
    });

    const totalMatches = matchPlayers.length;
    const totalGoals = matchPlayers.reduce((sum, mp) => sum + mp.goals, 0);
    const totalOwnGoals = matchPlayers.reduce((sum, mp) => sum + mp.ownGoals, 0);
    const totalYellowCards = matchPlayers.filter((mp) => mp.yellowCard).length;
    const totalSecondYellow = matchPlayers.filter((mp) => mp.secondYellowCard).length;
    const totalRedCards = matchPlayers.filter((mp) => mp.redCard).length;

    const wins = matchPlayers.filter((mp) => {
      const isTeam1 = mp.team === 'team1';
      const match = mp.match;
      return (isTeam1 && match.result === 'win') || (!isTeam1 && match.result === 'loss');
    }).length;
    const draws = matchPlayers.filter((mp) => mp.match.result === 'draw').length;
    const losses = totalMatches - wins - draws;

    const manOfTheMatch = await prisma.match.count({ where: { manOfTheMatchId: playerId } });

    res.json({
      totalMatches,
      totalGoals,
      totalOwnGoals,
      totalYellowCards,
      totalSecondYellow,
      totalRedCards,
      wins,
      draws,
      losses,
      manOfTheMatch,
    });
  } catch (err) {
    next(err);
  }
});

// POST /players
router.post('/', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const {
      cpf, fullName, nickname, birthDate, category, jerseyNumber,
      position, phoneNumber, profilePhoto, isAdmin,
    } = req.body;

    const cleanCpf = cpf ? cpf.replace(/\D/g, '') : cpf;
    const cleanPhone = phoneNumber ? phoneNumber.replace(/\D/g, '') : null;

    if (!cleanCpf || !fullName || !birthDate || !category || jerseyNumber == null) {
      return res.status(400).json({ error: 'Campos obrigatórios: cpf, fullName, birthDate, category, jerseyNumber' });
    }
    if (!validateCPF(cleanCpf)) {
      return res.status(400).json({ error: 'CPF inválido' });
    }

    const defaultPassword = '123456';
    const hash = await bcrypt.hash(defaultPassword, parseInt(process.env.BCRYPT_ROUNDS) || 10);

    const player = await prisma.player.create({
      data: {
        cpf: cleanCpf,
        fullName,
        nickname: nickname || null,
        birthDate: new Date(birthDate),
        category,
        jerseyNumber: parseInt(jerseyNumber),
        position: position || null,
        phoneNumber: cleanPhone || null,
        profilePhoto: profilePhoto || null,
        passwordHash: hash,
        mustChangePassword: true,
        isAdmin: isAdmin || false,
      },
    });

    // Generate monthly payments from current month to December
    const settings = await prisma.settings.findFirst();
    const feeAmount = settings ? settings.monthlyFeeAmount : 30.0;
    const now = new Date();
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();

    const payments = [];
    for (let m = currentMonth; m <= 12; m++) {
      payments.push({
        playerId: player.id,
        month: m,
        year: currentYear,
        amount: feeAmount,
        paid: false,
      });
    }

    if (payments.length > 0) {
      await prisma.monthlyPayment.createMany({ data: payments });
    }

    const { passwordHash, ...result } = player;
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

// PUT /players/:id
router.put('/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const {
      cpf, fullName, nickname, birthDate, category, jerseyNumber,
      position, phoneNumber, profilePhoto, isAdmin,
    } = req.body;

    const cleanCpf = cpf ? cpf.replace(/\D/g, '') : undefined;
    const cleanPhone = phoneNumber !== undefined ? (phoneNumber ? phoneNumber.replace(/\D/g, '') : null) : undefined;

    if (cleanCpf && !validateCPF(cleanCpf)) {
      return res.status(400).json({ error: 'CPF inválido' });
    }

    const data = {};
    if (cleanCpf !== undefined) data.cpf = cleanCpf;
    if (fullName !== undefined) data.fullName = fullName;
    if (nickname !== undefined) data.nickname = nickname;
    if (birthDate !== undefined) data.birthDate = new Date(birthDate);
    if (category !== undefined) data.category = category;
    if (jerseyNumber !== undefined) data.jerseyNumber = parseInt(jerseyNumber);
    if (position !== undefined) data.position = position;
    if (cleanPhone !== undefined) data.phoneNumber = cleanPhone;
    if (profilePhoto !== undefined) data.profilePhoto = profilePhoto;
    if (isAdmin !== undefined) data.isAdmin = isAdmin;

    const player = await prisma.player.update({
      where: { id: req.params.id },
      data,
    });

    const { passwordHash, ...result } = player;
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// DELETE /players/:id
router.delete('/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    await prisma.player.delete({ where: { id: req.params.id } });
    res.json({ message: 'Jogador removido com sucesso' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
