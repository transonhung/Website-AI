// === QUẢN LÝ API KEY BẢO MẬT BẰNG LOCALSTORAGE ===
let API_KEY = localStorage.getItem('gemini_api_key_scifi') || "AIzaSyBeF9PzJm9fbemqzO8hpaH-L2kxH9RMiNc";

const apiKeyBtn = document.getElementById('api-key-btn');
apiKeyBtn.addEventListener('click', () => {
    const newKey = prompt("🔑 Nhập Google Gemini API Key của bạn:\n(Key sẽ được lưu an toàn trong trình duyệt của bạn)", API_KEY);
    if (newKey !== null) {
        API_KEY = newKey.trim();
        localStorage.setItem('gemini_api_key_scifi', API_KEY);
        alert("✅ Đã lưu API Key thành công!");
    }
});

// === DOM ELEMENTS ===
const sendBtn = document.getElementById('send-btn');
const stopBtn = document.getElementById('stop-btn');
const userInput = document.getElementById('user-input');
const chatContainer = document.getElementById('chat-container');
const greetScreen = document.getElementById('greet-screen');
const greetSubtitle = document.getElementById('greet-subtitle');
const historyList = document.getElementById('history-list');

const uploadBtn = document.getElementById('upload-btn');
const fileInput = document.getElementById('file-input');
const filePreviewContainer = document.getElementById('file-preview-container');
const imgPreview = document.getElementById('image-preview');
const docPreview = document.getElementById('doc-preview');
const fileNameDisplay = document.getElementById('file-name-display');
const removeFileBtn = document.getElementById('remove-file-btn');

const menuBtn = document.getElementById('menu-btn');
const sidebar = document.getElementById('sidebar');
const scrollBottomBtn = document.getElementById('scroll-bottom-btn');
const newChatBtn = document.getElementById('new-chat-btn');
const modeBtns = document.querySelectorAll('.mode-btn');
const aiModeSelect = document.getElementById('ai-mode-select');

// === STATE ===
let selectedFileBase64 = null;
let selectedFileMimeType = null;
let selectedFileName = null;
let isImageFile = false;
let extractedDocxText = null; 

let abortController = null;    
let isUserScrolling = false;
let chatSessions = JSON.parse(localStorage.getItem('gemini_clone_history')) || []; 
let currentSessionId = Date.now();
let currentPersona = "normal";

renderHistory();
updatePersonaUI();

// === GIAO DIỆN CHUYÊN GIA ===
aiModeSelect.addEventListener('change', (e) => {
    currentPersona = e.target.value;
    updatePersonaUI();
});

modeBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        currentPersona = btn.getAttribute('data-mode');
        updatePersonaUI();
    });
});

function updatePersonaUI() {
    modeBtns.forEach(b => b.classList.remove('active'));
    const matchedBtn = Array.from(modeBtns).find(b => b.getAttribute('data-mode') === currentPersona);
    if (matchedBtn) {
        matchedBtn.classList.add('active');
        greetSubtitle.innerHTML = `Chế độ: <b style="color:var(--accent-blue)">${matchedBtn.innerText.trim()}</b>`;
    } else {
        greetSubtitle.textContent = "Hệ thống đã sẵn sàng. Bạn cần hỗ trợ gì?";
    }
    if (aiModeSelect && aiModeSelect.value !== currentPersona) {
        aiModeSelect.value = currentPersona || "normal";
    }
}

// === LỊCH SỬ CHAT ===
function saveCurrentSession() {
    const messages = chatContainer.querySelectorAll('.message');
    if (messages.length > 0) {
        let firstUserMsg = chatContainer.querySelector('.user-message p')?.innerText || selectedFileName || "Phiên trò chuyện mới";
        let title = firstUserMsg.substring(0, 22) + (firstUserMsg.length > 22 ? '...' : '');

        let htmlContent = "";
        messages.forEach(m => htmlContent += m.outerHTML);

        const existingIndex = chatSessions.findIndex(s => s.id === currentSessionId);
        if (existingIndex >= 0) {
            chatSessions[existingIndex].html = htmlContent;
            chatSessions[existingIndex].title = title;
            chatSessions[existingIndex].persona = currentPersona;
        } else {
            chatSessions.unshift({ id: currentSessionId, title: title, html: htmlContent, persona: currentPersona });
        }
        
        localStorage.setItem('gemini_clone_history', JSON.stringify(chatSessions));
        renderHistory();
    }
}

