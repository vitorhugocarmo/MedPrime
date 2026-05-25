// Configuração da URL base da API do servidor Node.js
const API_URL = 'http://localhost:3000/api/exames';

// Estado para armazenar o arquivo selecionado temporariamente antes do envio
let selectedFile = null;

// Mapeamento dos elementos da interface (DOM)
const fileInput = document.getElementById('fileInput');
const dropzone = document.getElementById('dropzone');
const medicalForm = document.getElementById('medicalForm');
const uploadAlert = document.getElementById('uploadAlert');
const formAlert = document.getElementById('formAlert');
const filePreview = document.getElementById('filePreview');
const fileNameDisplay = document.getElementById('fileNameDisplay');
const cpfInput = document.getElementById('patientId');

// Configurações para validação rápida no Front-end (Boas práticas de UX)
const MAX_FILE_SIZE = 5 * 1024 * 1024; // Limite de 5MB
const ALLOWED_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

// =========================================================================
// MÁSCARA E FORMATAÇÃO DE CPF EM TEMPO REAL
// =========================================================================
cpfInput.addEventListener('input', (e) => {
    let value = e.target.value;
    
    // Remove qualquer caractere que não seja número
    value = value.replace(/\D/g, "");
    
    // Insere os pontos e hífens dinamicamente de acordo com a digitação
    if (value.length > 3) {
        value = value.replace(/^(\d{3})(\d)/, "$1.$2");
    }
    if (value.length > 6) {
        value = value.replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3");
    }
    if (value.length > 9) {
        value = value.replace(/^(\d{3})\.(\d{3})\.(\d{3})(\d)/, "$1.$2.$3-$4");
    }
    
    // Devolve o valor formatado para o campo input
    e.target.value = value;
});

// =========================================================================
// EVENTOS DA ÁREA DE UPLOAD (DRAG AND DROP & CLIQUE)
// =========================================================================

// Dispara a janela de seleção nativa do sistema operacional ao clicar na dropzone
dropzone.addEventListener('click', () => {
    fileInput.click();
});

// Evento quando o arquivo está sendo arrastado por cima da Dropzone
dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
});

// Evento quando o arquivo sai de cima da área da Dropzone
dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('dragover');
});

// Evento quando o arquivo é solto (dropado) na área
dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    if (e.dataTransfer.files.length > 0) {
        handleFileSelection(e.dataTransfer.files[0]);
    }
});

// Evento de clique para seleção tradicional de arquivos pelo gerenciador de arquivos
fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        handleFileSelection(e.target.files[0]);
    }
});

// =========================================================================
// VALIDAÇÃO LOCAL DO ARQUIVO
// =========================================================================
function handleFileSelection(file) {
    // Reseta alertas de upload anteriores
    uploadAlert.style.display = 'none';
    
    // 1. REQUISITO: Validação de MIME Type (PDF, JPG, PNG)
    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
        showAlert(uploadAlert, 'danger', 'Tipo de arquivo inválido! Apenas PDF, JPG ou PNG são permitidos.');
        resetFileSelection();
        return;
    }

    // 2. REQUISITO: Validação de Tamanho Máximo (5MB)
    if (file.size > MAX_FILE_SIZE) {
        showAlert(uploadAlert, 'danger', 'Arquivo muito grande! O limite máximo é de 5MB.');
        resetFileSelection();
        return;
    }

    // Se passar com sucesso pelas validações, armazena o arquivo no estado local
    selectedFile = file;
    fileNameDisplay.textContent = `${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)`;
    filePreview.style.display = 'block';
    showAlert(uploadAlert, 'success', 'Arquivo validado localmente e pronto para o envio.');
}

// Reseta o estado do input de arquivos
function resetFileSelection() {
    selectedFile = null;
    fileInput.value = '';
    filePreview.style.display = 'none';
}

// Função auxiliar para exibir blocos de mensagens/alertas coloridos
function showAlert(element, type, message) {
    element.className = `alert alert-${type}`;
    element.textContent = message;
    element.style.display = 'block';
}

