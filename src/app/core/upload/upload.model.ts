export interface UploadRequest {
  folder: string;
  file: File
}

export interface UploadResponse {
  url: string;
}
