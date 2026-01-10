/* --- 1. GLOBAL SCOPE: Icons defined at the very top --- */
const copyIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 9.625C7 8.17513 8.17513 7 9.625 7H17.375C18.8249 7 20 8.17513 20 9.625V17.375C20 18.8249 18.8249 20 17.375 20H9.625C8.17513 20 7 18.8249 7 17.375V9.625Z"/><path d="M4.5 14V6.5C4.5 5.39543 5.39543 4.5 6.5 4.5H14"/></svg>`;
const checkIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;

/* --- 2. INITIALIZATION --- */
document.addEventListener('DOMContentLoaded', () => {
    chrome.storage.local.get(['researchNotes'], function(result) {
       if (result.researchNotes) {
        document.getElementById('notes').value = result.researchNotes;
       } 
    });

    document.getElementById('summarizeBtn').addEventListener('click', summarizeText);
    document.getElementById('saveNotesBtn').addEventListener('click', saveNotes);
});

/* --- 3. CORE LOGIC --- */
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

        // Disable button to prevent spamming during request
        summarizeBtn.disabled = true;
        summarizeBtn.style.opacity = "0.5";

        const response = await fetch('http://localhost:8080/api/research/process', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content: result, operation: 'summarize'})
        });

        if (!response.ok) {
            // Throw the status code so the catch block can identify it
            throw new Error(response.status);
        }

        const text = await response.text();
        showResult(text.replace(/\n/g,'<br>'));

    } catch (error) {
        // If it's a 429 OR if it's a 500 (which might be a hidden 429 from backend)
        if (error.message === "429" || error.message === "500") {
            showRateLimitWarning();
        } else {
            showResult(`<span class="error-text">Neural Link Error: ${error.message}</span>`);
        }
    } finally {
        // RE-ENABLE BUTTON: This was missing and caused part of the error
        summarizeBtn.disabled = false;
        summarizeBtn.style.opacity = "1";
    }
} // <--- Added missing brace

// Special UI function for the Rate Limit warning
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

async function saveNotes() {
    const notes = document.getElementById('notes').value;
    chrome.storage.local.set({ 'researchNotes': notes}, function() {
        alert('Notes saved successfully');
    });
}

/* --- 4. UI UPDATES: Top-right icon with checkmark toggle --- */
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
        // Clean text for clipboard (replace HTML breaks with real newlines)
        const textToCopy = content.replace(/<br>/g, '\n');
        handleCopy(textToCopy, this);
    });
}

async function handleCopy(text, button) {
    try {
        await navigator.clipboard.writeText(text);
        
        // Swap to checkmark icon and add "copied" class for neon glow
        button.innerHTML = checkIcon;
        button.classList.add('copied');
        
        // Revert to original icon after 2 seconds
        setTimeout(() => {
            button.innerHTML = copyIcon;
            button.classList.remove('copied');
        }, 2000);
    } catch (err) {
        console.error('Failed to copy!', err);
    }
}