export interface ImageMetadata {
  id: string;
  imageId: string;
  url: string;
  createdAt: Date;
}

export interface ImageRepository {
  register: (imageId: string, url: string) => Promise<ImageMetadata>;
}

export interface ImageHost {
  createUploadUrl: () => Promise<{ uploadURL: string; imageId: string }>;
  imageUrl: (imageId: string) => string;
}
