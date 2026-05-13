const express = require('express');
const multer  = require('multer');
const { Parser } = require('json2csv');
const supabase  = require('./supabase');
const { findBestMatch } = require('./faceUtils');

const router  = express.Router();
const upload  = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const THRESHOLD = parseFloat(process.env.FACE_THRESHOLD || '0.5');
const BUCKET  = 'fotos-participantes';

// -------------------------------------------------------
// POST /api/check
// Recebe um descritor facial e verifica se já há match.
// -------------------------------------------------------
router.post('/check', async (req, res) => {
  try {
    const { descriptor } = req.body;
    if (!descriptor || !Array.isArray(descriptor)) {
      return res.status(400).json({ error: 'Descritor inválido.' });
    }

    // Busca todos os participantes com seus descritores
    const { data: participants, error } = await supabase
      .from('participantes')
      .select('id, nome, email, foto_url, descriptor, total_participacoes');

    if (error) throw error;

    const match = findBestMatch(descriptor, participants, THRESHOLD);

    if (match) {
      return res.json({
        match: true,
        distance: match.distance,
        participant: match.participant,
      });
    }

    return res.json({ match: false });
  } catch (err) {
    console.error('[/check]', err);
    res.status(500).json({ error: 'Erro interno ao verificar participante.' });
  }
});

// -------------------------------------------------------
// POST /api/register
// Cadastra novo participante com foto e dados do formulário.
// -------------------------------------------------------
router.post('/register', upload.single('foto'), async (req, res) => {
  try {
    const { nome, email, cpf, nascimento, telefone, conhecia_joingo, descriptor } = req.body;

    if (!nome || !email) {
      return res.status(400).json({ error: 'Nome e e-mail são obrigatórios.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Foto é obrigatória.' });
    }

    let parsedDescriptor = null;
    try { parsedDescriptor = JSON.parse(descriptor); } catch (_) {}

    // Upload da foto para o Supabase Storage
    const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(fileName, req.file.buffer, {
        contentType: 'image/jpeg',
        upsert: false,
      });
    if (uploadError) throw uploadError;

    const { data: { publicUrl } } = supabase.storage.from(BUCKET).getPublicUrl(fileName);

    // Insere no banco
    const { data, error: insertError } = await supabase
      .from('participantes')
      .insert([{
        nome:             nome.trim(),
        email:            email.trim().toLowerCase(),
        cpf:              cpf || null,
        nascimento:       nascimento || null,
        telefone:         telefone || null,
        conhecia_joingo:  conhecia_joingo || null,
        foto_url:         publicUrl,
        foto_path:        fileName,
        descriptor:       parsedDescriptor,
        total_participacoes: 1,
        ganhou_brinde:    true,
      }])
      .select()
      .single();

    if (insertError) throw insertError;

    return res.status(201).json(data);
  } catch (err) {
    console.error('[/register]', err);
    res.status(500).json({ error: 'Erro ao cadastrar participante.' });
  }
});

// -------------------------------------------------------
// GET /api/participants
// Lista todos os participantes (sem o descritor facial).
// -------------------------------------------------------
router.get('/participants', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('participantes')
      .select('id, nome, email, cpf, nascimento, telefone, conhecia_joingo, foto_url, total_participacoes, ganhou_brinde, created_at')
      .order('created_at', { ascending: false });

    if (error) throw error;
    res.json(data);
  } catch (err) {
    console.error('[/participants]', err);
    res.status(500).json({ error: 'Erro ao listar participantes.' });
  }
});

// -------------------------------------------------------
// POST /api/participants/:id/participate
// Incrementa o contador de participações de um participante.
// -------------------------------------------------------
router.post('/participants/:id/participate', async (req, res) => {
  try {
    const { id } = req.params;

    // Lê valor atual e incrementa
    const { data: current, error: fetchError } = await supabase
      .from('participantes')
      .select('total_participacoes')
      .eq('id', id)
      .single();

    if (fetchError) throw fetchError;

    const { data, error } = await supabase
      .from('participantes')
      .update({ total_participacoes: (current.total_participacoes || 1) + 1 })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    res.json(data);
  } catch (err) {
    console.error('[/participate]', err);
    res.status(500).json({ error: 'Erro ao atualizar participações.' });
  }
});

// -------------------------------------------------------
// GET /api/export/csv
// Exporta todos os participantes como arquivo CSV.
// -------------------------------------------------------
router.get('/export/csv', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('participantes')
      .select('id, nome, email, cpf, nascimento, telefone, conhecia_joingo, total_participacoes, ganhou_brinde, foto_url, created_at')
      .order('created_at', { ascending: false });

    if (error) throw error;

    const fields = [
      { label: 'ID',             value: 'id' },
      { label: 'Nome',           value: 'nome' },
      { label: 'E-mail',         value: 'email' },
      { label: 'CPF',            value: 'cpf' },
      { label: 'Nascimento',     value: 'nascimento' },
      { label: 'Telefone',       value: 'telefone' },
      { label: 'Conhecia JOINGO',value: 'conhecia_joingo' },
      { label: 'Participações',  value: 'total_participacoes' },
      { label: 'Ganhou Brinde',  value: 'ganhou_brinde' },
      { label: 'Foto URL',       value: 'foto_url' },
      { label: 'Data Cadastro',  value: 'created_at' },
    ];

    const parser = new Parser({ fields, delimiter: ';' });
    const csv = parser.parse(data);

    const filename = `joingo-participantes-${new Date().toISOString().slice(0,10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send('\uFEFF' + csv); // BOM para Excel reconhecer UTF-8
  } catch (err) {
    console.error('[/export/csv]', err);
    res.status(500).json({ error: 'Erro ao exportar CSV.' });
  }
});

module.exports = router;
