(function () {
  'use strict';

  var ENDPOINT = (window.SUBMIT_ENDPOINT || '').trim();
  var EMAIL = (window.SUBMIT_EMAIL || '').trim();
  var FORMSUBMIT_URL = 'https://formsubmit.co/ajax/';
  var REPO_URL = 'https://github.com/Wooohaaa/hushanpress';
  var MAX_FILES = 5;
  var MAX_SINGLE = 5 * 1024 * 1024;
  var MAX_TOTAL = 8 * 1024 * 1024;
  var MAX_MESSAGE = 50000;
  var MAX_SIGNATURE = 60;
  var ALLOWED_EXTS = ['txt', 'md', 'doc', 'docx', 'pdf', 'png', 'jpg', 'jpeg', 'webp', 'gif'];

  function $(id) {
    return document.getElementById(id);
  }

  var form = $('submitForm');
  if (!form) return;

  var els = {
    signature: $('fieldSignature'),
    category: $('fieldCategory'),
    message: $('fieldMessage'),
    files: $('fieldFiles'),
    website: $('fieldWebsite'),
    dropzone: $('dropzone'),
    fileInfo: $('fileInfo'),
    fileInfoText: $('fileInfoText'),
    clearFiles: $('clearFiles'),
    submitBtn: $('submitBtn'),
    status: $('formStatus'),
    formPanel: $('formPanel'),
    successPanel: $('formSuccess'),
    successLink: $('successLink'),
    successLinkWrap: $('successLinkWrap'),
    againBtn: $('btnAnother'),
    notice: $('formNotice')
  };

  function setStatus(text, kind) {
    els.status.textContent = text || '';
    els.status.className = 'form-status' + (kind ? ' ' + kind : '');
  }

  function extOf(name) {
    var i = name.lastIndexOf('.');
    return i > 0 ? name.slice(i + 1).toLowerCase() : '';
  }

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function getSelectedFiles() {
    return Array.prototype.slice.call(els.files.files || []);
  }

  function validateFiles(files) {
    if (files.length > MAX_FILES) return '附件最多 ' + MAX_FILES + ' 个。';
    var total = 0;
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (ALLOWED_EXTS.indexOf(extOf(f.name)) === -1) {
        return '不支持的文件类型：' + f.name + '（仅支持 txt、md、doc/docx、pdf、图片）。';
      }
      if (f.size > MAX_SINGLE) return '文件「' + f.name + '」超过 5 MB。';
      total += f.size;
      if (total > MAX_TOTAL) return '附件合计超过 8 MB。';
    }
    return '';
  }

  function updateFileInfo() {
    var files = getSelectedFiles();
    if (!files.length) {
      els.fileInfo.hidden = true;
      els.fileInfoText.textContent = '';
      return;
    }
    var total = 0;
    var names = [];
    for (var i = 0; i < files.length; i++) {
      total += files[i].size;
      names.push(files[i].name);
    }
    els.fileInfoText.textContent = '已选 ' + files.length + ' 个文件（共 ' + formatSize(total) + '）：' + names.join('、');
    els.fileInfo.hidden = false;

    var problem = validateFiles(files);
    if (problem) {
      setStatus(problem, 'error');
    } else if (els.status.classList.contains('error')) {
      setStatus('');
    }
  }

  function githubIssueUrl(data) {
    var body = [
      '## 署名', '', data.signature || '', '',
      '## 类别', '', data.category, '',
      '## 说明', '', (data.message || '').slice(0, 3000), '',
      '## 文稿', '', '<!-- 请将附件拖入此处 -->'
    ].join('\n');
    var params = new URLSearchParams();
    params.set('template', 'contribution.md');
    params.set('title', '投稿：' + data.category + ' · ' + (data.signature || '未署名'));
    params.set('body', body);
    return REPO_URL + '/issues/new?' + params.toString();
  }

  function showSuccess(result) {
    els.formPanel.hidden = true;
    els.successPanel.hidden = false;
    if (result.url) {
      els.successLink.href = result.url;
      els.successLinkWrap.hidden = false;
    } else {
      els.successLinkWrap.hidden = true;
    }
    els.successPanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  els.files.addEventListener('change', updateFileInfo);

  els.clearFiles.addEventListener('click', function () {
    els.files.value = '';
    updateFileInfo();
    setStatus('');
  });

  ['dragenter', 'dragover'].forEach(function (type) {
    els.dropzone.addEventListener(type, function (e) {
      e.preventDefault();
      els.dropzone.classList.add('dragover');
    });
  });

  ['dragleave', 'dragend'].forEach(function (type) {
    els.dropzone.addEventListener(type, function (e) {
      e.preventDefault();
      els.dropzone.classList.remove('dragover');
    });
  });

  els.dropzone.addEventListener('drop', function (e) {
    e.preventDefault();
    els.dropzone.classList.remove('dragover');
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
      els.files.files = e.dataTransfer.files;
      updateFileInfo();
    }
  });

  els.againBtn.addEventListener('click', function () {
    form.reset();
    els.files.value = '';
    updateFileInfo();
    setStatus('');
    els.successPanel.hidden = true;
    els.formPanel.hidden = false;
    els.formPanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    els.signature.focus();
  });

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    setStatus('');

    var data = {
      signature: els.signature.value.trim(),
      category: els.category.value,
      message: els.message.value.trim(),
      files: getSelectedFiles()
    };

    if (data.signature.length > MAX_SIGNATURE) {
      setStatus('署名过长（最多 60 字）。', 'error');
      return;
    }
    if (data.message.length > MAX_MESSAGE) {
      setStatus('正文过长（最多 5 万字）。', 'error');
      return;
    }
    var fileProblem = validateFiles(data.files);
    if (fileProblem) {
      setStatus(fileProblem, 'error');
      return;
    }
    if (!data.message && (!data.files.length || data.files.every(function (f) { return f.size === 0; }))) {
      setStatus('请填写投稿文字，或至少添加一个附件。', 'error');
      els.message.focus();
      return;
    }

    if (!ENDPOINT && !EMAIL) {
      window.open(githubIssueUrl(data), '_blank', 'noopener');
      setStatus('投稿通道尚未开通，已为你打开 GitHub 投稿页（附件请在页面内拖入上传）。', 'error');
      return;
    }

    var fd = new FormData();
    fd.append('signature', data.signature);
    fd.append('category', data.category);
    fd.append('message', data.message);

    if (ENDPOINT) {
      if (els.website) fd.append('website', els.website.value || '');
      data.files.forEach(function (f) {
        fd.append('files', f, f.name);
      });
    } else {
      fd.append('_subject', '投稿：' + data.category + ' · ' + (data.signature || '未署名') + ' · 采石春秋');
      fd.append('_template', 'table');
      fd.append('_captcha', 'false');
      data.files.forEach(function (f) {
        fd.append('attachment', f, f.name);
      });
    }

    var originalText = els.submitBtn.textContent;
    els.submitBtn.disabled = true;
    els.submitBtn.textContent = '正在提交……';
    setStatus('正在提交，请稍候……');

    try {
      var res = await fetch(ENDPOINT || (FORMSUBMIT_URL + encodeURIComponent(EMAIL)), {
        method: 'POST',
        body: fd,
        headers: { Accept: 'application/json' }
      });
      var result = null;
      try {
        result = await res.json();
      } catch (err) {
        result = null;
      }

      if (ENDPOINT) {
        if (!res.ok || !result || !result.ok) {
          throw new Error((result && result.error) || '提交失败（HTTP ' + res.status + '），请稍后再试。');
        }
        els.submitBtn.disabled = false;
        els.submitBtn.textContent = originalText;
        showSuccess({ ok: true, url: result.url || '' });
        return;
      }

      var emailOk = res.ok && result && (result.success === 'true' || result.success === true || result.success === undefined);
      if (!emailOk) {
        throw new Error((result && (result.message || result.error)) || '提交失败（HTTP ' + res.status + '），请稍后再试。');
      }
      els.submitBtn.disabled = false;
      els.submitBtn.textContent = originalText;
      showSuccess({ ok: true, url: '' });
      return;
    } catch (err) {
      if (err && /Failed to fetch|NetworkError|Load failed/i.test(err.message || '')) {
        setStatus('无法连接投稿服务，请检查网络后重试，或改用 GitHub 投稿。', 'error');
      } else {
        setStatus((err && err.message) || '提交失败，请稍后再试。', 'error');
      }
    }
    els.submitBtn.disabled = false;
    els.submitBtn.textContent = originalText;
  });

  if (!ENDPOINT && !EMAIL && els.notice) {
    els.notice.hidden = false;
  }
})();
