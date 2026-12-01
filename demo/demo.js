const $=id=>document.getElementById(id);
$('open-upload').onclick=()=>{$('upload-area').hidden=false;$('open-upload').setAttribute('aria-expanded','true');$('feedback').textContent='Upload area opened. Choose a local test file.';};
$('submit-file').onclick=()=>{$('feedback').textContent=$('assignment-file').files.length?'Simulated submission complete. No file was uploaded.':'Please choose a test file first.';};
$('save-settings').onclick=()=>{$('feedback').textContent=$('notifications').checked?'Settings saved: reminders enabled.':'Settings saved: reminders disabled.';};
$('contact-form').onsubmit=e=>{e.preventDefault();$('feedback').textContent='Test question recorded on this page. No message was sent.';};
