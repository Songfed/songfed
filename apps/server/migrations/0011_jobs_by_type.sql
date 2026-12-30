DROP INDEX "jobs_ready";--> statement-breakpoint
CREATE INDEX "jobs_ready" ON "jobs" USING btree ("type","run_at") WHERE "jobs"."failed_at" is null;