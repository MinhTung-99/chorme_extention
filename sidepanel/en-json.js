(() => {
  const source = $('en-json-source');
  const parseError = $('en-json-parse-error');
  const fileStatus = $('en-json-file-status');
  const openButton = $('en-json-open');
  const saveAsButton = $('en-json-save-as');
  const retryButton = $('en-json-retry');
  const levelSelect = $('en-json-level');
  const topicSelect = $('en-json-topic');
  const addButton = $('en-json-add');
  const addForm = $('en-json-add-form');
  const entriesList = $('en-json-entries');
  const pickerOptions = {
    id: 'en-json',
    types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }],
  };
  const writePermission = { mode: 'readwrite' };
  const fieldLabels = new Map([
    ['word', 'Từ / cụm từ'], ['ipa', 'IPA'], ['mean', 'Nghĩa'],
    ['part_of_speech', 'Từ loại'], ['example', 'Ví dụ'],
  ]);

  let data = null;
  let file = null;
  let savedText = '';
  let canWrite = false;
  let dirty = false;
  let picking = false;
  let saving = false;
  let saveError = '';

  function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function parseVocabulary(text) {
    const result = JSON.parse(text);
    if (!isObject(result)) throw new Error('JSON phải là một đối tượng chứa các cấp độ.');
    for (const [level, topics] of Object.entries(result)) {
      if (!isObject(topics)) throw new Error(`Cấp độ “${level}” phải chứa các chủ đề.`);
      for (const [topic, entries] of Object.entries(topics)) {
        if (!Array.isArray(entries) || !entries.every((entry) => isObject(entry) && typeof entry.word === 'string')) {
          throw new Error(`Mỗi mục trong “${level} › ${topic}” phải có trường word dạng văn bản.`);
        }
      }
    }
    return result;
  }

  function setOptions(select, keys) {
    select.replaceChildren(...keys.map((key) => new Option(key, key)));
    select.disabled = keys.length === 0;
  }

  function renderTopics() {
    const topics = data[levelSelect.value];
    setOptions(topicSelect, Object.keys(topics ?? {}));
    renderEntries();
  }

  function selectedEntries() {
    if (topicSelect.selectedIndex !== -1) return data[levelSelect.value][topicSelect.value];
  }

  function showAddForm(visible) {
    addForm.classList.toggle('hidden', !visible);
    addButton.setAttribute('aria-expanded', String(visible));
    if (visible) addForm.elements.namedItem('word').focus();
  }

  function appendEntry(entry, open) {
    const card = document.createElement('details');
    card.className = 'en-json-entry';
    card.open = open;
    const title = document.createElement('summary');
    title.textContent = entry.word || 'Mục từ trống';
    card.append(title);

    const fields = document.createElement('div');
    fields.className = 'en-json-fields';
    for (const [key, value] of Object.entries(entry)) {
      if (typeof value !== 'string') continue;
      const label = document.createElement('label');
      label.textContent = fieldLabels.get(key) ?? key;
      const input = document.createElement('textarea');
      input.rows = key === 'example' ? 3 : 1;
      input.value = value;
      input.lang = key === 'mean' ? 'vi' : 'en';
      input.spellcheck = key === 'example';
      input.addEventListener('input', () => {
        entry[key] = input.value;
        if (key === 'word') title.textContent = entry.word || 'Mục từ trống';
        dirty = true;
        void saveChanges();
      });
      label.append(input);
      fields.append(label);
    }
    card.append(fields);
    entriesList.append(card);
    return title;
  }

  function renderEntries() {
    const entries = selectedEntries();
    addButton.disabled = !entries;
    if (!entries) showAddForm(false);
    entriesList.replaceChildren();
    if (!entries?.length) entriesList.textContent = 'Chưa có mục từ.';
    entries?.forEach((entry, index) => appendEntry(entry, index === 0));
  }

  function updateFileStatus(message = '', error = false) {
    const busy = picking || saving;
    openButton.disabled = busy;
    saveAsButton.disabled = busy || !data;
    saveAsButton.textContent = file ? 'Lưu thành…' : 'Lưu vào tệp…';
    retryButton.disabled = busy;
    retryButton.classList.toggle('hidden', !file || (canWrite && !saveError));
    retryButton.textContent = canWrite ? 'Thử lưu lại' : 'Cấp quyền ghi';
    source.disabled = busy;

    if (!message) {
      if (saving) message = `Đang lưu ${file.name}…`;
      else if (saveError) message = saveError;
      else if (file && !canWrite) message = `Cấp quyền ghi để tự động lưu vào ${file.name}.`;
      else if (file) message = `Đã lưu vào ${file.name}.`;
      else if (data) message = 'Bản nháp. Chọn Lưu vào tệp để bật tự động lưu.';
      else message = 'Dán JSON bên dưới hoặc mở tệp JSON.';
    }
    fileStatus.classList.toggle('error', error || Boolean(saveError));
    if (fileStatus.textContent !== message) fileStatus.textContent = message;
  }

  function loadVocabulary(nextData, nextFile = null, text = '', granted = false) {
    data = nextData;
    file = nextFile;
    savedText = text;
    canWrite = granted;
    dirty = !file;
    saveError = '';
    source.value = '';
    parseError.hidden = true;
    $('en-json-import').open = false;
    addForm.reset();
    showAddForm(false);
    setOptions(levelSelect, Object.keys(data));
    renderTopics();
    $('en-json-editor').classList.remove('hidden');
    updateFileStatus();
  }

  async function saveChanges() {
    if (picking || saving || !file || !canWrite || !dirty || saveError) {
      updateFileStatus();
      return;
    }
    saving = true;
    updateFileStatus();
    try {
      // Serialize extension pages writing this file and check for outside edits.
      await navigator.locks.request(`en-json:${file.name}`, async () => {
        while (dirty) {
          dirty = false;
          const text = JSON.stringify(data, null, 2) + '\n';
          if ((await (await file.getFile()).text()) !== savedText) {
            throw new Error(`${file.name} đã thay đổi bên ngoài. Mở lại tệp hoặc dùng Lưu thành… để giữ bản đang sửa.`);
          }
          await writeTextFile(file, text);
          savedText = text;
        }
      });
    } catch (error) {
      dirty = true;
      if (error.name === 'NotAllowedError' || error.name === 'SecurityError') canWrite = false;
      saveError = `Chưa lưu được. ${error.message}`;
    } finally {
      saving = false;
      updateFileStatus();
    }
  }

  source.addEventListener('input', () => {
    if (!source.value.trim()) {
      parseError.hidden = true;
      return;
    }
    try {
      const nextData = parseVocabulary(source.value);
      if (dirty && !window.confirm('Thay bản đang sửa bằng JSON vừa dán?')) return;
      loadVocabulary(nextData);
    } catch (error) {
      parseError.textContent = `Không đọc được JSON. ${error.message}`;
      parseError.hidden = false;
    }
  });

  async function pickFile(saveAs) {
    picking = true;
    updateFileStatus();
    let failure = '';
    try {
      if (saveAs) {
        const selected = await window.showSaveFilePicker({ ...pickerOptions, suggestedName: file?.name ?? 'en_json.json' });
        const text = await (await selected.getFile()).text();
        file = selected;
        savedText = text;
        canWrite = true;
        dirty = true;
        saveError = '';
      } else {
        const [selected] = await window.showOpenFilePicker(pickerOptions);
        const text = await (await selected.getFile()).text();
        const nextData = parseVocabulary(text);
        const granted = await selected.queryPermission(writePermission) === 'granted';
        if (!dirty || window.confirm('Thay bản đang sửa bằng nội dung tệp vừa chọn?')) {
          loadVocabulary(nextData, selected, text, granted);
        }
      }
    } catch (error) {
      if (error.name !== 'AbortError') failure = `Không chọn được tệp JSON. ${error.message}`;
    } finally {
      picking = false;
    }
    if (failure) updateFileStatus(failure, true);
    else void saveChanges();
  }

  openButton.addEventListener('click', () => pickFile(false));
  saveAsButton.addEventListener('click', () => pickFile(true));
  addButton.addEventListener('click', () => showAddForm(addForm.classList.contains('hidden')));
  $('en-json-add-cancel').addEventListener('click', () => {
    addForm.reset();
    showAddForm(false);
    addButton.focus();
  });
  addForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const entries = selectedEntries();
    if (!entries) return;
    const entry = Object.fromEntries(Array.from(new FormData(addForm), ([key, value]) => [key, value.trim()]));
    if (!entry.word) return;
    if (!entries.length) entriesList.replaceChildren();
    entries.push(entry);
    addForm.reset();
    showAddForm(false);
    appendEntry(entry, true).focus();
    dirty = true;
    void saveChanges();
  });
  retryButton.addEventListener('click', async () => {
    picking = true;
    updateFileStatus();
    try {
      if (!canWrite) canWrite = await file.requestPermission(writePermission) === 'granted';
      if (canWrite) saveError = '';
    } catch (error) {
      saveError = `Không cấp được quyền ghi. ${error.message}`;
    } finally {
      picking = false;
    }
    void saveChanges();
  });
  levelSelect.addEventListener('change', renderTopics);
  topicSelect.addEventListener('change', renderEntries);
})();
