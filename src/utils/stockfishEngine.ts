import {
  getAiDifficultyConfig,
  parseBestMoveLine,
  type AiDifficultyId,
  type ParsedUciMove,
} from '../shared/stockfishUci';

/**
 * Official Stockfish 16 WASM single-threaded build (https://github.com/official-stockfish/Stockfish)
 * hosted via jsDelivr CDN, running inside a dedicated Web Worker.
 */
export const STOCKFISH_JS_CDN =
  'https://cdn.jsdelivr.net/npm/stockfish@16.0.0/src/stockfish-nnue-16-single.js';
export const STOCKFISH_WASM_CDN =
  'https://cdn.jsdelivr.net/npm/stockfish@16.0.0/src/stockfish-nnue-16-single.wasm';

export class StockfishWorkerEngine {
  private worker: Worker | null = null;
  private blobUrl: string | null = null;
  private readyPromise: Promise<void> | null = null;
  private activeSearchReject: ((reason?: unknown) => void) | null = null;
  private lineListeners = new Set<(line: string) => void>();

  public async init(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = new Promise<void>((resolve, reject) => {
      try {
        const bootstrap = `importScripts("${STOCKFISH_JS_CDN}");`;
        const blob = new Blob([bootstrap], { type: 'application/javascript' });
        this.blobUrl = URL.createObjectURL(blob);
        const workerUrl = `${this.blobUrl}#${encodeURIComponent(STOCKFISH_WASM_CDN)}`;
        const worker = new Worker(workerUrl);
        this.worker = worker;

        let uciDone = false;
        const initTimeout = window.setTimeout(() => {
          reject(new Error('Stockfish engine timed out while initializing from jsDelivr CDN.'));
        }, 15_000);

        const onLine = (event: MessageEvent) => {
          const line = String(event.data ?? '').trim();
          if (!line) return;

          for (const listener of this.lineListeners) {
            listener(line);
          }

          if (!uciDone && line === 'uciok') {
            uciDone = true;
            // Use built-in Stockfish classical evaluation so zero 40MB NNUE download is required
            worker.postMessage('setoption name Use NNUE value false');
            worker.postMessage('isready');
          } else if (uciDone && line === 'readyok') {
            window.clearTimeout(initTimeout);
            resolve();
          }
        };

        worker.addEventListener('message', onLine);
        worker.addEventListener('error', (err) => {
          window.clearTimeout(initTimeout);
          reject(new Error(err.message || 'Failed to load Stockfish Web Worker from CDN.'));
        });

        worker.postMessage('uci');
      } catch (err) {
        reject(err);
      }
    });

    try {
      await this.readyPromise;
    } catch (err) {
      this.terminate();
      throw err;
    }
  }

  public async newGame(difficultyId: AiDifficultyId): Promise<void> {
    await this.init();
    const cfg = getAiDifficultyConfig(difficultyId);
    this.worker?.postMessage(`setoption name Skill Level value ${cfg.skillLevel}`);
    this.worker?.postMessage('ucinewgame');
    await this.waitReady();
  }

  public async setDifficulty(difficultyId: AiDifficultyId): Promise<void> {
    await this.init();
    const cfg = getAiDifficultyConfig(difficultyId);
    this.worker?.postMessage(`setoption name Skill Level value ${cfg.skillLevel}`);
    await this.waitReady();
  }

  private waitReady(): Promise<void> {
    return new Promise((resolve) => {
      if (!this.worker) {
        resolve();
        return;
      }
      const handler = (line: string) => {
        if (line === 'readyok') {
          this.lineListeners.delete(handler);
          resolve();
        }
      };
      this.lineListeners.add(handler);
      this.worker.postMessage('isready');
    });
  }

  public async findBestMove(
    fen: string,
    difficultyId: AiDifficultyId
  ): Promise<ParsedUciMove | null> {
    await this.init();
    if (!this.worker) return null;

    this.cancelSearch();

    const cfg = getAiDifficultyConfig(difficultyId);
    this.worker.postMessage(`setoption name Skill Level value ${cfg.skillLevel}`);
    this.worker.postMessage(`position fen ${fen}`);

    return new Promise<ParsedUciMove | null>((resolve, reject) => {
      this.activeSearchReject = reject;
      const searchTimeout = window.setTimeout(() => {
        this.lineListeners.delete(onLine);
        this.activeSearchReject = null;
        this.worker?.postMessage('stop');
        reject(new Error('Stockfish search timed out.'));
      }, 15_000);

      const onLine = (line: string) => {
        const parsed = parseBestMoveLine(line);
        if (line.startsWith('bestmove ')) {
          window.clearTimeout(searchTimeout);
          this.lineListeners.delete(onLine);
          this.activeSearchReject = null;
          resolve(parsed);
        }
      };

      this.lineListeners.add(onLine);
      this.worker?.postMessage(`go depth ${cfg.depth} movetime ${cfg.movetimeMs}`);
    });
  }

  public cancelSearch(): void {
    if (this.activeSearchReject) {
      this.worker?.postMessage('stop');
      this.activeSearchReject(new Error('cancelled'));
      this.activeSearchReject = null;
    }
  }

  public terminate(): void {
    this.cancelSearch();
    this.lineListeners.clear();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    if (this.blobUrl) {
      URL.revokeObjectURL(this.blobUrl);
      this.blobUrl = null;
    }
    this.readyPromise = null;
  }
}
