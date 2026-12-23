-- Features v10 (December 23, 2026): Security checkup, Feedback after closure, Announcements.
-- Adds one nullable column and three new tables. Nothing existing is changed or removed.

-- AlterTable
ALTER TABLE "ReporterAccount" ADD COLUMN     "recoveryCheckedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Feedback" (
    "id" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "period" TEXT NOT NULL,

    CONSTRAINT "Feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedbackGiven" (
    "caseId" TEXT NOT NULL,

    CONSTRAINT "FeedbackGiven_pkey" PRIMARY KEY ("caseId")
);

-- CreateTable
CREATE TABLE "Announcement" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "important" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT NOT NULL,

    CONSTRAINT "Announcement_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "FeedbackGiven" ADD CONSTRAINT "FeedbackGiven_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "Case"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- The database itself enforces the rules, even if the app had a bug:
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_rating_range" CHECK ("rating" BETWEEN 1 AND 5);
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_comment_length" CHECK ("comment" IS NULL OR char_length("comment") <= 500);
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_period_format" CHECK ("period" ~ '^[0-9]{4}-[0-9]{2}$');
ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_lengths" CHECK (char_length("title") BETWEEN 1 AND 120 AND char_length("body") BETWEEN 1 AND 1000);

-- Feedback is honest evaluation data: once given it can never be edited or deleted (same rule as the audit log).
CREATE TRIGGER ss_no_update BEFORE UPDATE ON "Feedback" FOR EACH ROW EXECUTE FUNCTION ss_forbid_update();
CREATE TRIGGER ss_no_delete BEFORE DELETE ON "Feedback" FOR EACH ROW EXECUTE FUNCTION ss_forbid_delete();
CREATE TRIGGER ss_no_truncate BEFORE TRUNCATE ON "Feedback" FOR EACH STATEMENT EXECUTE FUNCTION ss_forbid_delete();
CREATE TRIGGER ss_no_delete BEFORE DELETE ON "FeedbackGiven" FOR EACH ROW EXECUTE FUNCTION ss_forbid_delete();
