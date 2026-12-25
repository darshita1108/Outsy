// OUTSY Profile Photo Quality & Front-Face Alignment Checker.
// Pure validation helper that runs reliably in Expo Go & Web without native-only face-detection dependencies.
// Note: Does NOT falsely claim AI biometric verification — guides users to upload clear front-face photos
// and flags technical issues (low resolution, extreme landscape/panoramic crop, missing file) immediately.
// Ready to connect directly to server-side AWS Rekognition / Cloud Vision / ML Kit when configured.

export interface PhotoQualityResult {
  ok: boolean;
  warnings: string[];
  errors: string[];
  status: 'ready_for_review' | 'needs_retake';
}

export interface PhotoMetaInput {
  width?: number | null;
  height?: number | null;
  fileSize?: number | null;
  mimeType?: string | null;
  uri: string;
}

const MIN_DIMENSION_PX = 400;
const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB

export function validateProfilePhotoQuality(meta: PhotoMetaInput): PhotoQualityResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!meta.uri || !meta.uri.trim()) {
    return {
      ok: false,
      errors: ['No photo selected. Please choose a clear photo of your face.'],
      warnings: [],
      status: 'needs_retake',
    };
  }

  if (meta.mimeType && !/^image\/(jpeg|jpg|png|webp|heic|heif)$/i.test(meta.mimeType)) {
    errors.push('Unsupported image format. Please upload a JPG, PNG, or WebP photo.');
  }

  if (meta.fileSize != null && meta.fileSize > MAX_FILE_SIZE_BYTES) {
    errors.push('Photo is larger than 8 MB. Please pick a smaller image.');
  }

  if (meta.width != null && meta.height != null && meta.width > 0 && meta.height > 0) {
    if (meta.width < MIN_DIMENSION_PX || meta.height < MIN_DIMENSION_PX) {
      errors.push('Photo resolution is too low. Please upload a clearer photo (at least 400×400 px).');
    }

    const ratio = meta.width / meta.height;
    if (ratio > 1.8) {
      warnings.push('This photo is very wide — try a portrait or square photo so your face stays centered.');
    } else if (ratio < 0.45) {
      warnings.push('This photo is very tall — try cropping closer around your face.');
    }
  }

  const ok = errors.length === 0;
  return {
    ok,
    errors,
    warnings,
    status: ok ? 'ready_for_review' : 'needs_retake',
  };
}

export const FRONT_FACE_CHECKLIST = [
  'Face clearly visible & centered inside the oval guide',
  'Good lighting — avoid heavy shadows or backlighting',
  'Solo photo (no group shots) & no sunglasses',
] as const;
