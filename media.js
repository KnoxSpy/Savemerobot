'use strict';
/**
 * Media helpers: fast streaming download, probing, and size-limited
 * compression (ffmpeg) for the Reels feed.
 *
 * Telegram Bot API limits that shape this module:
 *  - bots can send files up to 50 MB (by upload), 20 MB when Telegram
 *    downloads from a URL, and can only *download* files up to 20 MB
 *    through getFile -- the Mini App streams feed videos through getFile,
 *    so feed copies are capped at 15 MB (FEED_LIMIT_BYTES).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
// axios is required lazily (see downloadToFile) so this module's ffmpeg helpers work standalone.

const MB = 1024 * 1024;
const FEED_LIMIT_BYTES = 15 * MB;      // max size stored in the Mini App feed
const USER_SEND_LIMIT_BYTES = 49 * MB; // safely under Telegram's 50 MB bot upload cap
const MAX_SOURCE_BYTES = 250 * MB;     // refuse to download anything bigger than this

function binary(pkg, prop, fallback) {
    try {
        const m = require(pkg);
        const p = prop ? m[prop] : m;
        if (p && fs.existsSync(p)) return p;
    } catch (e) { /* package not installed -> use system binary */ }
    return fallback;
}
const FFMPEG = binary('ffmpeg-static', null, 'ffmpeg');

// ---- tiny semaphore so a small server never runs many encodes at once ----
function createLimiter(max) {
    let active = 0;
    const queue = [];
    const next = () => {
        if (active >= max || queue.length === 0) return;
        active++;
        const { fn, resolve, reject } = queue.shift();
        fn().then(resolve, reject).finally(() => { active--; next(); });
    };
    return (fn) => new Promise((resolve, reject) => { queue.push({ fn, resolve, reject }); next(); });
}
const encodeLimiter = createLimiter(1);

function tmpPath(ext) {
    return path.join(os.tmpdir(), `snap_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`);
}

function safeUnlink(...files) {
    files.filter(Boolean).forEach(f => fs.unlink(f, () => {}));
}

function run(bin, args, { timeoutMs = 120000 } = {}) {
    return new Promise((resolve, reject) => {
        const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
        let out = '', err = '';
        const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('process timeout')); }, timeoutMs);
        child.stdout.on('data', d => { out += d; });
        child.stderr.on('data', d => { err = (err + d).slice(-4000); });
        child.on('error', e => { clearTimeout(timer); reject(e); });
        child.on('close', code => {
            clearTimeout(timer);
            code === 0 ? resolve(out) : reject(new Error(`${path.basename(bin)} exited ${code}: ${err.slice(-300)}`));
        });
    });
}

/**
 * Streams a remote file straight to disk (no big buffers in RAM).
 * Aborts when the file grows past maxBytes or stalls.
 */
async function downloadToFile(url, destPath, { maxBytes = MAX_SOURCE_BYTES, headers = {}, timeoutMs = 60000, onProgress } = {}) {
    const axios = require('axios');
    const res = await axios.get(url, {
        responseType: 'stream',
        timeout: 20000,
        maxRedirects: 5,
        headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36', ...headers },
        validateStatus: s => s >= 200 && s < 300
    });
    const declared = parseInt(res.headers['content-length'] || '0', 10);
    if (declared && declared > maxBytes) {
        res.data.destroy();
        const e = new Error('FILE_TOO_LARGE'); e.code = 'FILE_TOO_LARGE'; throw e;
    }
    await new Promise((resolve, reject) => {
        const out = fs.createWriteStream(destPath);
        let size = 0;
        let idle = setTimeout(() => fail(new Error('download stalled')), timeoutMs);
        const finish = (fn, v) => { clearTimeout(idle); fn(v); };
        const fail = (e) => { res.data.destroy(); out.destroy(); finish(reject, e); };
        res.data.on('data', chunk => {
            size += chunk.length;
            if (onProgress && declared) onProgress(Math.min(1, size / declared));
            clearTimeout(idle);
            idle = setTimeout(() => fail(new Error('download stalled')), timeoutMs);
            if (size > maxBytes) { const e = new Error('FILE_TOO_LARGE'); e.code = 'FILE_TOO_LARGE'; fail(e); }
        });
        res.data.on('error', fail);
        out.on('error', fail);
        out.on('finish', () => finish(resolve));
        res.data.pipe(out);
    });
    return { size: fs.statSync(destPath).size, contentType: res.headers['content-type'] || '' };
}

/** ffmpeg prints stream info on stderr (and exits 1 when no output is given). */
function ffmpegInfo(file, timeoutMs = 20000) {
    return new Promise((resolve) => {
        const child = spawn(FFMPEG, ['-hide_banner', '-i', file], { stdio: ['ignore', 'ignore', 'pipe'] });
        let err = '';
        const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
        child.stderr.on('data', d => { err += d; });
        child.on('error', () => { clearTimeout(timer); resolve(''); });
        child.on('close', () => { clearTimeout(timer); resolve(err); });
    });
}

