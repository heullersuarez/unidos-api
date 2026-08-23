const express = require('express');
const bcrypt = require('bcrypt');
const { Prisma } = require('@prisma/client');
const prisma = require('../lib/prisma');
const { authMiddleware, adminMiddleware } = require('../middlewares/auth');
const idempotencyMiddleware = require('../middlewares/idempotency');
const { validateCPF } = require('../utils/cpf');
const {
  saveProfilePhotoFromBase64,
  deleteLocalProfilePhoto,
  isLocalProfilePhotoPath,
} = require('../utils/profilePhoto');

const router = express.Router();
const VALID_ADMIN_TYPES = new Set(['principal', 'auxiliar']);
const VALID_FAVORITE_TEAM_LEAGUES = new Set(['serie_a', 'serie_b']);
const PLAYER_FIELD_NAMES = new Set(
  (Prisma?.dmmf?.datamodel?.models?.find((model) => model.name === 'Player')?.fields || []).map((field) => field.name),
);
const SUPPORTS_ADMIN_TYPE = PLAYER_FIELD_NAMES.has('adminType');

function normalizeAdminType(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return normalized || null;
}

function parseDateOnlyInput(value) {
  if (value === undefined || value === null || value === '') return null;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]) - 1;
      const day = Number(match[3]);
      return new Date(Date.UTC(year, month, day, 12, 0, 0));
    }

    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return new Date(Date.UTC(
        parsed.getUTCFullYear(),
        parsed.getUTCMonth(),
        parsed.getUTCDate(),
        12,
        0,
        0,
      ));
    }
  }

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return new Date(Date.UTC(
      value.getUTCFullYear(),
      value.getUTCMonth(),
      value.getUTCDate(),
      12,
      0,
      0,
    ));
  }

  return null;
}

