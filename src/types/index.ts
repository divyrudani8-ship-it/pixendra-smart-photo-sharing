export type UserRole = "customer" | "photographer" | "admin";
export type UserStatus = "active" | "suspended" | "deleted";

export interface AuthSession {
  userId: string;
  email: string | null;
  phone: string | null;
  role: UserRole;
  fullName: string;
  photographerId?: string | null;
}

export interface PhotoDTO {
  id: string;
  eventId: string | null;
  groupId: string | null;
  albumId: string | null;
  folderId: string | null;
  originalFilename: string;
  signedUrl: string;
  thumbnailUrl: string;
  width: number | null;
  height: number | null;
  sizeBytes: number;
  aiStatus: string;
  aiFacesCount: number;
  priceCents: number;
  isForSale: boolean;
  isWatermarked: boolean;
  viewCount: number;
  downloadCount: number;
  createdAt: string;
  similarityScore?: number;
  isFavorite?: boolean;
}