function renderHistory() {
    historyList.innerHTML = '';
    chatSessions.forEach(session => {
        const li = document.createElement('li');
        li.className = `history-item ${session.id === currentSessionId ? 'active' : ''}`;
        
        const titleSpan = document.createElement('div');
        titleSpan.className = 'history-title-text';
        titleSpan.innerHTML = `<span class="material-symbols-outlined">chat_bubble</span> <span>${session.title}</span>`;
        titleSpan.onclick = () => loadSession(session.id);

        const actionBtn = document.createElement('button');
        actionBtn.className = 'history-action-btn';
        actionBtn.innerHTML = '<span class="material-symbols-outlined">more_vert</span>';
        
        const deleteMenu = document.createElement('div');
        deleteMenu.className = 'history-delete-menu';
        deleteMenu.innerHTML = '<span class="material-symbols-outlined">delete</span> Xóa';
        deleteMenu.style.display = 'none';

        actionBtn.onclick = (e) => {
            e.stopPropagation(); 
            document.querySelectorAll('.history-delete-menu').forEach(m => { if (m !== deleteMenu) m.style.display = 'none'; });
            deleteMenu.style.display = deleteMenu.style.display === 'none' ? 'flex' : 'none';
        };

        deleteMenu.onclick = (e) => { e.stopPropagation(); deleteSession(session.id); };

        li.appendChild(titleSpan);
        li.appendChild(actionBtn);
        li.appendChild(deleteMenu);
        historyList.appendChild(li);
    });
}

// ĐÃ SỬA LỖI PHẢI XÓA 2 LẦN Ở HÀM NÀY
function deleteSession(id) {
    if (confirm("Xóa đoạn chat này?")) {
        chatSessions = chatSessions.filter(s => s.id !== id);
        localStorage.setItem('gemini_clone_history', JSON.stringify(chatSessions));
        
        if (currentSessionId === id) {
            // Fix: Xóa sạch tin nhắn trên DOM trước khi bấm Chat mới 
            // để hàm saveCurrentSession không thể lưu lại nữa
            chatContainer.querySelectorAll('.message').forEach(m => m.remove());
            newChatBtn.click(); 
        } else {
            renderHistory(); 
        }
    }
}

document.addEventListener('click', () => { document.querySelectorAll('.history-delete-menu').forEach(m => m.style.display = 'none'); });

function loadSession(id) {
    if (currentSessionId === id) return;
    if (abortController) abortController.abort();
    saveCurrentSession(); 

    const session = chatSessions.find(s => s.id === id);
    if (!session) return;

    currentSessionId = session.id;
    currentPersona = session.persona || "normal"; 
    greetScreen.style.display = 'none';
    chatContainer.querySelectorAll('.message').forEach(m => m.remove());
    chatContainer.insertAdjacentHTML('beforeend', session.html);
    
    updatePersonaUI();
    removeFileBtn.click();
    resetButtons();
    renderHistory();
    chatContainer.scrollTop = chatContainer.scrollHeight;
}

newChatBtn.addEventListener('click', () => {
    if (abortController) abortController.abort();
    saveCurrentSession(); 
    chatContainer.querySelectorAll('.message').forEach(msg => msg.remove());
    greetScreen.style.display = 'block';
    removeFileBtn.click();
    userInput.value = '';
    currentSessionId = Date.now();
    currentPersona = "normal"; 
    updatePersonaUI();
    resetButtons();
    renderHistory();
});

// === UI INTERACTIONS ===
menuBtn.addEventListener('click', () => sidebar.classList.toggle('collapsed'));

