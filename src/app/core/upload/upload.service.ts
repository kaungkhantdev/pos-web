import { inject, Service } from '@angular/core';
import { API_URL } from '../api/api.config';
import { HttpClient } from '@angular/common/http';
import { UploadRequest, UploadResponse } from './upload.model';
import { map, Observable } from 'rxjs';
import { ApiResponse } from '../api/api.types';

@Service()
export class UploadService {
  private api = inject(API_URL);
  private http = inject(HttpClient);

  /** POST /upload/image as multipart/form-data; returns the photo's public URL */
  uploadImage(req: UploadRequest): Observable<UploadResponse> {
    const body = new FormData();
    body.append('folder', req.folder);
    body.append('file', req.file);
    // no Content-Type header: the browser sets multipart/form-data with its boundary
    return this.http
      .post<ApiResponse<UploadResponse>>(`${this.api}/upload/image`, body)
      .pipe(map(({ data }) => data));
  }
}