/** Reads duration / dimensions / audio presence (needed for Telegram + compression maths). */
async function probe(file) {
    const text = await ffmpegInfo(file);
    const dur = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(text);
    const duration = dur ? (+dur[1]) * 3600 + (+dur[2]) * 60 + parseFloat(dur[3]) : 0;
    const vline = (text.split('\n').find(l => /Stream #.*Video:/.test(l))) || '';
    const codec = (/Video:\s*([a-z0-9_]+)/i.exec(vline) || [])[1] || '';
    const dims = /\b(\d{2,5})x(\d{2,5})\b/.exec(vline.replace(/\b0x[0-9a-f]+/gi, ''));
    let w = dims ? parseInt(dims[1], 10) : 0, h = dims ? parseInt(dims[2], 10) : 0;
    const rot = /rotat(?:e|ion of)\s*:?\s*(-?\d+)/i.exec(text);
    if (rot && Math.abs(parseInt(rot[1], 10)) % 180 === 90) { const t = w; w = h; h = t; }
    return {
        duration, width: w, height: h,
        hasAudio: /Stream #.*Audio:/.test(text),
        codec: codec.toLowerCase()
    };
}

function pickShortSide(videoKbps) {
    if (videoKbps >= 2600) return 1080;
    if (videoKbps >= 1300) return 720;
    if (videoKbps >= 650) return 540;
    return 360;
}

/**
 * Re-encodes `input` so the result is <= limitBytes.
 * Bitrate is derived from duration, resolution steps down when the budget is
 * tight, and the encode is retried at a lower bitrate if it still overshoots.
 * Last resort: hard-trim with -fs (cut) so the limit is always honoured.
 */
function compressToLimit(input, limitBytes, info) {
    return encodeLimiter(async () => {
        const meta = info || await probe(input);
        const duration = meta.duration || 30;
        const audioKbps = meta.hasAudio ? (duration > 180 ? 64 : 96) : 0;
        let factor = 0.90; // leave container overhead headroom
        let lastOut = null;

        for (let attempt = 0; attempt < 3; attempt++) {
            const totalKbps = (limitBytes * 8 * factor) / duration / 1000;
            const videoKbps = Math.max(90, Math.floor(totalKbps - audioKbps));
            const short = pickShortSide(videoKbps);
            const out = tmpPath('.mp4');
            const vf = `scale=w='if(gt(iw,ih),-2,min(${short},iw))':h='if(gt(iw,ih),min(${short},ih),-2)':flags=bicubic,format=yuv420p`;
            const args = [
                '-y', '-hide_banner', '-loglevel', 'error', '-i', input,
                '-map', '0:v:0', ...(meta.hasAudio ? ['-map', '0:a:0'] : []),
                '-vf', vf,
                '-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'main',
                '-crf', '23', '-maxrate', `${videoKbps}k`, '-bufsize', `${videoKbps * 2}k`,
                '-threads', '2',
                ...(meta.hasAudio ? ['-c:a', 'aac', '-b:a', `${audioKbps}k`, '-ac', '2'] : ['-an']),
                '-movflags', '+faststart',
                // On the final attempt also hard-limit the output size (cuts the tail if needed).
                ...(attempt === 2 ? ['-fs', String(limitBytes - 64 * 1024)] : []),
                out
            ];
            const timeoutMs = Math.min(240000, 30000 + duration * 2500);
            try {
                await run(FFMPEG, args, { timeoutMs });
            } catch (e) {
                safeUnlink(out);
                if (attempt === 2) throw e;
                factor *= 0.8;
                continue;
            }
            const size = fs.statSync(out).size;
            if (lastOut) safeUnlink(lastOut);
            lastOut = out;
            if (size <= limitBytes) return { file: out, size };
            factor *= (limitBytes / size) * 0.92; // aim lower next time
        }
        const size = fs.statSync(lastOut).size;
        return { file: lastOut, size };
    });
}

/** Extracts an MP3 track (used when the source has no separate audio link). */
function extractAudio(input, kbps = 128) {
    return encodeLimiter(async () => {
        const out = tmpPath('.mp3');
        await run(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-i', input, '-vn', '-c:a', 'libmp3lame', '-b:a', `${kbps}k`, out], { timeoutMs: 90000 });
        return { file: out, size: fs.statSync(out).size };
    });
}

module.exports = {
    MB, FEED_LIMIT_BYTES, USER_SEND_LIMIT_BYTES, MAX_SOURCE_BYTES,
    tmpPath, safeUnlink, downloadToFile, probe, compressToLimit, extractAudio, createLimiter, FFMPEG
};
