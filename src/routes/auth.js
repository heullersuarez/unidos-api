const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const prisma = require('../lib/prisma');
const { authMiddleware } = require('../middlewares/auth');
const { validateCPF } = require('../utils/cpf');
const { generateOTP, verifyOTP } = require('../utils/otp');

const router = express.Router();

// POST /auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { cpf, password } = req.body;
    if (!cpf || !password) {
      return res.status(400).json({ error: 'CPF e senha são obrigatórios' });
    }

    const player = await prisma.player.findUnique({ where: { cpf } });
    if (!player) {
      return res.status(401).json({ error: 'Credenciais inválidas' });
    }

    const valid = await bcrypt.compare(password, player.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Credenciais inválidas' });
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

// POST /auth/recover-password/verify-identity
router.post('/recover-password/verify-identity', async (req, res, next) => {
  try {
    const { cpf, phoneNumber } = req.body;
    if (!cpf || !phoneNumber) {
      return res.status(400).json({ error: 'CPF e telefone são obrigatórios' });
    }
    if (!validateCPF(cpf)) {
      return res.status(400).json({ error: 'CPF inválido' });
    }

    const player = await prisma.player.findUnique({ where: { cpf } });
    if (!player || player.phoneNumber !== phoneNumber) {
      return res.status(404).json({ error: 'Jogador não encontrado com esses dados' });
    }

    const code = generateOTP(cpf);
    // In production, send code via SMS/email. For now, log it.
    console.log(`[OTP] Code for CPF ${cpf}: ${code}`);

    res.json({ message: 'Código enviado. Verifique seu telefone.' });
  } catch (err) {
    next(err);
  }
});

// POST /auth/recover-password/verify-code
router.post('/recover-password/verify-code', async (req, res, next) => {
  try {
    const { cpf, code } = req.body;
    if (!cpf || !code) {
      return res.status(400).json({ error: 'CPF e código são obrigatórios' });
    }

    if (!verifyOTP(cpf, code)) {
      return res.status(400).json({ error: 'Código inválido ou expirado' });
    }

    // Generate a short-lived reset token
    const resetToken = jwt.sign({ cpf, purpose: 'reset' }, process.env.JWT_SECRET, {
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
