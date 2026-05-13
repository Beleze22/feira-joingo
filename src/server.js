require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const routes  = require('./routes');

const app  = express();
const PORT = process.env.PORT || 3001;

// CORS
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Rotas
app.use('/api', routes);

// Health check
app.get('/health', (_, res) => res.json({ ok: true, timestamp: new Date().toISOString() }));

app.listen(PORT, () => {
  console.log(`\n🚀 JOINGO Backend rodando na porta ${PORT}`);
  console.log(`   Supabase: ${process.env.SUPABASE_URL ? '✅ configurado' : '❌ faltando SUPABASE_URL'}`);
  console.log(`   Frontend permitido: ${process.env.FRONTEND_URL || 'http://localhost:3000'}\n`);
});
