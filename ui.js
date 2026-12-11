// Danh sách ảnh đã gửi/nhận – dùng chung cho máy tính và điện thoại.
(function (global) {
  function fmtSize(n) {
    if (!n && n !== 0) return '';
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(0) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  }

  async function toPng(blob) {
    if (blob.type === 'image/png') return blob;
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    c.getContext('2d').drawImage(bmp, 0, 0);
    return new Promise((r) => c.toBlob(r, 'image/png'));
  }

  function createItemList(container, emptyEl) {
    const map = new Map();
    const urls = [];

    function refreshEmpty() { if (emptyEl) emptyEl.style.display = container.children.length ? 'none' : ''; }

    function ensure(p) {
      let el = map.get(p.id);
      if (el) return el;
      el = document.createElement('div');
      el.className = 'item';
      el.innerHTML = '<div class="thumb">Đang truyền…</div><div class="meta"><div class="name"></div><div class="tag"></div><progress max="1" value="0"></progress><div class="actions"></div></div>';
      el.querySelector('.name').textContent = p.name;
      el.querySelector('.name').title = p.name;
      el.querySelector('.tag').textContent = p.dir === 'in' ? '⬇ Nhận được' : '⬆ Đã gửi';
      container.prepend(el);
      map.set(p.id, el);
      refreshEmpty();
      return el;
    }

    function progress(p) {
      const el = ensure(p);
      const bar = el.querySelector('progress');
      bar.value = p.total ? p.done / p.total : 1;
      el.querySelector('.tag').textContent = (p.dir === 'in' ? '⬇ Đang nhận ' : '⬆ Đang gửi ') + Math.round(bar.value * 100) + '%';
    }

    function complete(f) {
      const el = ensure(f);
      const url = URL.createObjectURL(f.blob);
      urls.push(url);
      el.querySelector('progress').remove();
      el.querySelector('.tag').textContent = (f.dir === 'in' ? '⬇ Nhận được · ' : '⬆ Đã gửi · ') + fmtSize(f.size);
      const thumb = el.querySelector('.thumb');
      if (f.mime.startsWith('image/')) {
        thumb.textContent = '';
        const img = document.createElement('img');
        img.src = url; img.alt = f.name;
        img.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block';
        thumb.appendChild(img);
      } else thumb.textContent = f.name;

      const actions = el.querySelector('.actions');
      const dl = document.createElement('a');
      dl.className = 'btn primary'; dl.href = url; dl.download = f.name; dl.textContent = 'Tải về';
      actions.appendChild(dl);

      const file = new File([f.blob], f.name, { type: f.mime });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        const sh = document.createElement('button');
        sh.textContent = 'Lưu/Chia sẻ';
        sh.onclick = () => navigator.share({ files: [file] }).catch(() => {});
        actions.appendChild(sh);
      } else if (navigator.clipboard && global.ClipboardItem && f.mime.startsWith('image/')) {
        const cp = document.createElement('button');
        cp.textContent = 'Copy';
        cp.onclick = async () => {
          try {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': toPng(f.blob) })]);
            cp.textContent = 'Đã copy ✓';
          } catch (e) { cp.textContent = 'Lỗi copy'; console.error(e); }
          setTimeout(() => (cp.textContent = 'Copy'), 1500);
        };
        actions.appendChild(cp);
      }
    }

    function fail(id, msg) {
      const el = map.get(id);
      if (el) el.querySelector('.tag').textContent = '⚠ ' + msg;
    }

    function clear() {
      container.innerHTML = '';
      map.clear();
      urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
      refreshEmpty();
    }

    refreshEmpty();
    return { progress, complete, fail, clear };
  }

  global.createItemList = createItemList;
})(window);