chatContainer.addEventListener('wheel', () => isUserScrolling = true);
chatContainer.addEventListener('touchmove', () => isUserScrolling = true);
chatContainer.addEventListener('scroll', () => {
    const dist = Math.ceil(chatContainer.scrollHeight - chatContainer.scrollTop) - chatContainer.clientHeight;
    if (dist <= 10) { isUserScrolling = false; scrollBottomBtn.style.display = 'none'; }
    else if (isUserScrolling) { scrollBottomBtn.style.display = 'flex'; }
});
scrollBottomBtn.addEventListener('click', () => {
    isUserScrolling = false; 
    chatContainer.scrollTo({ top: chatContainer.scrollHeight, behavior: 'smooth' });
});

chatContainer.addEventListener('click', (e) => {
    const copyBtn = e.target.closest('.copy-btn');
    if (copyBtn) {
        const textToCopy = copyBtn.parentElement.parentElement.querySelector('.ai-content').innerText;
        navigator.clipboard.writeText(textToCopy);
        copyBtn.innerHTML = `<span class="material-symbols-outlined" style="font-size: 18px;">check</span>`;
        setTimeout(() => copyBtn.innerHTML = `<span class="material-symbols-outlined" style="font-size: 18px;">content_copy</span>`, 2000);
    }
});

// === FILE HANDLING ===
function handleFile(file) {
    if (!file) return;
    selectedFileBase64 = null; selectedFileMimeType = null; selectedFileName = null; isImageFile = false; extractedDocxText = null;

    const isDocx = file.name.toLowerCase().endsWith('.docx');
    if (isDocx) {
        const reader = new FileReader();
        reader.onload = function(event) {
            mammoth.extractRawText({arrayBuffer: event.target.result}).then(function(result) {
                extractedDocxText = result.value; 
                selectedFileName = file.name;
                filePreviewContainer.style.display = 'flex';
                imgPreview.style.display = 'none'; docPreview.style.display = 'flex';
                fileNameDisplay.textContent = selectedFileName;
            });
        };
        reader.readAsArrayBuffer(file);
        return;
    }

    let mimeType = file.type || 'text/plain';
    isImageFile = mimeType.startsWith('image/');
    
    const reader = new FileReader();
    reader.onload = function(event) {
        selectedFileBase64 = event.target.result.split(',')[1];
        selectedFileMimeType = mimeType;
        selectedFileName = file.name;

        filePreviewContainer.style.display = 'flex';
        if (isImageFile) {
            imgPreview.src = event.target.result;
            imgPreview.style.display = 'block'; docPreview.style.display = 'none';
        } else {
            imgPreview.style.display = 'none'; docPreview.style.display = 'flex';
            fileNameDisplay.textContent = selectedFileName;
        }
    };
    reader.readAsDataURL(file);
}

uploadBtn.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', (e) => handleFile(e.target.files[0]));
userInput.addEventListener('paste', (e) => {
    const items = (e.clipboardData || e.originalEvent.clipboardData).items;
    for (let item of items) { if (item.kind === 'file') handleFile(item.getAsFile()); }
});

removeFileBtn.addEventListener('click', () => {
    selectedFileBase64 = null; selectedFileMimeType = null; selectedFileName = null; isImageFile = false; extractedDocxText = null; 
    filePreviewContainer.style.display = 'none'; fileInput.value = "";
});

// === TRUE STREAMING LOGIC ===
function resetButtons() { stopBtn.style.display = 'none'; sendBtn.style.display = 'inline-block'; }

stopBtn.addEventListener('click', () => {
    if (abortController) abortController.abort();
    resetButtons(); saveCurrentSession();
});

