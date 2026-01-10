/* --- 1. GLOBAL --- */
const copyIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 9.625C7 8.17513 8.17513 7 9.625 7H17.375C18.8249 7 20 8.17513 20 9.625V17.375C20 18.8249 18.8249 20 17.375 20H9.625C8.17513 20 7 18.8249 7 17.375V9.625Z"/><path d="M4.5 14V6.5C4.5 5.39543 5.39543 4.5 6.5 4.5H14"/></svg>`;
const checkIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;

let history = [];
let lastSelectedText = '';

/* --- 2. INITIALIZATION --- */
document.addEventListener('DOMContentLoaded', () => {
    chrome.storage.local.get(['researchNotes'], function(result) {
       if (result.researchNotes) {
        document.getElementById('notes').value = result.researchNotes;
       } 
    });

    document.getElementById('summarizeBtn').addEventListener('click', summarizeText);
    document.getElementById('saveNotesBtn').addEventListener('click', saveNotes);
    document.getElementById('followUpBtn').addEventListener('click', handleFollowUp);
});

/* --- 3. SUMMARIZE --- */
async function summarizeText() {
    const summarizeBtn = document.getElementById('summarizeBtn');

    try {
        const [tab] = await chrome.tabs.query({ active:true, currentWindow: true});
        const [{ result }] = await chrome.scripting.executeScript({
            target: {tabId: tab.id},
            function: () => window.getSelection().toString()
        });

        if (!result) {
            showResult('Please select some text first');
            return;
        }

        lastSelectedText = result;
        history = [];

        summarizeBtn.disabled = true;
        summarizeBtn.style.opacity = "0.5";

        const response = await fetch('http://localhost:8080/api/research/process', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content: result, operation: 'SUMMARIZE' })
        });

        if (!response.ok) throw new Error(response.status);

        const text = await response.text();
        history.push(text);
        showResult(text.replace(/\n/g,'<br>'));

        document.getElementById('followUpSection').style.display = 'block';

    } catch (error) {
        if (error.message === "429" || error.message === "500") {
            showRateLimitWarning();
        } else {
            showResult(`<span class="error-text">Neural Link Error: ${error.message}</span>`);
        }
    } finally {
        summarizeBtn.disabled = false;
        summarizeBtn.style.opacity = "1";
    }
}

/* --- 4. FOLLOW-UP --- */
async function handleFollowUp() {
    const followUpInput = document.getElementById('followUpInput');
    const question = followUpInput.value.trim();
    if (!question) return;

    const followUpBtn = document.getElementById('followUpBtn');
    followUpBtn.disabled = true;

    try {
        const response = await fetch('http://localhost:8080/api/research/process', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                content: lastSelectedText,
                operation: 'FOLLOW_UP',
                followUpQuestion: question,
                history: history
            })
        });

        if (!response.ok) throw new Error(response.status);

        const text = await response.text();
        history.push(text);
        showResult(text.replace(/\n/g,'<br>'));
        followUpInput.value = '';

    } catch (error) {
        if (error.message === "429" || error.message === "500") {
            showRateLimitWarning();
        } else {
            showResult(`<span class="error-text">Neural Link Error: ${error.message}</span>`);
        }
    } finally {
        followUpBtn.disabled = false;
    }
}

/* --- 5. SAVE NOTES --- */
async function saveNotes() {
    const notes = document.getElementById('notes').value;
    chrome.storage.local.set({ 'researchNotes': notes}, function() {
        alert('Notes saved successfully');
    });
}

/* --- 6. UI: RESULTS --- */
function showResult(content) {
    const resultsContainer = document.getElementById('results');
    
    resultsContainer.innerHTML = `
        <div class="result-item">
            <div class="copy-wrapper">
                <button class="copy-icon-btn" id="copyActionBtn" title="Copy text">
                    ${copyIcon}
                </button>
            </div>
            <div class="result-content">${content}</div>
        </div>`;

    document.getElementById('copyActionBtn').addEventListener('click', function() {
        const textToCopy = content.replace(/<br>/g, '\n');
        handleCopy(textToCopy, this);
    });
}

/* --- 7. COPY FUNCTION --- */
async function handleCopy(text, button) {
    try {
        await navigator.clipboard.writeText(text);
        button.innerHTML = checkIcon;
        button.classList.add('copied');
        setTimeout(() => {
            button.innerHTML = copyIcon;
            button.classList.remove('copied');
        }, 2000);
    } catch (err) {
        console.error('Failed to copy!', err);
    }
}

/* --- 8. RATE LIMIT --- */
function showRateLimitWarning() {
    const resultsContainer = document.getElementById('results');
    resultsContainer.innerHTML = `
        <div class="result-item warning-item">
            <div class="warning-header">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
                    <line x1="12" y1="9" x2="12" y2="13"></line>
                    <line x1="12" y1="17" x2="12.01" y2="17"></line>
                </svg>
                <span>NEURAL OVERLOAD</span>
            </div>
            <div class="result-content">
                API throughput exceeded (429). The uplink is cooling down. Please wait 60 seconds before your next request.
            </div>
        </div>`;
}
