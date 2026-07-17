const express = require('express');
const { Prisma } = require('@prisma/client');
const prisma = require('../lib/prisma');
const { authMiddleware, adminMiddleware } = require('../middlewares/auth');

const router = express.Router();

const allowedKeys = new Set([
  'rules_text',
  'rules_directory_members',
  'rules_title_line_1',
  'rules_title_line_1b',
  'rules_title_line_2',
  'rules_title_line_3',
  'rules_directoria_title',
  'rules_ending_title',
  'rules_ending_subtitle',
  'biography_text',
  'biography_title',
  'biography_subtitle',
  'sponsor_master',
  'sponsor_diamante',
  'sponsor_platina',
  'sponsor_ouro',
  'sponsor_prata',
  'sponsor_bronze',
]);

const isAllowedKey = (key) => allowedKeys.has(key);

const hasContentDelegate = () => typeof prisma?.content?.findUnique === 'function';

const getContentValue = async (key) => {
  if (hasContentDelegate()) {
    const content = await prisma.content.findUnique({ where: { key } });
    return content?.value ?? null;
  }

  const rows = await prisma.$queryRaw(
    Prisma.sql`SELECT "value" FROM "contents" WHERE "key" = ${key} LIMIT 1`
  );

  return rows[0]?.value ?? null;
};

const upsertContentValue = async (key, value) => {
  if (typeof prisma?.content?.upsert === 'function') {
    return prisma.content.upsert({
      where: { key },
      create: { key, value },
      update: { value },
    });
  }

  const rows = await prisma.$queryRaw(
    Prisma.sql`
      INSERT INTO "contents" ("key", "value", "created_at", "updated_at")
      VALUES (${key}, ${value}, NOW(), NOW())
      ON CONFLICT ("key")
      DO UPDATE SET "value" = EXCLUDED."value", "updated_at" = NOW()
      RETURNING "key", "value", "updated_at" AS "updatedAt"
    `
  );

  return rows[0];
};

// GET /content/:key — public (sponsor logos are shown to all users, including on splash screen)
router.get('/:key', async (req, res, next) => {
  try {
    const key = String(req.params.key || '');
    if (!isAllowedKey(key)) {
      return res.status(400).json({ error: 'Chave de conteúdo inválida' });
    }

    const value = await getContentValue(key);
    res.json({ key, value });
  } catch (err) {
    next(err);
  }
});

// PUT /content/:key
router.put('/:key', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const key = String(req.params.key || '');
    if (!isAllowedKey(key)) {
      return res.status(400).json({ error: 'Chave de conteúdo inválida' });
    }

    const value = req.body?.value;
    if (typeof value !== 'string') {
      return res.status(400).json({ error: 'O campo value deve ser texto' });
    }

    const saved = await upsertContentValue(key, value);

    res.json({ key: saved.key, value: saved.value, updatedAt: saved.updatedAt });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
