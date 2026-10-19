import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import type { OutingMode, PublishedResultsPayload, ReviewStatus } from "@/lib/types";

export const eventSettings = pgTable("event_settings", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  subtitle: text("subtitle").notNull(),
  activeOutingId: text("active_outing_id"),
  notices: jsonb("notices").$type<string[]>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

export const outings = pgTable(
  "outings",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull(),
    mode: text("mode").$type<OutingMode>().notNull().default("competition"),
    title: text("title").notNull(),
    description: text("description").notNull(),
    submissionStartAt: timestamp("submission_start_at", { withTimezone: true }),
    submissionEndAt: timestamp("submission_end_at", { withTimezone: true }),
    reviewStartAt: timestamp("review_start_at", { withTimezone: true }),
    reviewEndAt: timestamp("review_end_at", { withTimezone: true }),
    votingStartAt: timestamp("voting_start_at", { withTimezone: true }),
    votingEndAt: timestamp("voting_end_at", { withTimezone: true }),
    resultsStartAt: timestamp("results_start_at", { withTimezone: true }),
    resultsEndAt: timestamp("results_end_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [uniqueIndex("outings_slug_idx").on(table.slug)],
);

export const people = pgTable(
  "people",
  {
    id: text("id").primaryKey(),
    studentId: text("student_id").notNull(),
    name: text("name").notNull(),
    normalizedKey: text("normalized_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [uniqueIndex("people_normalized_key_idx").on(table.normalizedKey)],
);

export const submissionBatches = pgTable("submission_batches", {
  id: text("id").primaryKey(),
  outingId: text("outing_id").notNull(),
  personId: text("person_id").notNull(),
  editTokenHash: text("edit_token_hash").notNull(),
  status: text("status").notNull(),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull(),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
});

export const photos = pgTable(
  "photos",
  {
    id: text("id").primaryKey(),
    outingId: text("outing_id").notNull(),
    submissionBatchId: text("submission_batch_id").notNull(),
    originalPath: text("original_path").notNull(),
    publicPath: text("public_path"),
    mimeType: text("mime_type").notNull(),
    originalFilename: text("original_filename").notNull(),
    publicToken: text("public_token").notNull(),
    exif: jsonb("exif").$type<Record<string, unknown>>().notNull(),
    cameraLabel: text("camera_label").notNull(),
    focalLength: doublePrecision("focal_length"),
    focalLength35: doublePrecision("focal_length_35"),
    reviewStatus: text("review_status").$type<ReviewStatus>().notNull(),
    cropFree: boolean("crop_free").notNull().default(false),
    quizCandidate: boolean("quiz_candidate").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [uniqueIndex("photos_public_token_idx").on(table.publicToken)],
);

export const quizQuestions = pgTable(
  "quiz_questions",
  {
    id: text("id").primaryKey(),
    outingId: text("outing_id").notNull(),
    photoId: text("photo_id").notNull(),
    order: integer("display_order").notNull(),
    answerMm: integer("answer_mm").notNull(),
    answerAov: doublePrecision("answer_aov").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("quiz_questions_photo_id_idx").on(table.photoId),
    uniqueIndex("quiz_questions_order_idx").on(table.order),
  ],
);

export const voteSessions = pgTable(
  "vote_sessions",
  {
    id: text("id").primaryKey(),
    outingId: text("outing_id").notNull(),
    personId: text("person_id").notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("vote_sessions_outing_person_idx").on(
      table.outingId,
      table.personId,
    ),
  ],
);

export const photoVotes = pgTable(
  "photo_votes",
  {
    voteSessionId: text("vote_session_id").notNull(),
    photoId: text("photo_id").notNull(),
  },
  (table) => [primaryKey({ columns: [table.voteSessionId, table.photoId] })],
);

export const quizAnswers = pgTable(
  "quiz_answers",
  {
    voteSessionId: text("vote_session_id").notNull(),
    quizQuestionId: text("quiz_question_id").notNull(),
    guessedMm: doublePrecision("guessed_mm").notNull(),
    guessedMultiplier: doublePrecision("guessed_multiplier").notNull(),
    errorDegrees: doublePrecision("error_degrees").notNull(),
    exactMatch: boolean("exact_match").notNull().default(false),
  },
  (table) => [
    primaryKey({ columns: [table.voteSessionId, table.quizQuestionId] }),
  ],
);

export const publishedResults = pgTable("published_results", {
  id: text("id").primaryKey(),
  outingId: text("outing_id").notNull(),
  payload: jsonb("payload").$type<PublishedResultsPayload>().notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
});
