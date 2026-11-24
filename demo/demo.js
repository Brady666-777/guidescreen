const $=id=>document.getElementById(id);
$('open-upload').onclick=()=>{$('upload-area').hidden=false;$('open-upload').setAttribute('aria-expanded','true');$('feedback').textContent='上传区域已打开。请选择一个本地测试文件。';};
$('submit-file').onclick=()=>{$('feedback').textContent=$('assignment-file').files.length?'模拟提交成功。没有文件被上传。':'请先选择一个测试文件。';};
$('save-settings').onclick=()=>{$('feedback').textContent=$('notifications').checked?'设置已保存：提醒开启。':'设置已保存：提醒关闭。';};
$('contact-form').onsubmit=e=>{e.preventDefault();$('feedback').textContent='测试问题已记录在页面上，没有发送任何消息。';};