// =========================================================================
// ENVIO DOS DADOS E SALVAMENTO DE METADADOS (POST)
// =========================================================================
medicalForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    formAlert.style.display = 'none';

    // REQUISITO FORMULÁRIO: Validação extra para garantir CPF completo
    if (cpfInput.value.length < 14) {
        showAlert(formAlert, 'danger', 'Por favor, insira um CPF válido e completo.');
        return;
    }

    // Garante que o usuário inseriu um arquivo válido antes de enviar
    if (!selectedFile) {
        showAlert(formAlert, 'danger', 'Por favor, adicione e valide um arquivo de exame antes de salvar.');
        return;
    }

    // Como estamos enviando um arquivo físico binário misturado com dados textuais, usamos FormData
    const formData = new FormData();
    formData.append('paciente', document.getElementById('patientName').value);
    formData.append('cpf', cpfInput.value);
    formData.append('tipoExame', document.getElementById('examType').value);
    formData.append('exame', selectedFile); // Envia o arquivo físico associado à chave que o Multer aguarda no backend

    try {
        // Envia a requisição POST para o back-end
        const response = await fetch(API_URL, {
            method: 'POST',
            body: formData
        });

        const resultado = await response.json();

        if (response.ok) {
            showAlert(formAlert, 'success', resultado.message);
            
            // Reseta a interface do formulário e da dropzone após o sucesso
            medicalForm.reset();
            resetFileSelection();
            uploadAlert.style.display = 'none';
            
            // Atualiza a tabela carregando os dados atualizados do servidor
            carregarTabela();
        } else {
            // Captura erros estruturados devolvidos pelo servidor Express/Multer
            showAlert(formAlert, 'danger', resultado.error || 'Erro ao processar requisição no servidor.');
        }
    } catch (error) {
        showAlert(formAlert, 'danger', 'Não foi possível conectar ao servidor backend. Certifique-se de que o server.js está rodando.');
    }
});

// =========================================================================
// BUSCA DOS METADADOS E RENDERIZAÇÃO DA TABELA (GET)
// =========================================================================
async function carregarTabela() {
    const tbody = document.getElementById('examTableBody');
    try {
        const response = await fetch(API_URL);
        const exames = await response.json();

        // Se o array de metadados no arquivo JSON do servidor estiver vazio
        if (exames.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted);">Nenhum exame armazenado no servidor até o momento.</td></tr>`;
            return;
        }

        // Reconstrói as linhas da tabela dinamicamente usando as informações vindas do Node
        tbody.innerHTML = exames.map(exame => {
            let ext = 'png';
            if (exame.mimeType.includes('pdf')) ext = 'pdf';
            if (exame.mimeType.includes('jpeg') || exame.mimeType.includes('jpg')) ext = 'jpg';

            return `
                <tr>
                    <td><strong>${exame.paciente}</strong><br><small style="color:var(--text-muted)">CPF: ${exame.cpf}</small></td>
                    <td>${exame.tipoExame}</td>
                    <td>${exame.nomeOriginal}</td>
                    <td><span class="badge badge-${ext}">${ext}</span></td>
                    <td>${exame.tamanho}</td>
                    <td><small>${exame.dataUpload}</small></td>
                    <td>
                        <button class="btn-download" onclick="baixarArquivoDoServidor(${exame.id})">
                            <i class="fa-solid fa-download"></i> Baixar
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (error) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--danger);">Falha na comunicação com o banco de dados do servidor.</td></tr>`;
    }
}

// =========================================================================
// REQUISITO: DISPARO DO ENDPOINT DE DOWNLOAD VIA ID
// =========================================================================
function baixarArquivoDoServidor(id) {
    // Redireciona o navegador diretamente para a rota especializada em download do back-end
    window.location.href = `${API_URL}/download/${id}`;
}

// Executa o carregamento inicial da tabela assim que a página é aberta no navegador
carregarTabela();