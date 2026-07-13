const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const prisma = require('../lib/prisma');
const { sendOTPCodeSMS } = require('../lib/sms');
const { authMiddleware, adminMiddleware } = require('../middlewares/auth');
const { validateCPF } = require('../utils/cpf');
const { generateOTP, verifyOTP, clearOTP } = require('../utils/otp');
const { cleanPhoneNumber } = require('../utils/phone');

const router = express.Router();

// POST /auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { cpf, password } = req.body;
    if (!cpf || !password) {
      return res.status(400).json({ error: 'CPF e senha são obrigatórios' });
    }

    const player = await prisma.player.findFirst({ where: { cpf, deletedAt: null } });
    if (!player) {
      return res.status(401).json({ error: 'CPF não encontrado' });
    }

    const playerSuspension = await prisma.suspension.findUnique({ where: { playerId: player.id } });
    if (playerSuspension) {
      return res.status(403).json({ error: 'Jogador desligado/afastado não pode acessar o sistema' });
    }

    const valid = await bcrypt.compare(password, player.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Senha incorreta' });
    }

    const token = jwt.sign(
      { id: player.id, cpf: player.cpf, isAdmin: player.isAdmin },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    res.json({
      token,
      player: {
        id: player.id,
        fullName: player.fullName,
        nickname: player.nickname,
        isAdmin: player.isAdmin,
        mustChangePassword: player.mustChangePassword,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /auth/logout — client discards token; server-side just acknowledges
router.post('/logout', authMiddleware, (_req, res) => {
  res.json({ message: 'Logout realizado com sucesso' });
});

// POST /auth/change-password
router.post('/change-password', authMiddleware, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Senha atual e nova senha são obrigatórias' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'Nova senha deve ter no mínimo 6 caracteres' });
    }

    const player = await prisma.player.findUnique({ where: { id: req.user.id } });
    const valid = await bcrypt.compare(currentPassword, player.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Senha atual incorreta' });
    }

    const hash = await bcrypt.hash(newPassword, parseInt(process.env.BCRYPT_ROUNDS) || 10);
    await prisma.player.update({
      where: { id: req.user.id },
      data: { passwordHash: hash, mustChangePassword: false },
    });

    res.json({ message: 'Senha alterada com sucesso' });
  } catch (err) {
    next(err);
  }
});

// POST /auth/admin/change-password
router.post('/admin/change-password', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const { playerId, newPassword } = req.body;
    if (!playerId || !newPassword) {
      return res.status(400).json({ error: 'playerId e nova senha são obrigatórios' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'Nova senha deve ter no mínimo 6 caracteres' });
    }

    const targetPlayer = await prisma.player.findUnique({ where: { id: playerId } });
    if (!targetPlayer) {
      return res.status(404).json({ error: 'Jogador não encontrado' });
    }

    const hash = await bcrypt.hash(newPassword, parseInt(process.env.BCRYPT_ROUNDS) || 10);
    await prisma.player.update({
      where: { id: playerId },
      data: {
        passwordHash: hash,
        mustChangePassword: true,
      },
    });

    res.json({ message: 'Senha do jogador alterada com sucesso' });
  } catch (err) {
    next(err);
  }
});

// POST /auth/recover-password/verify-identity
router.post('/recover-password/verify-identity', async (req, res, next) => {
  try {
    const { cpf, phoneNumber } = req.body;
    const cleanCpf = cpf ? cpf.replace(/\D/g, '') : cpf;
    const cleanPhone = cleanPhoneNumber(phoneNumber);

    if (!cleanCpf || !cleanPhone) {
      return res.status(400).json({ error: 'CPF e telefone são obrigatórios' });
    }
    if (!validateCPF(cleanCpf)) {
      return res.status(400).json({ error: 'CPF inválido' });
    }

    const player = await prisma.player.findFirst({ where: { cpf: cleanCpf, deletedAt: null } });
    if (!player || cleanPhoneNumber(player.phoneNumber) !== cleanPhone) {
      return res.status(404).json({ error: 'Jogador não encontrado com esses dados' });
    }

    const code = generateOTP(cleanCpf);

    try {
      await sendOTPCodeSMS({ phoneNumber: cleanPhone, code });
    } catch (err) {
      clearOTP(cleanCpf);
      err.status = 500;
      err.message = 'Falha ao enviar o código de recuperação por SMS';
      throw err;
    }

    res.json({ message: 'Código enviado. Verifique seu telefone.' });
  } catch (err) {
    next(err);
  }
});

// POST /auth/recover-password/verify-code
router.post('/recover-password/verify-code', async (req, res, next) => {
  try {
    const { cpf, code } = req.body;
    const cleanCpf = cpf ? cpf.replace(/\D/g, '') : cpf;

    if (!cleanCpf || !code) {
      return res.status(400).json({ error: 'CPF e código são obrigatórios' });
    }

    if (!verifyOTP(cleanCpf, code)) {
      return res.status(400).json({ error: 'Código inválido ou expirado' });
    }

    // Generate a short-lived reset token
    const resetToken = jwt.sign({ cpf: cleanCpf, purpose: 'reset' }, process.env.JWT_SECRET, {
      expiresIn: '10m',
    });

    res.json({ resetToken });
  } catch (err) {
    next(err);
  }
});

// POST /auth/recover-password/reset
router.post('/recover-password/reset', async (req, res, next) => {
  try {
    const { resetToken, newPassword } = req.body;
    if (!resetToken || !newPassword) {
      return res.status(400).json({ error: 'Token e nova senha são obrigatórios' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'Nova senha deve ter no mínimo 6 caracteres' });
    }

    let payload;
    try {
      payload = jwt.verify(resetToken, process.env.JWT_SECRET);
    } catch {
      return res.status(400).json({ error: 'Token inválido ou expirado' });
    }
    if (payload.purpose !== 'reset') {
      return res.status(400).json({ error: 'Token inválido' });
    }

    const hash = await bcrypt.hash(newPassword, parseInt(process.env.BCRYPT_ROUNDS) || 10);
    await prisma.player.update({
      where: { cpf: payload.cpf },
      data: { passwordHash: hash, mustChangePassword: false },
    });

    res.json({ message: 'Senha redefinida com sucesso' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
