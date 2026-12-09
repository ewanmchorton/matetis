export function hasPracticeContent(practice: { body: string; hasAudio: boolean; hasVideo: boolean }) {
  return Boolean(practice.body.trim() || practice.hasAudio || practice.hasVideo);
}
