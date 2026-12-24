export type OutingMode = "competition" | "gallery";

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

export interface GalleryPhoto extends PublicPhoto {
  photographerName: string;
}

export interface ResultPhoto extends GalleryPhoto {
  photographerStudentId: string;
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
  submissionEndAt?: string | null;
  submissionStartAt: string | null;
  reviewStartAt: string | null;
  votingStartAt: string | null;
  resultsStartAt: string | null;
}

export interface OutingSummary extends OutingSchedule {
  mode: OutingMode;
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
  secondaryScoreLabel?: string;
  photo?: PublicPhoto;
}

export interface ResultsSummary {
  totalVoters: number;
  totalPhotoSubmitters: number;
}

export interface ResultsQuizQuestion {
  id: string;
  order: number;
  photoId: string;
  answerMm: number;
}

export interface QuizRankingResult {
  personId: string;
  studentId: string;
  name: string;
  totalError: number;
  exactMatches: number;
  submittedAt: string;
  answers: Array<{
    questionId: string;
    guessedMm: number | null;
    errorDegrees: number | null;
  }>;
}

export interface ResultsParticipant {
  personId: string;
  studentId: string;
  name: string;
}

export interface VoteBallotResult extends ResultsParticipant {
  selectedPhotoIds: string[];
}

export interface VoteRankingResult extends ResultsParticipant {
  votes: number;
  totalVotesReceived: number;
  photoId: string;
  selectedBy: ResultsParticipant[];
}

export interface PublishedResultsPayload {
  generatedAt: string;
  summary: ResultsSummary;
  voters: ResultsParticipant[];
  photoSubmitters: ResultsParticipant[];
  photos: ResultPhoto[];
  quizPhotos: ResultPhoto[];
  quizQuestions: ResultsQuizQuestion[];
  voteBallots: VoteBallotResult[];
  voteRanking: VoteRankingResult[];
  quizRanking: QuizRankingResult[];
  awards: AwardSlotResult[];
}

export interface ResultsView {
  configured: boolean;
  published: boolean;
  currentPhase: EventPhase;
  outing: OutingSummary | null;
  phaseLabel: string;
  summary: ResultsSummary;
  voters: ResultsParticipant[];
  photoSubmitters: ResultsParticipant[];
  photos: ResultPhoto[];
  quizPhotos: ResultPhoto[];
  quizQuestions: ResultsQuizQuestion[];
  quizRanking: QuizRankingResult[];
  awards: AwardSlotResult[];
  issues: string[];
}

export interface OutingLink {
  slug: string;
  title: string;
}

export interface OutingLinks {
  active: OutingLink | null;
  past: OutingLink[];
}

export type PastOutingView =
  | { kind: "active" }
  | { kind: "gallery"; title: string; photos: GalleryPhoto[] }
  | { kind: "results"; title: string; results: ResultsView };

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
  cameraLabel: string;
  cameraModelLabel: string;
  lensLabel: string;
  focalLabel: string;
  resolutionLabel: string;
  fileSizeLabel: string;
  capturedAt: string | null;
  previewSrc: string;
  originalUrl: string;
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