async function handleSend() {
    if (!API_KEY) {
        alert("Vui lòng thiết lập API Key trước khi sử dụng!");
        apiKeyBtn.click();
        return;
    }

    const userMessage = userInput.value.trim();
    if (!userMessage && !selectedFileBase64 && !extractedDocxText) return;

    greetScreen.style.display = 'none';

    let userHtml = "";
    if (selectedFileBase64 || extractedDocxText) {
        if (isImageFile) userHtml += `<img src="data:${selectedFileMimeType};base64,${selectedFileBase64}" style="max-width:300px; border-radius:14px; margin-bottom:12px; display:block;">`;
        else userHtml += `<div class="file-message-display"><span class="material-symbols-outlined">description</span><span>${selectedFileName}</span></div>`;
    }
    if (userMessage) userHtml += `<p>${userMessage}</p>`;

    chatContainer.insertAdjacentHTML('beforeend', `<div class="message user-message">${userHtml}</div>`);
    saveCurrentSession(); 
    
    const parts = [];
    if (selectedFileBase64) parts.push({ inline_data: { mime_type: selectedFileMimeType, data: selectedFileBase64 } });
    
    let finalPrompt = userMessage;
    if (extractedDocxText) finalPrompt = `Tài liệu:\n${extractedDocxText}\n\nYêu cầu: ${userMessage || 'Tóm tắt tài liệu này'}`;
    else if (!finalPrompt) finalPrompt = isImageFile ? "Mô tả ảnh này." : "Phân tích file này.";
    parts.push({ text: finalPrompt });

    const requestHistory = [];
    if (currentPersona !== "normal") requestHistory.push({ role: "user", parts: [{ text: `System Instruction: ${currentPersona}` }] }, { role: "model", parts: [{ text: "Đã hiểu." }] });
    requestHistory.push({ role: "user", parts: parts });

    userInput.value = ""; removeFileBtn.click();
    isUserScrolling = false; chatContainer.scrollTop = chatContainer.scrollHeight;
    sendBtn.style.display = 'none'; stopBtn.style.display = 'inline-block';

    const aiDiv = document.createElement("div");
    aiDiv.className = "message ai-message";
    aiDiv.innerHTML = `<div class="ai-content"><span class='loading-text'>Đang suy nghĩ...</span></div><div class="ai-actions" style="display:none;"><button class="action-btn copy-btn" title="Copy"><span class="material-symbols-outlined" style="font-size: 18px;">content_copy</span></button></div>`;
    chatContainer.appendChild(aiDiv);
    chatContainer.scrollTop = chatContainer.scrollHeight;

    const aiContent = aiDiv.querySelector('.ai-content');
    const aiActions = aiDiv.querySelector('.ai-actions');
    
    abortController = new AbortController();

    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse&key=${API_KEY}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ contents: requestHistory }),
            signal: abortController.signal
        });

        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.error?.message || "Lỗi kết nối");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let fullText = "";
        let buffer = "";

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop();

            for (const line of lines) {
                if (line.startsWith('data: ')) {
                    const dataStr = line.substring(6);
                    if (dataStr.trim() === "[DONE]") continue;
                    try {
                        const dataObj = JSON.parse(dataStr);
                        if (dataObj.candidates && dataObj.candidates[0].content) {
                            fullText += dataObj.candidates[0].content.parts[0].text;
                            aiContent.innerHTML = marked.parse(fullText);
                            if (!isUserScrolling) chatContainer.scrollTop = chatContainer.scrollHeight;
                        }
                    } catch (e) {}
                }
            }
        }
        aiActions.style.display = "flex";

    } catch (error) {
        if (error.name === 'AbortError') {
            aiContent.innerHTML += `<br><br><span style="color:#f28b82"><i>[Đã ngắt câu trả lời]</i></span>`;
        } else {
            aiContent.innerHTML = `<b style="color:#f28b82">Lỗi:</b> ${error.message} <br><br><small>Gợi ý: Kiểm tra lại API Key hoặc đổi mạng WIFI.</small>`;
        }
    } finally {
        resetButtons();
        saveCurrentSession();
    }
}

sendBtn.addEventListener('click', handleSend);
userInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') handleSend(); });

const styleSheet = document.createElement('style');
styleSheet.innerHTML = `.loading-text { color: var(--accent-blue); animation: blink 1.5s infinite; font-style: italic; } @keyframes blink { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }`;
document.head.appendChild(styleSheet);

// ========================================================
// === LOGIC MỚI: HIỆU ỨNG ÁNH SÁNG CHẠY THEO CHUỘT (GLOW) ===
// ========================================================
document.addEventListener('mousemove', e => {
    const glowElements = document.querySelectorAll('.glow-effect, .glow-effect-border');
    
    glowElements.forEach(el => {
        const rect = el.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        el.style.setProperty('--mouse-x', `${x}px`);
        el.style.setProperty('--mouse-y', `${y}px`);
    });
});
