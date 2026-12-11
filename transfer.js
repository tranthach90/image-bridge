// Giao thức gửi file qua một kết nối PeerJS (serialization: "raw").
// Dùng chung cho extension (máy tính) và trang web điện thoại.
// meta (JSON) -> các khối ArrayBuffer -> end (JSON)
(function (global) {
  const CHUNK = 64 * 1024;
  const HIGH_WATER = 4 * 1024 * 1024;

  class ImageTransfer {
    constructor(conn, handlers) {
      this.conn = conn;
      this.h = handlers || {};
      this.queue = Promise.resolve();
      this.incoming = null;
      conn.on('data', (d) => this._onData(d));
    }

    sendFile(file) {
      this.queue = this.queue.then(() => this._send(file)).catch((e) => {
        console.error(e);
        this.h.onError && this.h.onError(e);
      });
      return this.queue;
    }

    async _waitDrain() {
      const dc = this.conn.dataChannel;
      if (!dc || dc.bufferedAmount < HIGH_WATER) return;
      dc.bufferedAmountLowThreshold = HIGH_WATER / 4;
      await new Promise((res) => {
        const done = () => { dc.removeEventListener('bufferedamountlow', done); res(); };
        dc.addEventListener('bufferedamountlow', done);
      });
    }

    async _send(file) {
      const id = Math.random().toString(36).slice(2);
      const name = file.name || 'image-' + Date.now() + '.png';
      const mime = file.type || 'application/octet-stream';
      this.conn.send(JSON.stringify({ t: 'meta', id, name, mime, size: file.size }));
      const buf = await file.arrayBuffer();
      for (let off = 0; off < buf.byteLength; off += CHUNK) {
        await this._waitDrain();
        if (!this.conn.open) throw new Error('Mất kết nối khi đang gửi');
        this.conn.send(buf.slice(off, off + CHUNK));
        this.h.onProgress && this.h.onProgress({ dir: 'out', id, name, done: Math.min(off + CHUNK, buf.byteLength), total: buf.byteLength });
      }
      if (buf.byteLength === 0) this.h.onProgress && this.h.onProgress({ dir: 'out', id, name, done: 0, total: 0 });
      this.conn.send(JSON.stringify({ t: 'end', id }));
      this.h.onSent && this.h.onSent({ id, name, mime, size: file.size, blob: file });
    }

    _onData(d) {
      if (typeof d === 'string') {
        let msg;
        try { msg = JSON.parse(d); } catch { return; }
        if (msg.t === 'meta') {
          this.incoming = { ...msg, parts: [], got: 0 };
          this.h.onProgress && this.h.onProgress({ dir: 'in', id: msg.id, name: msg.name, done: 0, total: msg.size });
        } else if (msg.t === 'end' && this.incoming && this.incoming.id === msg.id) {
          const f = this.incoming;
          this.incoming = null;
          const blob = new Blob(f.parts, { type: f.mime });
          this.h.onFile && this.h.onFile({ id: f.id, name: f.name, mime: f.mime, size: blob.size, blob });
        }
        return;
      }
      if (!this.incoming) return;
      const chunk = d instanceof ArrayBuffer ? d : (d.buffer ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d);
      this.incoming.parts.push(chunk);
      this.incoming.got += chunk.byteLength || chunk.size || 0;
      this.h.onProgress && this.h.onProgress({ dir: 'in', id: this.incoming.id, name: this.incoming.name, done: this.incoming.got, total: this.incoming.size });
    }
  }

  global.ImageTransfer = ImageTransfer;
})(typeof window !== 'undefined' ? window : globalThis);
