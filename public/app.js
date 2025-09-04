const editor = document.getElementById('editor');
const highlight = document.getElementById('highlight');
const tabsDiv = document.getElementById('tabs');
const fileList = document.getElementById('fileList');
const newFileBtn = document.getElementById('newFileBtn');
const deleteFileBtn = document.getElementById('deleteFileBtn');
const importFileBtn = document.getElementById('importFileBtn');
const exportFileBtn = document.getElementById('exportFileBtn');
const livePreview = document.getElementById('livePreview');
const ws = new WebSocket('ws://localhost:3000');

let files = [];
let currentFile = null;
let fileContents = {};

// Syntax Highlight
function syntaxHighlight(code) {
    code = code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/\b(const|let|var|function|return|if|else|for|while|switch|case|break|document|window)\b/g, '<span class="keyword">$1</span>')
        .replace(/(".*?"|'.*?')/g, '<span class="string">$1</span>')
        .replace(/(\/\/.*)/g, '<span class="comment">$1</span>');
    return code;
}

function updateHighlight() {
    highlight.innerHTML = syntaxHighlight(editor.value);
    updatePreview();
}

function updatePreview() {
    let html = '', css = '', js = '';
    Object.keys(fileContents).forEach(f => {
        if (f.endsWith('.html')) html += fileContents[f];
        else if (f.endsWith('.css')) css += `<style>${fileContents[f]}</style>`;
        else if (f.endsWith('.js')) js += `<script>${fileContents[f]}</script>`;
    });
    livePreview.srcdoc = html + css + js;
}

// AI autocomplete
const suggestions = ['console.log()', 'function', 'return', 'if', 'else', 'for', 'while', 'const', 'let', 'var', 'document', 'window'];
editor.addEventListener('keyup', () => {
    const words = editor.value.split(/\s+/);
    const lastWord = words[words.length-1];
    if (!lastWord) return;
    const match = suggestions.find(s => s.startsWith(lastWord));
    if (match && match !== lastWord) {
        editor.value += match.slice(lastWord.length);
        editor.setSelectionRange(editor.value.length - (match.length - lastWord.length), editor.value.length);
    }
});

// Real-time collaboration
editor.addEventListener('input', () => {
    if (currentFile) {
        fileContents[currentFile] = editor.value;
        ws.send(JSON.stringify({ type:'codeUpdate', file: currentFile, code: editor.value }));
    }
    updateHighlight();
});

ws.onmessage = (e) => {
    const data = JSON.parse(e.data);
    if (data.type==='init'||data.type==='codeUpdate') {
        fileContents[data.file] = data.code;
        if (data.file===currentFile) { editor.value=data.code; updateHighlight(); }
    }
};

// Load files
async function loadFiles() {
    const res = await fetch('/api/files');
    files = await res.json();
    fileList.innerHTML = '';
    tabsDiv.innerHTML = '';
    files.forEach(f=>{ addFileToList(f); addTab(f); });
    if(files.length) openFile(files[0]);
}

function addFileToList(name) {
    const li = document.createElement('li');
    li.textContent = name;
    li.onclick = () => openFile(name);
    fileList.appendChild(li);
}

function addTab(name) {
    const tab = document.createElement('div');
    tab.textContent = name;
    tab.className='tab';
    tab.onclick = ()=>openFile(name);
    tabsDiv.appendChild(tab);
}

function openFile(name) {
    currentFile=name;
    Array.from(fileList.children).forEach(li=>li.classList.remove('active'));
    Array.from(fileList.children).find(li=>li.textContent===name)?.classList.add('active');
    Array.from(tabsDiv.children).forEach(t=>t.classList.remove('active'));
    Array.from(tabsDiv.children).find(t=>t.textContent===name)?.classList.add('active');
    fetch(`/api/read?name=${name}`).then(r=>r.json()).then(data=>{
        editor.value=data.content;
        fileContents[name]=data.content;
        updateHighlight();
    });
}

// Buttons
newFileBtn.onclick = async ()=>{
    const name = prompt('New file name:'); if(!name) return;
    await fetch(`/api/save?name=${name}`, {method:'POST', body:''});
    loadFiles();
};
deleteFileBtn.onclick = async ()=>{
    if(!currentFile) return;
    if(!confirm(`Delete "${currentFile}"?`)) return;
    await fetch(`/api/delete?name=${currentFile}`);
    currentFile=null; editor.value=''; updateHighlight(); loadFiles();
};
importFileBtn.onclick = ()=>{
    const input=document.createElement('input'); input.type='file';
    input.onchange=e=>{
        const f=e.target.files[0];
        const reader=new FileReader();
        reader.onload=()=>{ editor.value=reader.result; currentFile=f.name; updateHighlight(); };
        reader.readAsText(f);
    }; input.click();
};
exportFileBtn.onclick=()=>{
    if(!currentFile) return alert('No file open');
    const blob=new Blob([editor.value],{type:'text/plain'});
    const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=currentFile; a.click(); URL.revokeObjectURL(a.href);
};

// Initialize
loadFiles();
updateHighlight();
