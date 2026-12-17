import { mkdir } from 'node:fs/promises';
import { FirestoreAnalysisJobStore, type Job } from './jobs/store';
import { loadConfig, type AppConfig } from './config';
import { toApiError } from './errors';
import { createFirestore, createGoogleIdTokenProvider } from './services/auth';
import { audioCacheDirectory, TemporaryAudioCache } from './services/audio-cache';
import { createAnalyzerClient, type AnalyzerClient } from './services/analyzer';
import {
  analyzeUpload,
  analyzeYoutube,
  type AnalysisDeps,
  type ProgressReporter,
} from './services/analysis';
import { FirestoreAnalysisInputStore } from './services/cloud-run-analysis';
import { FirestoreAnalysisCache } from './services/analysis-cache';
import { FirestoreAnalysisLogStore } from './services/analysis-log';
import { createMediaTools } from './services/media';
import type { AnalysisResult } from './types';
import type { Firestore } from '@google-cloud/firestore';

const JOB_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ProgressQueue {
  report: ProgressReporter;
  flush: () => Promise<void>;
  settle: () => Promise<void>;
}

function createProgressQueue(store: FirestoreAnalysisJobStore, jobId: string): ProgressQueue {
  let writes = Promise.resolve();
  return {
    report(progress) {
      writes = writes
        .then(() => store.update(jobId, { progress }))
        .then(() => undefined);
    },
    flush: () => writes,
    settle: () => writes.catch(() => undefined),
  };
}

function createServices(config: AppConfig): {
  tools: ReturnType<typeof createMediaTools>;
  analyzer: AnalyzerClient;
  audioCache: TemporaryAudioCache;
} {
  const tools = createMediaTools(config);
  const audioCache = new TemporaryAudioCache({
    directory: audioCacheDirectory(config.tempDir),
    workspaceRoot: config.tempDir,
    ttlMs: config.audioCacheTtlMinutes * 60_000,
    tools,
  });
  const analyzerTokenProvider =
    config.analyzerAuth === 'google' ? createGoogleIdTokenProvider(config.analyzerUrl) : undefined;
  const analyzer = createAnalyzerClient(
    config.analyzerUrl,
    fetch,
    config.analyzerToken,
    analyzerTokenProvider,
  );
  return { tools, analyzer, audioCache };
}

async function analyzeJob(
  job: Job,
  config: AppConfig,
  services: { tools: ReturnType<typeof createMediaTools>; analyzer: AnalyzerClient; audioCache: TemporaryAudioCache },
  inputStore: FirestoreAnalysisInputStore,
  report: ProgressReporter,
): Promise<AnalysisResult> {
  const dependencies: AnalysisDeps = { config, ...services };
  if (job.source.type === 'youtube') {
    return analyzeYoutube(job.source.videoId, dependencies, report);
  }
  if (job.source.type === 'upload' && job.inputChunkCount) {
    const payload = await inputStore.get(job.id, job.inputChunkCount);
    return analyzeUpload(job.source.filename, payload, dependencies, report);
  }
  throw new Error('Analysis job has an unsupported source');
}

async function storeSuccess(
  firestore: Firestore,
  store: FirestoreAnalysisJobStore,
  job: Job,
  result: AnalysisResult,
): Promise<void> {
  if (job.source.type === 'youtube') {
    const cache = new FirestoreAnalysisCache(firestore);
    await cache.set(job.source.videoId, result.analyzerVersion, result);
    await store.indexVideo(job.source.videoId, job.id, result.analyzerVersion);
  }
  if (job.requestedBy) {
    const logSource = result.source;
    await new FirestoreAnalysisLogStore(firestore).record({
      ...job.requestedBy,
      kind: logSource.type,
      ...(logSource.type === 'youtube'
        ? {
            videoId: logSource.videoId,
            ...(logSource.title ? { title: logSource.title } : {}),
          }
        : { filename: logSource.filename }),
      duration: result.duration,
      chords: result.segments.filter((segment) => segment.chord !== null).length,
      analyzerVersion: result.analyzerVersion,
    });
  }
  await store.update(job.id, { status: 'done', progress: 100, result });
  console.info(`[analysis-worker] ${job.id} done`);
}

async function markFailed(
  store: FirestoreAnalysisJobStore,
  jobId: string,
  error: unknown,
): Promise<void> {
  const apiError = toApiError(error);
  await store.update(jobId, {
    status: 'error',
    error: { code: apiError.code, message: apiError.message },
  });
  console.error(`[analysis-worker] ${jobId} failed (${apiError.code})`);
  process.exitCode = 1;
}

async function run(): Promise<void> {
  const config = loadConfig();
  const jobId = process.env.ANALYSIS_JOB_ID ?? '';
  if (!JOB_ID_PATTERN.test(jobId)) throw new Error('A valid ANALYSIS_JOB_ID is required');

  const firestore = createFirestore(config);
  const store = new FirestoreAnalysisJobStore(firestore);
  const inputStore = new FirestoreAnalysisInputStore(firestore);
  const job = await store.get(jobId);
  if (!job) throw new Error('Analysis job not found');
  if (job.status === 'done' || job.status === 'error') return;

  await store.update(job.id, { status: 'processing', progress: 1 });
  const services = createServices(config);
  const progress = createProgressQueue(store, job.id);
  try {
    await mkdir(config.tempDir, { recursive: true });
    const result = await analyzeJob(job, config, services, inputStore, progress.report);
    await progress.flush();
    await storeSuccess(firestore, store, job, result);
  } catch (error) {
    await markFailed(store, job.id, error);
  } finally {
    await progress.settle();
    if (job.inputChunkCount) {
      await inputStore.delete(job.id, job.inputChunkCount).catch(() => undefined);
    }
  }
}

await run();
