export type EventPhase = "submission" | "review" | "voting" | "results";

export type ReviewStatus = "pending" | "approved" | "rejected";

export interface LandingMetric {
  label: string;
  value: string;
}

export interface PublicPhoto {
  id: string;
  publicToken: string;
  imageSrc: string;
  title: string;
  statement: string;
  accent: string;
  focalLabel: string;
}

export interface QuizQuestionView {
  id: string;
  photoId: string;
  order: number;
  prompt: string;
  answerMm: number;
  answerAov: number;
}

export interface OutingSchedule {
  submissionStartAt: string | null;
  submissionEndAt: string | null;
  reviewStartAt: string | null;
  reviewEndAt: string | null;
  votingStartAt: string | null;
  votingEndAt: string | null;
  resultsStartAt: string | null;
  resultsEndAt: string | null;
}

export interface OutingSummary extends OutingSchedule {
  id: string;
  slug: string;
  title: string;
  description: string;
  resolvedPhase: EventPhase;
  isLive: boolean;
}

export interface LandingView {
  configured: boolean;
  currentPhase: EventPhase;
  title: string;
  subtitle: string;
  outing: OutingSummary | null;
  phaseLabel: string;
  deadlineLabel: string;
  notices: string[];
  metrics: LandingMetric[];
  previewPhotos: PublicPhoto[];
  issues: string[];
}

export interface SubmissionLookup {
  found: boolean;
  batchId?: string;
  submittedAt?: string;
  status?: "active" | "cancelled";
  photos?: Array<{
    id: string;
    filename: string;
    mimeType: string;
    reviewStatus: ReviewStatus;
    cropFree: boolean;
    quizCandidate: boolean;
  }>;
}

export interface VoteView {
  configured: boolean;
  currentPhase: EventPhase;
  isOpen: boolean;
  outing: OutingSummary | null;
  phaseLabel: string;
  photos: PublicPhoto[];
  quizQuestions: QuizQuestionView[];
  issues: string[];
}

export interface AwardSlotResult {
  slot: string;
  category: "vote" | "quiz";
  title: string;
  winnerName: string;
  winnerStudentId: string;
  scoreLabel: string;
  photo?: PublicPhoto;
}

export interface PublishedResultsPayload {
  generatedAt: string;
  voteRanking: Array<{
    personId: string;
    studentId: string;
    name: string;
    votes: number;
    photoId: string;
  }>;
  quizRanking: Array<{
    personId: string;
    studentId: string;
    name: string;
    totalError: number;
    exactMatches: number;
    submittedAt: string;
  }>;
  awards: AwardSlotResult[];
}

export interface ResultsView {
  configured: boolean;
  published: boolean;
  currentPhase: EventPhase;
  outing: OutingSummary | null;
  phaseLabel: string;
  awards: AwardSlotResult[];
  issues: string[];
}

export interface AdminPhotoEntry {
  id: string;
  studentId: string;
  name: string;
  originalFilename: string;
  mimeType: string;
  submittedAt: string;
  reviewStatus: ReviewStatus;
  cropFree: boolean;
  quizCandidate: boolean;
  focalLabel: string;
  cameraLabel: string;
  originalPreviewUrl: string;
  publicPreviewUrl: string;
}

export interface AdminDashboardView {
  configured: boolean;
  authenticated: boolean;
  settings: {
    activeOutingId: string | null;
    notices: string[];
  };
  outings: OutingSummary[];
  activeOuting: OutingSummary | null;
  photos: AdminPhotoEntry[];
  quizQuestions: QuizQuestionView[];
  preparedResults: PublishedResultsPayload | null;
  issues: string[];
}
