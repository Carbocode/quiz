CREATE TABLE `attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`examId` text NOT NULL,
	`mode` text NOT NULL,
	`questions` text NOT NULL,
	`threshold` text NOT NULL,
	`scoring` text NOT NULL,
	`startedAt` integer NOT NULL,
	`deadline` integer,
	`answers` text NOT NULL,
	`submittedAt` integer,
	`manual` text,
	`finishedAt` integer,
	`score` real
);
--> statement-breakpoint
CREATE TABLE `exams` (
	`id` text PRIMARY KEY NOT NULL,
	`config` text NOT NULL
);
