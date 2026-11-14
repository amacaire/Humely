"use client";

import { createContext, useContext } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, apiUpload, getApiOrigin, publicApiUrl } from '../../lib/api';
import type { TrainingScopeConfig } from '../../lib/training-scope';

/**
 * How a document or a video is reached from where it is shown. The learner's page resolves it through their own link (synchronous, no expiry); the
 * studio and its preview ask the API for a short-lived address (see CourseFileService.grant). Both give the same thing to the views: a URL, or
 * `undefined` while it is being fetched.
 */
export type FileUrlHook = (assetId: string, download?: boolean) => string | undefined;

const noFiles: FileUrlHook = () => undefined;
const CourseFilesContext = createContext<FileUrlHook>(noFiles);
export const CourseFilesProvider = CourseFilesContext.Provider;

/** The address of an uploaded file, or undefined when there is none (nothing uploaded yet, or still loading). The resolver is called on every render,
 * whether or not there is a file yet — it is a hook, and an author's upload must not change how many hooks a render runs. */
export function useCourseFileUrl(assetId: string, download = false): string | undefined {
  const resolve = useContext(CourseFilesContext);
  return resolve(assetId, download);
}

/** A learner's file hook: their link already authorises the file, nothing to fetch. */
export function learnerFileUrlHook(courseBase: string): FileUrlHook {
  return (assetId, download) => !assetId ? undefined : publicApiUrl(`${courseBase}/files/${encodeURIComponent(assetId)}${download ? '?download=1' : ''}`);
}

/** The studio's file hook for one course: one short-lived address per file, renewed before it expires. */
export function studioFileUrlHook(scope: TrainingScopeConfig, trainingId: string): FileUrlHook {
  return function useStudioFileUrl(assetId, download) {
    const query = useQuery<{ path: string }>({
      queryKey: [scope.queryRoot, 'file-grant', trainingId, assetId],
      queryFn: () => apiFetch(`${scope.apiBase}/${trainingId}/files/${assetId}/access`),
      staleTime: 10 * 60_000,
      gcTime: 12 * 60_000,
      retry: false,
      enabled: assetId !== '',
    });
    return assetId && query.data ? `${getApiOrigin()}${query.data.path}${download ? '?download=1' : ''}` : undefined;
  };
}

export type UploadedFile = { assetId: string; name: string; mime: string; size: number; kind: 'document' | 'video' | 'captions' };

/** Sends one file to the course's private storage. Rejects with the API's own message (format, size…). */
export function uploadCourseFile(scope: TrainingScopeConfig, trainingId: string, kind: UploadedFile['kind'], file: File): Promise<UploadedFile> {
  return apiUpload<UploadedFile>(`${scope.apiBase}/${trainingId}/files?kind=${kind}`, file);
}
