import { ChildProcess, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export type TunnelStatus = 'idle' | 'downloading' | 'starting' | 'running' | 'error';

export interface TunnelStateSnapshot {
  supported: boolean;
  status: TunnelStatus;
  url: string | null;
  error: string | null;
  downloadProgress: number | null;
}

const TRY_CLOUDFLARE_RE = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i;

function getCloudflaredAssetName(): string | null {
  const { platform, arch } = process;
  if (platform === 'win32') {
    return arch === 'ia32' ? 'cloudflared-windows-386.exe' : 'cloudflared-windows-amd64.exe';
  }
  if (platform === 'linux') {
    if (arch === 'arm64') return 'cloudflared-linux-arm64';
    if (arch === 'arm') return 'cloudflared-linux-arm';
    return 'cloudflared-linux-amd64';
  }
  if (platform === 'darwin') {
    return arch === 'arm64' ? 'cloudflared-darwin-arm64.tgz' : 'cloudflared-darwin-amd64.tgz';
  }
  return null;
}

function getCacheBinPath(): string {
  const binDir = path.join(os.homedir(), '.dong-doi-quy-quai', 'bin');
  const fileName = process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';
  return path.join(binDir, fileName);
}

function hasSystemCloudflared(): boolean {
  try {
    const cmd = process.platform === 'win32' ? 'where' : 'which';
    const res = spawnSync(cmd, ['cloudflared'], { stdio: 'ignore', windowsHide: true });
    return res.status === 0;
  } catch {
    return false;
  }
}

export class InternetTunnelManager {
  private proc: ChildProcess | null = null;
  private status: TunnelStatus = 'idle';
  private url: string | null = null;
  private error: string | null = null;
  private downloadProgress: number | null = null;
  private startPromise: Promise<TunnelStateSnapshot> | null = null;
  private stopping = false;

  public isSupported(): boolean {
    return process.platform === 'win32' || process.platform === 'linux';
  }

  public getState(): TunnelStateSnapshot {
    return {
      supported: this.isSupported(),
      status: this.status,
      url: this.url,
      error: this.error,
      downloadProgress: this.downloadProgress,
    };
  }

  private async ensureBinary(): Promise<string> {
    if (hasSystemCloudflared()) {
      return 'cloudflared';
    }

    const cachedPath = getCacheBinPath();
    if (fs.existsSync(cachedPath)) {
      const stat = fs.statSync(cachedPath);
      if (stat.size > 5_000_000) {
        if (process.platform !== 'win32') {
          try {
            fs.chmodSync(cachedPath, 0o755);
          } catch {
            // Ignore chmod error
          }
        }
        return cachedPath;
      }
    }

    const asset = getCloudflaredAssetName();
    if (!asset || asset.endsWith('.tgz')) {
      throw new Error('Hệ điều hành này chưa hỗ trợ tự tải cloudflared.');
    }

    const downloadUrl = `https://github.com/cloudflare/cloudflared/releases/latest/download/${asset}`;
    this.status = 'downloading';
    this.downloadProgress = 0;
    this.error = null;

    fs.mkdirSync(path.dirname(cachedPath), { recursive: true });
    const tmpPath = `${cachedPath}.tmp`;

    const response = await fetch(downloadUrl, { redirect: 'follow' });
    if (!response.ok || !response.body) {
      throw new Error(`Không thể tải công cụ tunnel (HTTP ${response.status}). Kiểm tra mạng Internet.`);
    }

    const totalBytes = Number(response.headers.get('content-length') || 0);
    let receivedBytes = 0;
    const writeStream = fs.createWriteStream(tmpPath);

    try {
      const reader = response.body.getReader();
      while (true) {
        if (this.stopping) {
          await reader.cancel();
          throw new Error('Đã hủy mở đường hầm.');
        }
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          receivedBytes += value.byteLength;
          writeStream.write(Buffer.from(value));
          if (totalBytes > 0) {
            this.downloadProgress = Math.min(99, Math.round((receivedBytes / totalBytes) * 100));
          }
        }
      }

      await new Promise<void>((resolve, reject) => {
        writeStream.on('finish', resolve);
        writeStream.on('error', reject);
        writeStream.end();
      });

      if (fs.existsSync(cachedPath)) {
        fs.unlinkSync(cachedPath);
      }
      fs.renameSync(tmpPath, cachedPath);
      if (process.platform !== 'win32') {
        fs.chmodSync(cachedPath, 0o755);
      }
      this.downloadProgress = 100;
      return cachedPath;
    } catch (err) {
      try {
        writeStream.destroy();
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup errors
      }
      throw err;
    }
  }

  public async start(localPort: number): Promise<TunnelStateSnapshot> {
    if (!this.isSupported()) {
      this.status = 'error';
      this.error = 'Chỉ hỗ trợ tự mở link Internet trên Windows và Linux.';
      return this.getState();
    }

    if (this.status === 'running' && this.url && this.proc) {
      return this.getState();
    }

    if (this.startPromise) {
      return this.startPromise;
    }

    this.stopping = false;
    this.error = null;
    this.url = null;

    this.startPromise = this.runStart(localPort).finally(() => {
      this.startPromise = null;
    });

    return this.startPromise;
  }

  private async runStart(localPort: number): Promise<TunnelStateSnapshot> {
    try {
      const binPath = await this.ensureBinary();
      if (this.stopping) {
        this.status = 'idle';
        return this.getState();
      }

      this.status = 'starting';
      this.downloadProgress = null;

      const child = spawn(
        binPath,
        ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${localPort}`],
        {
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
        },
      );
      this.proc = child;

      const url = await new Promise<string>((resolve, reject) => {
        let settled = false;
        let lastLines = '';

        const finishOk = (foundUrl: string) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          resolve(foundUrl);
        };

        const finishErr = (msg: string) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          reject(new Error(msg));
        };

        const timeout = setTimeout(() => {
          finishErr('Quá thời gian chờ Cloudflare tạo link (30s). Hãy thử bấm lại.');
        }, 30_000);

        const onChunk = (chunk: Buffer) => {
          const text = chunk.toString('utf8');
          lastLines = (lastLines + text).slice(-600);
          const match = text.match(TRY_CLOUDFLARE_RE);
          if (match) {
            finishOk(match[0]);
          }
        };

        child.stdout?.on('data', onChunk);
        child.stderr?.on('data', onChunk);

        child.once('error', (err) => {
          finishErr(`Không thể chạy cloudflared: ${err.message}`);
        });

        child.once('exit', (code) => {
          if (this.proc === child) {
            this.proc = null;
          }
          if (!settled) {
            finishErr(
              `Đường hầm tự đóng (mã ${code ?? 'unknown'}). ${lastLines.trim().slice(-140)}`,
            );
          } else if (!this.stopping) {
            this.status = 'idle';
            this.url = null;
          }
        });
      });

      if (this.stopping) {
        await this.stop();
        return this.getState();
      }

      this.url = url;
      this.status = 'running';
      this.error = null;
      return this.getState();
    } catch (err) {
      await this.killChildOnly();
      if (this.stopping) {
        this.status = 'idle';
        this.error = null;
      } else {
        this.status = 'error';
        this.error = err instanceof Error ? err.message : String(err);
      }
      this.url = null;
      this.downloadProgress = null;
      return this.getState();
    }
  }

  private async killChildOnly(): Promise<void> {
    const child = this.proc;
    this.proc = null;
    if (!child) return;

    try {
      child.kill('SIGTERM');
    } catch {
      // Ignore
    }

    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      child.once('exit', finish);
      setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {
          // Ignore
        }
        finish();
      }, 1500);
    });
  }

  public async stop(): Promise<TunnelStateSnapshot> {
    this.stopping = true;
    await this.killChildOnly();
    this.status = 'idle';
    this.url = null;
    this.error = null;
    this.downloadProgress = null;
    return this.getState();
  }
}
