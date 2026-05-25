const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const cors = require('cors');

const app = express();
const PORT = 3000;

// Permite que o front-end se comunique com o back-end e ativa leitura de JSON
app.use(cors());
app.use(express.json());
// Serve os arquivos do seu front-end diretamente pelo servidor (opcional, mas profissional)
app.use(express.static(__dirname));

// Garante que a pasta 'uploads' exista para salvar os arquivos físicos
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir);
}

// Arquivo que vai funcionar como nosso Banco de Dados de metadados
const METADATA_FILE = path.join(__dirname, 'metadados.json');
if (!fs.existsSync(METADATA_FILE)) {
    fs.writeFileSync(METADATA_FILE, JSON.stringify([]));
}

// Configuração de armazenamento do Multer (Onde e como salvar o arquivo)
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/');
    },
    filename: (req, file, cb) => {
        // Gera um nome único usando o timestamp atual + nome original para evitar duplicados
        cb(null, Date.now() + '-' + file.originalname);
    }
});

// Configurações de Validação Exigidas (MIME Type e Tamanho)
const upload = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // REQUISITO: Tamanho máximo 5 MB
    fileFilter: (req, file, cb) => {
        // REQUISITO: Tipos permitidos (PNG, JPG, PDF)
        const allowedMimeTypes = ['image/png', 'image/jpeg', 'image/jpg', 'application/pdf'];
        
        if (allowedMimeTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('MIME Type inválido! Apenas PNG, JPG e PDF são permitidos.'));
        }
    }
});

// ==========================================
// 1. ENDPOINT DE UPLOAD E SALVAMENTO DE METADADOS
// ==========================================
app.post('/api/exames', upload.single('exame'), (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'Nenhum arquivo enviado.' });
        }

        // Captura os dados do paciente vindos do formulário
        const { paciente, cpf, tipoExame } = req.body;

        // REQUISITO: Estrutura de Metadados Obrigatórios
        const novosMetadados = {
            id: Date.now(), // ID único do registro
            paciente: paciente,
            cpf: cpf,
            tipoExame: tipoExame,
            // Metadados do arquivo:
            nomeArquivo: req.file.filename,         // Nome do arquivo salvo no servidor
            nomeOriginal: req.file.originalname,     // Nome original enviado pelo usuário
            tamanho: (req.file.size / (1024 * 1024)).toFixed(2) + ' MB', // Tamanho formatado
            mimeType: req.file.mimetype,             // MIME Type real do arquivo
            dataUpload: new Date().toLocaleString('pt-BR') // Data do Upload
        };

        // Lendo banco JSON atual, inserindo os novos metadados e salvando
        const banco = JSON.parse(fs.readFileSync(METADATA_FILE));
        banco.push(novosMetadados);
        fs.writeFileSync(METADATA_FILE, JSON.stringify(banco, null, 2));

        res.status(201).json({ message: 'Exame e metadados salvos com sucesso!', dados: novosMetadados });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Endpoint para listar os exames na tabela do Front-end
app.get('/api/exames', (req, res) => {
    const banco = JSON.parse(fs.readFileSync(METADATA_FILE));
    res.json(banco);
});

// ==========================================
// 2. ENDPOINT DE DOWNLOAD (REQUISITO OBRIGATÓRIO)
// ==========================================
app.get('/api/exames/download/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const banco = JSON.parse(fs.readFileSync(METADATA_FILE));
    
    // Busca o arquivo no banco pelo ID enviado
    const exame = banco.find(item => item.id === id);

    if (!exame) {
        return res.status(404).json({ error: 'Exame não encontrado no servidor.' });
    }

    const caminhoArquivo = path.join(__dirname, 'uploads', exame.nomeArquivo);

    // Verifica se o arquivo físico ainda existe na pasta uploads antes de baixar
    if (fs.existsSync(caminhoArquivo)) {
        // Força o navegador a fazer o download com o nome original do arquivo
        res.download(caminhoArquivo, exame.nomeOriginal);
    } else {
        res.status(404).json({ error: 'Arquivo físico não encontrado no disco.' });
    }
});

// Tratamento de erro do Multer (Caso o arquivo passe de 5MB ou falhe no MIME type)
app.use((err, req, res, next) => {
    if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ error: 'Erro no Upload: O arquivo excede o limite máximo de 5MB.' });
        }
    }
    if (err) {
        return res.status(400).json({ error: err.message });
    }
    next();
});

// Inicializa o servidor na porta 3000
app.listen(PORT, () => {
    console.log(`🚀 Servidor médico rodando em http://localhost:${PORT}`);
});