function formatDateOnly(value) {
  const parsed = parseDateOnlyInput(value);
  if (!parsed) return value;

  const year = parsed.getUTCFullYear();
  const month = String(parsed.getUTCMonth() + 1).padStart(2, '0');
  const day = String(parsed.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function sanitizePlayerOutput(player) {
  if (!player) return player;
  return {
    ...player,
    birthDate: formatDateOnly(player.birthDate),
    admissionDate: formatDateOnly(player.admissionDate),
  };
}

async function syncMonthlyPaymentsForPlayer(player) {
  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();

  const isPrincipalAdmin = player.isAdmin && player.adminType === 'principal';

  if (isPrincipalAdmin) {
    // Principal admins are exempt: remove any unpaid monthly fee.
    await prisma.monthlyPayment.deleteMany({
      where: {
        playerId: player.id,
        paid: false,
      },
    });
    return;
  }

  const admissionDate = new Date(player.admissionDate);
  const admissionYear = admissionDate.getFullYear();
  const admissionMonth = admissionDate.getMonth() + 1;

  // Never generate a fee for a month before the player's admission.
  if (admissionYear > currentYear) return;
  const startMonth = admissionYear === currentYear
    ? Math.max(currentMonth, admissionMonth)
    : currentMonth;

  const settings = await prisma.settings.findFirst();
  const feeAmount = settings ? settings.monthlyFeeAmount : 30.0;

  const existingPayments = await prisma.monthlyPayment.findMany({
    where: {
      playerId: player.id,
      year: currentYear,
      month: { gte: startMonth },
    },
    select: { month: true },
  });

  const existingMonths = new Set(existingPayments.map((p) => p.month));
  const missingPayments = [];

  for (let m = startMonth; m <= 12; m += 1) {
    if (existingMonths.has(m)) continue;
    missingPayments.push({
      playerId: player.id,
      month: m,
      year: currentYear,
      amount: feeAmount,
      paid: false,
    });
  }

  if (missingPayments.length > 0) {
    await prisma.monthlyPayment.createMany({
      data: missingPayments,
      skipDuplicates: true,
    });
  }
}

function normalizeProfilePhotoInput(value) {
  if (value === undefined) return { hasValue: false };

  if (value === null) {
    return { hasValue: true, shouldClear: true, value: null };
  }

  if (typeof value !== 'string') {
    const err = new Error('profilePhoto inválida');
    err.status = 400;
    throw err;
  }

  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === 'null') {
    return { hasValue: true, shouldClear: true, value: null };
  }

  return { hasValue: true, shouldClear: false, value: trimmed };
}

// GET /players
router.get('/', authMiddleware, async (req, res, next) => {
  try {
    const { category, suspended } = req.query;
    const where = { isHidden: false, deletedAt: null };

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

    const result = players.map(({ passwordHash, ...p }) => sanitizePlayerOutput(p));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// GET /players/birthdays
router.get('/birthdays', authMiddleware, async (req, res, next) => {
  try {
    const players = await prisma.player.findMany({
      where: { isHidden: false, suspensions: { none: {} }, deletedAt: null },
      select: { id: true, fullName: true, nickname: true, birthDate: true, profilePhoto: true },
      orderBy: { birthDate: 'asc' },
    });

    const today = new Date();
    const currentMonth = today.getMonth();
    const currentDay = today.getDate();

    const upcoming = players
      .map((p) => {
        const normalizedBirthDate = formatDateOnly(p.birthDate);
        const match = typeof normalizedBirthDate === 'string'
          ? normalizedBirthDate.match(/^(\d{4})-(\d{2})-(\d{2})$/)
          : null;

        if (!match) return null;

        const m = Number(match[2]) - 1;
        const d = Number(match[3]);
        let diff = (m - currentMonth) * 31 + (d - currentDay);
        if (diff < 0) diff += 365;
        return { ...p, birthDate: normalizedBirthDate, _diff: diff };
      })
      .filter(Boolean)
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
    const player = await prisma.player.findFirst({
      where: { id: req.params.id, deletedAt: null },
      include: { suspensions: true, playerTrophies: { include: { trophy: true } } },
    });
    if (!player) return res.status(404).json({ error: 'Jogador não encontrado' });
    const { passwordHash, ...result } = player;
    res.json(sanitizePlayerOutput(result));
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
router.post('/', authMiddleware, idempotencyMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const {
      cpf, fullName, nickname, birthDate, admissionDate, category, jerseyNumber,
      position, phoneNumber, favoriteTeamName, favoriteTeamBadgeUrl, favoriteTeamLeague,
      profilePhoto, profile_photo: profilePhotoSnakeCase, isAdmin, adminType,
    } = req.body;

    const profilePhotoInput = profilePhoto !== undefined ? profilePhoto : profilePhotoSnakeCase;

    const cleanCpf = cpf ? cpf.replace(/\D/g, '') : cpf;
    const cleanPhone = phoneNumber ? phoneNumber.replace(/\D/g, '') : null;
    const isAdminValue = isAdmin === true || isAdmin === 'true';
    const normalizedAdminType = normalizeAdminType(adminType);

    if (!cleanCpf || !fullName || !birthDate || !admissionDate || !category || jerseyNumber == null) {
      return res.status(400).json({ error: 'Campos obrigatórios: cpf, fullName, birthDate, admissionDate, category, jerseyNumber' });
    }
    if (!validateCPF(cleanCpf)) {
      return res.status(400).json({ error: 'CPF inválido' });
    }

    // Check CPF uniqueness among non-deleted players
    const existing = await prisma.player.findFirst({ where: { cpf: cleanCpf, deletedAt: null } });
    if (existing) {
      return res.status(400).json({ error: 'CPF já cadastrado' });
    }

    if (isAdminValue && !VALID_ADMIN_TYPES.has(normalizedAdminType)) {
      return res.status(400).json({ error: 'Tipo de administrador inválido. Use principal ou auxiliar.' });
    }

    if (!isAdminValue && normalizedAdminType) {
      return res.status(400).json({ error: 'Tipo de administrador só pode ser definido para usuários administradores.' });
    }

    if (favoriteTeamLeague && !VALID_FAVORITE_TEAM_LEAGUES.has(favoriteTeamLeague)) {
      return res.status(400).json({ error: 'Liga do time do coracao invalida. Use serie_a ou serie_b.' });
    }

    let storedProfilePhoto = null;
    const normalizedProfilePhoto = normalizeProfilePhotoInput(profilePhotoInput);
    if (normalizedProfilePhoto.hasValue && !normalizedProfilePhoto.shouldClear) {
      storedProfilePhoto = await saveProfilePhotoFromBase64(normalizedProfilePhoto.value);
    }

    const defaultPassword = '123456';
    const hash = await bcrypt.hash(defaultPassword, parseInt(process.env.BCRYPT_ROUNDS) || 10);

    const parsedBirthDate = parseDateOnlyInput(birthDate);
    const parsedAdmissionDate = parseDateOnlyInput(admissionDate);

    if (!parsedBirthDate || !parsedAdmissionDate) {
      return res.status(400).json({ error: 'birthDate e admissionDate devem estar no formato de data valido (YYYY-MM-DD).' });
    }

    let player;
    try {
      player = await prisma.player.create({
        data: {
          cpf: cleanCpf,
          fullName,
          nickname: nickname || null,
          birthDate: parsedBirthDate,
          admissionDate: parsedAdmissionDate,
          category,
          jerseyNumber: parseInt(jerseyNumber),
          position: position || null,
          phoneNumber: cleanPhone || null,
          favoriteTeamName: favoriteTeamName || null,
          favoriteTeamBadgeUrl: favoriteTeamBadgeUrl || null,
          favoriteTeamLeague: favoriteTeamLeague || null,
          profilePhoto: storedProfilePhoto,
          passwordHash: hash,
          mustChangePassword: true,
          isAdmin: isAdminValue,
          adminType: isAdminValue ? normalizedAdminType : null,
        },
      });
    } catch (err) {
      if (storedProfilePhoto) {
        await deleteLocalProfilePhoto(storedProfilePhoto);
      }
      throw err;
    }

    await syncMonthlyPaymentsForPlayer(player);

    const { passwordHash, ...result } = player;
    res.status(201).json(sanitizePlayerOutput(result));
  } catch (err) {
    next(err);
  }
});

// PUT /players/:id
router.put('/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const playerId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!playerId) {
      return res.status(400).json({ error: 'ID do jogador é obrigatório' });
    }

    const {
      cpf, fullName, nickname, birthDate, admissionDate, category, jerseyNumber,
      position, phoneNumber, favoriteTeamName, favoriteTeamBadgeUrl, favoriteTeamLeague,
      profilePhoto, profile_photo: profilePhotoSnakeCase, isAdmin, adminType,
    } = req.body;

    const profilePhotoInput = profilePhoto !== undefined ? profilePhoto : profilePhotoSnakeCase;

    const cleanCpf = cpf ? cpf.replace(/\D/g, '') : undefined;
    const cleanPhone = phoneNumber !== undefined ? (phoneNumber ? phoneNumber.replace(/\D/g, '') : null) : undefined;

    if (cleanCpf && !validateCPF(cleanCpf)) {
      return res.status(400).json({ error: 'CPF inválido' });
    }

    const existingPlayerSelect = {
      profilePhoto: true,
      isAdmin: true,
      category: true,
      jerseyNumber: true,
      ...(SUPPORTS_ADMIN_TYPE ? { adminType: true } : {}),
    };

    const existingPlayer = await prisma.player.findUnique({
      where: { id: playerId },
      select: existingPlayerSelect,
    });

    if (!existingPlayer) {
      return res.status(404).json({ error: 'Jogador não encontrado' });
    }

    const isAdminValue = isAdmin !== undefined
      ? (isAdmin === true || isAdmin === 'true')
      : undefined;
    const normalizedAdminType = adminType !== undefined
      ? normalizeAdminType(adminType)
      : undefined;

    const effectiveIsAdmin = isAdminValue !== undefined ? isAdminValue : existingPlayer.isAdmin;
    const effectiveAdminType = effectiveIsAdmin
      ? (normalizedAdminType !== undefined
        ? normalizedAdminType
        : (SUPPORTS_ADMIN_TYPE ? existingPlayer.adminType : 'auxiliar'))
      : null;

    if (effectiveIsAdmin && !VALID_ADMIN_TYPES.has(effectiveAdminType)) {
      return res.status(400).json({ error: 'Tipo de administrador inválido. Use principal ou auxiliar.' });
    }

    if (!effectiveIsAdmin && normalizedAdminType) {
      return res.status(400).json({ error: 'Tipo de administrador só pode ser definido para usuários administradores.' });
    }

    if (favoriteTeamLeague !== undefined && favoriteTeamLeague !== null && favoriteTeamLeague !== ''
      && !VALID_FAVORITE_TEAM_LEAGUES.has(favoriteTeamLeague)) {
      return res.status(400).json({ error: 'Liga do time do coracao invalida. Use serie_a ou serie_b.' });
    }

    const data = {};
    if (cleanCpf !== undefined) data.cpf = cleanCpf;
    if (fullName !== undefined) data.fullName = fullName;
    if (nickname !== undefined) data.nickname = (typeof nickname === 'string' && nickname.trim() === '') ? null : nickname;
    if (birthDate !== undefined) {
      const parsedBirthDate = parseDateOnlyInput(birthDate);
      if (!parsedBirthDate) {
        return res.status(400).json({ error: 'birthDate deve estar no formato de data valido (YYYY-MM-DD).' });
      }
      data.birthDate = parsedBirthDate;
    }
    // admissionDate is immutable after creation to keep monthly fee history consistent.
    if (category !== undefined) data.category = category;
    if (jerseyNumber !== undefined) data.jerseyNumber = parseInt(jerseyNumber);
    if (position !== undefined) data.position = position;
    if (cleanPhone !== undefined) data.phoneNumber = cleanPhone;
    if (favoriteTeamName !== undefined) {
      data.favoriteTeamName = (typeof favoriteTeamName === 'string' && favoriteTeamName.trim() === '') ? null : favoriteTeamName;
    }
    if (favoriteTeamBadgeUrl !== undefined) {
      data.favoriteTeamBadgeUrl = (typeof favoriteTeamBadgeUrl === 'string' && favoriteTeamBadgeUrl.trim() === '') ? null : favoriteTeamBadgeUrl;
    }
    if (favoriteTeamLeague !== undefined) {
      data.favoriteTeamLeague = (favoriteTeamLeague === null || favoriteTeamLeague === '') ? null : favoriteTeamLeague;
    }
    let newLocalProfilePhoto = null;
    const normalizedProfilePhoto = normalizeProfilePhotoInput(profilePhotoInput);
    if (normalizedProfilePhoto.hasValue) {
      if (normalizedProfilePhoto.shouldClear) {
        data.profilePhoto = null;
      } else if (isLocalProfilePhotoPath(normalizedProfilePhoto.value)) {
        data.profilePhoto = normalizedProfilePhoto.value;
      } else {
        newLocalProfilePhoto = await saveProfilePhotoFromBase64(normalizedProfilePhoto.value);
        data.profilePhoto = newLocalProfilePhoto;
      }
    }
    if (isAdminValue !== undefined) data.isAdmin = isAdminValue;
    if (SUPPORTS_ADMIN_TYPE && (normalizedAdminType !== undefined || isAdminValue === false)) {
      data.adminType = effectiveIsAdmin ? effectiveAdminType : null;
    }

    const nextCategory = data.category !== undefined ? data.category : existingPlayer.category;
    const nextJerseyNumber = data.jerseyNumber !== undefined ? data.jerseyNumber : existingPlayer.jerseyNumber;

    if (nextCategory !== undefined && Number.isInteger(nextJerseyNumber)) {
      const conflictingPlayer = await prisma.player.findFirst({
        where: {
          id: { not: playerId },
          category: nextCategory,
          jerseyNumber: nextJerseyNumber,
        },
        select: { id: true },
      });

      if (conflictingPlayer) {
        return res.status(409).json({ error: 'Número da camisa já está em uso na categoria selecionada.' });
      }
    }

    let player;
    try {
      player = await prisma.player.update({
        where: { id: playerId },
        data,
      });
    } catch (err) {
      if (newLocalProfilePhoto) {
        await deleteLocalProfilePhoto(newLocalProfilePhoto);
      }
      throw err;
    }

    const oldProfilePhoto = existingPlayer.profilePhoto;
    const shouldDeleteOld =
      isLocalProfilePhotoPath(oldProfilePhoto)
      && oldProfilePhoto !== player.profilePhoto;

    if (shouldDeleteOld) {
      await deleteLocalProfilePhoto(oldProfilePhoto);
    }

    const { passwordHash, ...result } = player;

    await syncMonthlyPaymentsForPlayer(player);

    res.json(sanitizePlayerOutput(result));
  } catch (err) {
    next(err);
  }
});

// DELETE /players/:id
router.delete('/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    await prisma.player.update({ where: { id: req.params.id }, data: { deletedAt: new Date() } });
    res.json({ message: 'Jogador removido com sucesso' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
